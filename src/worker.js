// xlights-show: the light show page at sevans.io/xlights, with Hepta Sync built in.
//
// The page itself is static (public/xlights/). Hepta Sync (src/hepta-sync.js) answers /xlights/api/* and plays
// the show's music on visitors' phones in step with the lights. This Worker also keeps two small endpoints:
//   GET  /xlights/show/api/show    -> the latest show info (playlist, schedule, on/off, now playing) for the page
//   POST /xlights/show/api/update  -> FPP sends that info here every minute (fpp/sevans-show-sync.sh)
//
// /xlights/doctor/api/* is Show Doctor and the Pixel Workshop (src/doctor.js), the AI help page at /xlights/help/.
//
// FPP only ever calls out to this endpoint; nothing on the internet can reach FPP.
// The update key lives only on FPP; this Worker keeps just its SHA-256 (UPDATE_KEY_SHA256 in wrangler.jsonc).

import { handleSync, SYNC_PREFIX, Show } from "./hepta-sync.js";
import { handleDoctor, DOCTOR_PREFIX, DoctorDesk } from "./doctor.js";
export { Show, DoctorDesk };

const SHOW = "/xlights/show/api/show";
const UPDATE = "/xlights/show/api/update";
const STALE_MS = 6 * 60 * 1000; // FPP sends every minute; after 6 minutes of silence the page falls back to its own times
const HEARTBEAT_MS = 3 * 60 * 1000; // unchanged info is re-saved at most every 3 minutes (keeps KV writes well under the free daily limit)

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname.startsWith(SYNC_PREFIX)) return handleSync(req, env);
    // Show Doctor + Pixel Workshop (src/doctor.js): AI help for other people's shows
    if (url.pathname.startsWith(DOCTOR_PREFIX)) return handleDoctor(req, env, ctx);
    // short show link for QR codes and yard signs: /xlights/s/<show code> -> that show's page
    const sm = url.pathname.match(/^\/xlights\/s\/([a-z0-9-]{2,60})\/?$/);
    if (sm) {
      const reg = await env.SHOW_KV.getWithMetadata("sync-reg:" + sm[1]).catch(() => null);
      const page = (reg && reg.metadata && reg.metadata.page) || (sm[1] === env.SYNC_SHOW ? "/xlights/" : `/xlights/sync/play/?show=${sm[1]}`);
      const to = /^https:\/\//.test(page) ? page : new URL(page, url.origin).pathname + new URL(page, url.origin).search;
      return new Response(null, { status: 302, headers: { Location: to, "cache-control": "no-store" } });   // 302: the page can change
    }
    // the page moved from /xlights/show/ to /xlights/; old links and bookmarks still land on it
    if (url.pathname === "/xlights/show" || url.pathname === "/xlights/show/" || url.pathname === "/xlights/show/index.html")
      return redirect("/xlights/" + url.search + url.hash);
    if (url.pathname === "/xlights/show/sign.html") return redirect("/xlights/sign.html");
    if (url.pathname === SHOW) {
      if (req.method !== "GET" && req.method !== "HEAD") return json({ error: "method" }, 405);
      const state = (await env.SHOW_KV.get("state", "json")) || null;
      if (!state) return json({ live: false });
      const live = Date.now() - (state.updatedAt || 0) < STALE_MS;
      // when FPP has gone quiet, on/now playing can't be trusted; the playlist and schedule still can
      return json({ ...state, live, on: live ? state.on : false, nowPlaying: live ? state.nowPlaying : null });
    }
    if (url.pathname === UPDATE) {
      if (req.method !== "POST") return json({ error: "method" }, 405);
      if (!(await authorised(req, env))) return json({ error: "unauthorised" }, 401);
      const len = +(req.headers.get("content-length") || 0);
      if (len > 64 * 1024) return json({ error: "too large" }, 413);
      let body;
      try { body = JSON.parse(await req.text()); } catch { return json({ error: "bad json" }, 400); }
      const state = clean(body);
      const prev = (await env.SHOW_KV.get("state", "json")) || {};
      const same = JSON.stringify({ ...prev, updatedAt: 0 }) === JSON.stringify({ ...state, updatedAt: 0 });
      if (same && Date.now() - (prev.updatedAt || 0) < HEARTBEAT_MS) return json({ ok: true, unchanged: true });
      state.updatedAt = Date.now();
      await env.SHOW_KV.put("state", JSON.stringify(state));
      return json({ ok: true, songs: state.songs.length, schedule: state.schedule.length, on: state.on });
    }
    return env.ASSETS.fetch(req);
  },
};

async function authorised(req, env) {
  const h = req.headers.get("authorization") || "";
  const key = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  if (!key || !env.UPDATE_KEY_SHA256) return false;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  // constant-time compare
  const want = env.UPDATE_KEY_SHA256.toLowerCase();
  if (hex.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

// Keep only the fields the page uses, as short plain strings, so nothing odd from FPP reaches the page.
function clean(b) {
  const str = (v, max = 120) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "");
  const hm = (v) => (typeof v === "string" && /^\d{2}:\d{2}$/.test(v) ? v : "");
  const songs = (Array.isArray(b.songs) ? b.songs : []).slice(0, 100)
    .map((s) => ({ title: str(s && s.title), artist: str(s && s.artist) }))
    .filter((s) => s.title);
  const schedule = (Array.isArray(b.schedule) ? b.schedule : []).slice(0, 20)
    .map((x) => ({ name: str(x && x.name, 80), start: hm(x && x.start), end: hm(x && x.end), music: !(x && x.music === false), days: str(x && x.days, 40) }))
    .filter((x) => x.start && x.end);
  const np = b.nowPlaying && typeof b.nowPlaying === "object" ? { title: str(b.nowPlaying.title), artist: str(b.nowPlaying.artist) } : null;
  return {
    on: b.on === true,
    playlist: str(b.playlist, 80),
    nowPlaying: np && np.title ? np : null,
    songs,
    schedule,
  };
}

function redirect(to) {
  return new Response(null, { status: 301, headers: { Location: to, "cache-control": "no-store" } });
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
