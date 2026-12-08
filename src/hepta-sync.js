// Hepta Show Sync (internal name hepta-sync): a light show's music on every phone, locked to the lights.
// (c) Sevans Technology
//
// One Durable Object per show. Blossom Time (SYNC_SHOW) is the original show and keeps its key in UPDATE_KEY_SHA256;
// every other show is created by Sevans Account (my.sevans.io) through /xlights/api/internal/* and keeps the SHA-256
// of its own key, its plan and its limits in its Durable Object.
//
//   POST /xlights/api/internal/<action>           sevans-io only (service binding; see internal())
//
//   GET  /xlights/api/time                        shared clock (phones and FPP measure their offset to it)
//   GET  /xlights/api/show/<show>                 public details, live timeline, playlist
//   WS   /xlights/api/show/<show>/ws              live updates for phones
//   POST /xlights/api/show/<show>/state           FPP: "at server time T the song was at position P"   (key)
//   POST /xlights/api/show/<show>/info            FPP: playlist, up next, next show time               (key)
//   PUT  /xlights/api/show/<show>/media/<file>    FPP: upload a song                                    (key)
//   GET  /xlights/api/show/<show>/media/<file>    phones: download a song
//   GET  /xlights/api/show/<show>/stats           sessions, nights, hours, devices, activity            (key)
//   GET  /xlights/api/show/<show>/art/<file>      album art (yours, the file's own, or a matched cover)
//   PUT  /xlights/api/show/<show>/art/<file>      FPP: the file's embedded art; dashboard: replacement   (key)
//   GET/PUT /xlights/api/show/<show>/photo        the display photo shown to visitors
//   GET/POST /xlights/api/show/<show>/display     display details: name, hours, location, code...       (POST: key)
//   GET/POST /xlights/api/show/<show>/tracks      track titles/art edits and matches                     (key)
//   GET  /xlights/api/code/<CODE>                 4-character display code -> show page
//   GET  /xlights/api/nearby?lat=&lng=            public shows whose area covers this spot
//
// Keys: Blossom Time's is the one FPP already uses for /xlights/show/api/update (only its SHA-256, UPDATE_KEY_SHA256).
// Other shows: only the SHA-256 of the key is kept, in the show's Durable Object. Dashboard links from my.sevans.io
// and sevans.io/admin carry a random 12-hour token, also kept only as a SHA-256. Songs are stored in the SHOW_KV namespace in 20 MB pieces (95 MB per song max).
//
// Timing: every Cloudflare edge shares one clock. FPP and each phone measure their offset to it with
// /api/time, FPP reports where the song is on that clock, and phones play from the same spot.
// Network delay never enters the maths, only clock offset.

export const SYNC_PREFIX = "/xlights/api/";
const MAX_SONG_BYTES = 95 * 1024 * 1024; // long mixes (a 25-minute track is ~40 MB as MP3)
const CHUNK_BYTES = 20 * 1024 * 1024;     // stored in KV in 20 MB pieces (KV's limit is 25 MB per value)
// "Hear the sync" demo: a 32-second beat that has been looping, on the shared clock, since 1 Jan 2026
const DEMO_SLUG = "demo";
const DEMO_FILE = "hepta-sync-demo.wav";
const DEMO_ASSET = "/xlights/sync/demo/hepta-sync-demo.wav";
const DEMO_TIMELINE = { status: "playing", file: DEMO_FILE, title: "Hepta Sync demo beat", artist: "Sevans Technology", duration: 32,
  posMs: 0, atMs: Date.UTC(2026, 0, 1), rate: 1, loop: true, seq: 1 };

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra },
  });
const err = (status, message) => json({ error: message }, status);

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
function bearer(request) {
  const h = request.headers.get("Authorization") || "";
  return h.startsWith("Bearer ") ? h.slice(7).trim() : "";
}
async function keyOk(request, env) {
  const k = bearer(request);
  if (!k || !env.UPDATE_KEY_SHA256) return false;
  return safeEqual(await sha256Hex(k), env.UPDATE_KEY_SHA256.toLowerCase());
}
// owner of this show: Blossom Time's key, the show's own key, or a dashboard token (checked by the show itself)
async function ownerAt(request, env, slug) {
  if (slug === env.SYNC_SHOW && (await keyOk(request, env))) return true;
  const k = bearer(request);
  if (!k) return false;
  const r = await env.SHOWS.get(env.SHOWS.idFromName(slug)).fetch(new Request("https://show/auth", { method: "POST", headers: { Authorization: "Bearer " + k, "X-Hepta-Show": slug } }));
  return r.ok;
}
const randomToken = (prefix, n = 32) => {
  const A = "abcdefghijkmnopqrstuvwxyz23456789";
  return prefix + Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => A[x % A.length]).join("");
};
// media names come from FPP's music folder; keep them flat and harmless
function cleanMediaName(name) {
  let n = "";
  try { n = decodeURIComponent(name || ""); } catch { return ""; }
  n = n.replace(/\\/g, "/").split("/").pop().trim();
  if (!n || n.length > 200 || n.startsWith(".") || /[\u0000-\u001f]/.test(n)) return "";
  return n;
}
function guessType(name) {
  const ext = name.split(".").pop().toLowerCase();
  return { mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", ogg: "audio/ogg", opus: "audio/ogg", wav: "audio/wav", flac: "audio/flac" }[ext] || "application/octet-stream";
}

export async function handleSync(request, env) {
  const url = new URL(request.url);
  const p = url.pathname;

  if (p === "/xlights/api/time") {
    const t = Date.now();
    return new Response(`{"t":${t}}`, { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  }

  if (p.startsWith("/xlights/api/internal/")) return internal(request, env, p.slice("/xlights/api/internal/".length));

  // 4-character display code and "shows near me", across every show (registry in SHOW_KV, written by each show)
  const cm = p.match(/^\/xlights\/api\/code\/([A-Za-z0-9]{4})$/);
  if (cm) return codeLookup(env, cm[1].toUpperCase());
  if (p === "/xlights/api/nearby") return nearby(env, url);

  const m = p.match(/^\/xlights\/api\/show\/([a-z0-9-]{2,60})(\/.*)?$/);
  if (!m) return err(404, "not found");
  const slug = m[1], rest = m[2] || "/";
  // the always-on "demo" show behind the Hear the sync page; every other show must exist (the show object checks)
  const demo = slug === DEMO_SLUG;
  if (demo && rest.startsWith("/media/")) {
    if (request.method !== "GET" && request.method !== "HEAD") return err(405, "the demo is read-only");
    return env.ASSETS.fetch(new Request(new URL(DEMO_ASSET, url).toString(), { method: request.method, headers: request.headers }));
  }
  if (demo && request.method !== "GET") return err(405, "the demo is read-only");

  // owner dashboard: which songs are uploaded
  if (rest === "/media" && request.method === "GET") {
    if (!(await ownerAt(request, env, slug))) return err(401, "show key required");
    const prefix = `sync-media-meta:${slug}/`, files = [];
    let cursor;
    do {
      const page = await env.SHOW_KV.list({ prefix, cursor });
      for (const k of page.keys) files.push({ name: k.name.slice(prefix.length), ...(k.metadata || {}) });
      cursor = page.list_complete ? null : page.cursor;
    } while (cursor);
    return json({ files });
  }
  const show = env.SHOWS.get(env.SHOWS.idFromName(slug));
  // internal calls to the show object carry only the owner's key (never the upload's own headers)
  const toShow = (path, init = {}) => {
    const h = new Headers({ "Content-Type": "application/json", Authorization: request.headers.get("Authorization") || "" });
    h.set("X-Hepta-Show", slug);
    return show.fetch(new Request(`https://show${path}`, { method: init.method || "GET", headers: h, body: init.body }));
  };
  const mm = rest.match(/^\/media\/(.+)$/);
  if (mm) {
    const name = cleanMediaName(mm[1]);
    const res = await media(request, env, slug, name);
    if (request.method === "PUT" && res.ok) await toShow("/event", { method: "POST", body: JSON.stringify({ kind: "upload", text: `Uploaded ${name}` }) });
    return res;
  }
  const am = rest.match(/^\/art\/(.+)$/);
  if (am) return art(request, env, slug, cleanMediaName(am[1]));
  if (rest === "/photo") return photo(request, env, slug, toShow);

  const fwd = new URL(request.url);
  fwd.pathname = rest;
  const h = new Headers(request.headers);
  h.delete(INTERNAL_HEADER); // only internal() may reach the show's /admin/* calls
  h.set("X-Hepta-Show", slug);
  return show.fetch(new Request(fwd.toString(), { method: request.method, headers: h, body: request.body }));
}

// ---------------------------------------------------------------- shows registry and Sevans Account calls
const INTERNAL_HEADER = "X-Hepta-Internal";
const REG = "sync-reg:";

async function codeLookup(env, code) {
  const slug = await env.SHOW_KV.get("sync-code:" + code);
  if (slug) {
    const r = await env.SHOW_KV.getWithMetadata(REG + slug);
    const md = r && r.metadata;
    if (md && md.status !== "suspended") return json({ slug, name: md.name, page: md.page });
  }
  // the original show, from before the registry
  if (!env.SYNC_SHOW) return err(404, "no show with that code");
  const show = env.SHOWS.get(env.SHOWS.idFromName(env.SYNC_SHOW));
  return show.fetch(new Request(`https://show/lookup?code=${code}`, { headers: { "X-Hepta-Show": env.SYNC_SHOW } }));
}

async function nearby(env, url) {
  const lat = +url.searchParams.get("lat"), lng = +url.searchParams.get("lng");
  if (!isFinite(lat) || !isFinite(lng)) return json({ shows: [] });
  const R = 6371000, rad = (x) => (x * Math.PI) / 180;
  const near = [];
  let cursor, legacySeen = false;
  do {
    const page = await env.SHOW_KV.list({ prefix: REG, cursor });
    for (const k of page.keys) {
      const md = k.metadata || {}, slug = k.name.slice(REG.length);
      if (slug === env.SYNC_SHOW) legacySeen = true;
      if (!md.public || md.status === "suspended" || !isFinite(md.lat) || !isFinite(md.lng) || md.lat === null) continue;
      const a = Math.sin(rad(lat - md.lat) / 2) ** 2 + Math.cos(rad(md.lat)) * Math.cos(rad(lat)) * Math.sin(rad(lng - md.lng) / 2) ** 2;
      if (2 * R * Math.asin(Math.sqrt(a)) <= (Number(md.radiusM) || 805) + 150) near.push(slug);
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  if (env.SYNC_SHOW && !legacySeen) near.push(env.SYNC_SHOW);
  // each show answers for itself (distance and whether it is playing right now)
  const shows = [];
  for (const slug of near.slice(0, 12)) {
    const r = await env.SHOWS.get(env.SHOWS.idFromName(slug)).fetch(new Request(`https://show/lookup?lat=${lat}&lng=${lng}`, { headers: { "X-Hepta-Show": slug } }));
    if (r.ok) shows.push(...((await r.json()).shows || []));
  }
  shows.sort((a, b) => a.meters - b.meters);
  return json({ shows });
}

// Sevans Account (sevans-io) creates and manages shows here. It reaches this Worker only through its service binding:
// this Worker has no public route of its own (workers_dev is off), and sevans-io refuses /xlights/api/internal/* from the
// internet and strips X-Sevans-Internal. When SYNC_HUB_KEY is set (in both Workers), it must match as well.
async function internal(request, env, action) {
  if (request.method !== "POST" || request.headers.get("X-Sevans-Internal") !== "1") return err(404, "not found");
  if (env.SYNC_HUB_KEY && !safeEqual(request.headers.get("X-Sevans-Hub-Key") || "", env.SYNC_HUB_KEY)) return err(404, "not found");
  const b = await request.json().catch(() => ({}));
  const call = (slug, path, body = {}) => env.SHOWS.get(env.SHOWS.idFromName(slug)).fetch(new Request("https://show/admin/" + path, {
    method: "POST", headers: { "Content-Type": "application/json", "X-Hepta-Show": slug, [INTERNAL_HEADER]: "1" }, body: JSON.stringify(body) }));
  const okSlug = (x) => typeof x === "string" && /^[a-z0-9-]{2,60}$/.test(x) && x !== DEMO_SLUG;
  if (action === "create") {
    const base = String(b.name || "show").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32) || "show";
    for (let i = 0; i < 5; i++) {
      const slug = `${base}-${randomToken("", 4)}`;
      const r = await call(slug, "create", { ...b, slug });
      if (r.status !== 409) return r;
    }
    return err(409, "could not pick a show id - try again");
  }
  if (action === "summaries") {
    const slugs = (Array.isArray(b.slugs) ? b.slugs : []).filter(okSlug).slice(0, 200);
    const out = {};
    await Promise.all(slugs.map(async (slug) => { const r = await call(slug, "summary"); if (r.ok) out[slug] = await r.json(); }));
    return json({ shows: out });
  }
  if (["update", "rotate", "token", "adopt"].includes(action)) {
    if (!okSlug(b.slug)) return err(400, "show id required");
    if (action === "adopt" && b.slug !== env.SYNC_SHOW) return err(400, "only the original show can be adopted");
    return call(b.slug, action, b);
  }
  return err(404, "not found");
}

async function media(request, env, slug, name) {
  if (!name) return err(400, "bad file name");
  const key = `sync-media:${slug}/${name}`, metaKey = `sync-media-meta:${slug}/${name}`;
  if (request.method === "PUT" || request.method === "DELETE") {
    if (!(await ownerAt(request, env, slug))) return err(401, "show key required");
    const old = await env.SHOW_KV.get(metaKey, { type: "json" });
    if (request.method === "DELETE") {
      await env.SHOW_KV.delete(metaKey);
      for (let i = 0; i < ((old && old.chunks) || 1); i++) await env.SHOW_KV.delete(old && old.chunks ? `${key}#${i}` : key);
      return json({ ok: true });
    }
    const len = parseInt(request.headers.get("Content-Length") || "0", 10);
    if (len > MAX_SONG_BYTES) return err(413, "song too large (95 MB max) - export it as a smaller MP3");
    if (!request.body) return err(400, "empty upload");
    // read the upload in 20 MB pieces so even long mixes never sit in memory whole
    const reader = request.body.getReader();
    let parts = [], have = 0, chunks = 0, size = 0;
    const flush = async () => {
      const buf = new Uint8Array(have);
      let o = 0;
      for (const p of parts) { buf.set(p, o); o += p.length; }
      await env.SHOW_KV.put(`${key}#${chunks++}`, buf);
      parts = []; have = 0;
    };
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_SONG_BYTES) return err(413, "song too large (95 MB max)");
      let v = value;
      while (have + v.length >= CHUNK_BYTES) {
        const take = CHUNK_BYTES - have;
        parts.push(v.subarray(0, take)); have += take;
        await flush();
        v = v.subarray(take);
      }
      if (v.length) { parts.push(v); have += v.length; }
    }
    if (have || !chunks) await flush();
    // remove leftover pieces from an older, longer version of the file
    for (let i = chunks; old && i < (old.chunks || 0); i++) await env.SHOW_KV.delete(`${key}#${i}`);
    if (old && !old.chunks) await env.SHOW_KV.delete(key);
    const meta = {
      sha256: (request.headers.get("X-Hepta-Sha256") || "").toLowerCase().slice(0, 64),
      size, chunks,
      type: request.headers.get("Content-Type") || guessType(name),
      uploaded: Date.now(),
    };
    await env.SHOW_KV.put(metaKey, JSON.stringify(meta), { metadata: meta });
    return json({ ok: true, name, size, chunks });
  }
  if (request.method !== "GET" && request.method !== "HEAD") return err(405, "GET, HEAD, PUT or DELETE");
  const meta = await env.SHOW_KV.get(metaKey, { type: "json", cacheTtl: 60 });
  if (!meta) return err(404, "no such song");
  const h = new Headers({
    "Content-Type": meta.type || guessType(name),
    "Content-Length": String(meta.size),
    "Cache-Control": "public, max-age=300",
    "ETag": `"${meta.sha256 || meta.uploaded}"`,
    "X-Hepta-Sha256": meta.sha256 || "",
    "X-Content-Type-Options": "nosniff",
  });
  h.set("Accept-Ranges", "bytes");
  if (request.method === "HEAD") return new Response(null, { headers: h });
  if (request.headers.get("If-None-Match") === h.get("ETag")) return new Response(null, { status: 304, headers: h });
  // byte ranges let phones jump straight to the show's spot in long, streamed tracks
  let start = 0, end = meta.size - 1, partial = false;
  const rm = (request.headers.get("Range") || "").match(/^bytes=(\d*)-(\d*)$/);
  if (rm && (rm[1] || rm[2])) {
    if (rm[1]) { start = +rm[1]; if (rm[2]) end = Math.min(+rm[2], meta.size - 1); }
    else { start = Math.max(0, meta.size - +rm[2]); }
    if (start > end || start >= meta.size) {
      h.set("Content-Range", `bytes */${meta.size}`); h.delete("Content-Length");
      return new Response(null, { status: 416, headers: h });
    }
    partial = true;
    h.set("Content-Range", `bytes ${start}-${end}/${meta.size}`);
    h.set("Content-Length", String(end - start + 1));
  }
  const status = partial ? 206 : 200;
  if (!meta.chunks) {
    if (!partial) {
      const body = await env.SHOW_KV.get(key, { type: "stream", cacheTtl: 3600 });
      return body ? new Response(body, { headers: h }) : err(404, "no such song");
    }
    const buf = await env.SHOW_KV.get(key, { type: "arrayBuffer", cacheTtl: 3600 });
    return buf ? new Response(buf.slice(start, end + 1), { status, headers: h }) : err(404, "no such song");
  }
  // stream the pieces that cover the range, back to back
  const { readable, writable } = new FixedLengthStream(end - start + 1);
  (async () => {
    const w = writable.getWriter();
    try {
      for (let i = Math.floor(start / CHUNK_BYTES); i <= Math.floor(end / CHUNK_BYTES) && i < meta.chunks; i++) {
        const part = await env.SHOW_KV.get(`${key}#${i}`, { type: "arrayBuffer", cacheTtl: 3600 });
        if (!part) throw new Error("missing piece");
        const base = i * CHUNK_BYTES;
        const from = Math.max(0, start - base), to = Math.min(part.byteLength, end - base + 1);
        await w.write(new Uint8Array(part, from, to - from));
      }
      await w.close();
    } catch (e) { await w.abort(e); }
  })();
  return new Response(readable, { status, headers: h });
}


async function readImage(request) {
  const type = (request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
  if (!IMAGE_TYPES.includes(type)) return { error: err(415, "PNG, JPEG or WebP only") };
  const len = parseInt(request.headers.get("Content-Length") || "0", 10);
  if (len > MAX_IMAGE_BYTES) return { error: err(413, "image too large (5 MB max)") };
  const buf = await request.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > MAX_IMAGE_BYTES) return { error: err(413, "image empty or too large (5 MB max)") };
  return { buf, type };
}
function imageResponse(obj, maxAge = 300) {
  return new Response(obj.value, { headers: { "Content-Type": obj.metadata?.type || "image/jpeg", "Cache-Control": `public, max-age=${maxAge}`, "X-Content-Type-Options": "nosniff" } });
}

// album art, best first: the owner's replacement, the art inside the file (sent by FPP), then a matched cover
async function art(request, env, slug, name) {
  if (!name) return err(400, "bad file name");
  const k = (kind) => `sync-art:${kind}:${slug}/${name}`;
  if (request.method === "PUT" || request.method === "DELETE") {
    if (!(await ownerAt(request, env, slug))) return err(401, "show key required");
    const kind = new URL(request.url).searchParams.get("from") === "file" ? "file" : "custom";
    if (request.method === "DELETE") { await env.SHOW_KV.delete(k(kind)); return json({ ok: true }); }
    const img = await readImage(request);
    if (img.error) return img.error;
    await env.SHOW_KV.put(k(kind), img.buf, { metadata: { type: img.type, size: img.buf.byteLength, uploaded: Date.now() } });
    return json({ ok: true, kind });
  }
  if (request.method !== "GET" && request.method !== "HEAD") return err(405, "GET, PUT or DELETE");
  if (await env.SHOW_KV.get(k("hidden"), { cacheTtl: 60 })) return err(404, "art hidden");
  const which = new URL(request.url).searchParams.get("only");
  for (const kind of which ? [which] : ["custom", "file"]) {
    const obj = await env.SHOW_KV.getWithMetadata(k(kind), { type: "arrayBuffer", cacheTtl: 300 });
    if (obj.value) return imageResponse(obj);
  }
  if (which && which !== "match") return err(404, "no art");
  const matched = await env.SHOW_KV.get(k("match"), { cacheTtl: 300 });
  if (matched && /^https:\/\/coverartarchive\.org\//.test(matched)) {
    const r = await fetch(matched, { cf: { cacheTtl: 86400, cacheEverything: true } });
    if (r.ok) return new Response(r.body, { headers: { "Content-Type": r.headers.get("Content-Type") || "image/jpeg", "Cache-Control": "public, max-age=3600" } });
  }
  return err(404, "no art");
}

async function photo(request, env, slug, toShow) {
  const key = `sync-photo:${slug}`;
  if (request.method === "PUT") {
    if (!(await ownerAt(request, env, slug))) return err(401, "show key required");
    const img = await readImage(request);
    if (img.error) return img.error;
    await env.SHOW_KV.put(key, img.buf, { metadata: { type: img.type, uploaded: Date.now() } });
    await toShow("/display", { method: "POST", body: JSON.stringify({ photo: Date.now() }) });
    return json({ ok: true });
  }
  if (request.method !== "GET" && request.method !== "HEAD") return err(405, "GET or PUT");
  const obj = await env.SHOW_KV.getWithMetadata(key, { type: "arrayBuffer", cacheTtl: 300 });
  return obj.value ? imageResponse(obj, 600) : err(404, "no photo");
}

// ======================================================================================
// Show: the live timeline, display settings, tracks, listener sockets, stats and activity.
// WebSocket hibernation keeps idle listeners free; an alarm notices when FPP goes quiet.
// ======================================================================================
const OFFLINE_MS = 45000;
const clipText = (s, n = 120) => String(s == null ? "" : s).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
const looksLikeFileName = (title, file) => !title || title === file.replace(/\.[^.]+$/, "");
// "06 - 999 Happy Haunts.mp3" -> "999 Happy Haunts"
const titleFromFile = (file) => file.replace(/\.[^.]+$/, "").replace(/^\s*\d{1,3}\s*[-._)]\s*/, "").replace(/_/g, " ").trim();

export class Show {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.tz = env.SYNC_TZ || "America/Los_Angeles";
    ctx.blockConcurrencyWhile(async () => {
      const got = await ctx.storage.get(["timeline", "info", "stats", "display", "events", "account", "requests"]);
      this.account = got.get("account") || null;
      this.requests = got.get("requests") || [];
      this.timeline = got.get("timeline") || { status: "idle", seq: 0 };
      this.info = got.get("info") || { playlist: [], showTimes: [] };
      this.stats = got.get("stats") || {};
      this.display = got.get("display") || {};
      this.events = got.get("events") || [];
      const s = this.stats;
      for (const k of ["peak", "peakAt", "sessions", "uniques", "listenMs", "heard", "songs", "limitHits"]) s[k] = s[k] || 0;
      s.nights = s.nights || {}; s.hours = s.hours || {}; s.platforms = s.platforms || {};
      s.years = s.years || { [String(new Date().getUTCFullYear())]: s.heard };
    });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"type":"hb"}', '{"type":"hb"}'));
  }

  // ---------- helpers ----------
  listeners() { return this.ctx.getWebSockets("listener").length; }
  maxListeners() {
    const a = this.account;
    if (a && a.limits && Number(a.limits.listeners) > 0) return Number(a.limits.listeners);
    return a ? 15 : Number(this.env.SYNC_MAX_LISTENERS) || 2000;
  }
  year() { return this.local().date.slice(0, 4); }
  paused() { return !!(this.account && this.account.status === "suspended"); }
  // the original show (SYNC_SHOW), the demo, or a show made by Sevans Account
  known(slug) { return slug === DEMO_SLUG || (!!this.env.SYNC_SHOW && slug === this.env.SYNC_SHOW) || !!this.account; }
  async isOwner(request, slug) {
    const k = bearer(request);
    if (!k) return false;
    if (slug === this.env.SYNC_SHOW && (await keyOk(request, this.env))) return true;
    const a = this.account;
    if (!a) return false;
    const h = await sha256Hex(k);
    if (a.keyHash && safeEqual(h, a.keyHash)) return true;
    const now = Date.now();
    return (a.tokens || []).some((t) => t.exp > now && safeEqual(h, t.h));
  }
  async saveAccount() { await this.ctx.storage.put("account", this.account); }
  // the registry entry that code and "near me" lookups read (KV metadata, so a listing needs no extra reads)
  async register(slug) {
    if (!slug || slug === DEMO_SLUG) return;
    const d = this.publicDisplay(), D = this.display, kv = this.env.SHOW_KV;
    const md = { name: d.name.slice(0, 80), page: d.page.slice(0, 200), public: d.public, status: this.paused() ? "suspended" : "active",
      lat: isFinite(D.lat) ? D.lat : null, lng: isFinite(D.lng) ? D.lng : null, radiusM: D.radiusM || 805, code: D.code || "" };
    const old = await kv.getWithMetadata(REG + slug);
    const was = old && old.metadata && old.metadata.code;
    if (was && was !== md.code) await kv.delete("sync-code:" + was);
    if (md.code) await kv.put("sync-code:" + md.code, slug);
    await kv.put(REG + slug, "", { metadata: md });
    if (!this.registered) { this.registered = true; await this.ctx.storage.put("registered", 1); }
  }
  summary(slug) {
    const a = this.account || {}, s = this.stats, I = this.info;
    return {
      slug, name: this.publicDisplay().name, page: this.publicDisplay().page, code: this.display.code || "",
      plan: a.plan || (slug === this.env.SYNC_SHOW ? "original" : ""), planName: a.planName || "", limits: { listeners: this.maxListeners(), listens: (a.limits && a.limits.listens) || 0 },
      status: a.status || "active", owner: a.owner || null, created: a.created || 0, hasKey: !!a.keyHash || slug === this.env.SYNC_SHOW,
      online: this.online(), lastSeen: this.timeline.updated || 0, playing: this.online() && this.timeline.status === "playing" ? this.named(this.timeline).title : "",
      listening: this.listeners(), listensThisYear: (s.years || {})[this.year()] || 0, listens: s.heard, sessions: s.sessions, peak: s.peak,
      songs: (I.playlist || []).length, source: I.source ? { fpp: I.source.fpp, plugin: I.source.plugin, host: I.source.host } : null,
    };
  }
  async admin(p, request, slug) {
    const b = await request.json().catch(() => ({}));
    const planOf = (x) => ({ plan: clipText(x.plan, 40), planName: clipText(x.planName, 80),
      limits: { listeners: Math.max(1, Math.min(100000, Number(x.limits && x.limits.listeners) || 15)), listens: Math.max(0, Number(x.limits && x.limits.listens) || 0) } });
    const owner = (o) => (o && typeof o === "object" ? { email: clipText(o.email, 200), id: clipText(o.id, 60), name: clipText(o.name, 80) } : null);
    if (p === "/admin/create") {
      if (this.account || slug === this.env.SYNC_SHOW) return err(409, "that show already exists");
      const key = randomToken("hss_");
      this.account = { ...planOf(b), keyHash: await sha256Hex(key), tokens: [], status: "active", owner: owner(b.owner), created: Date.now() };
      await this.saveAccount();
      this.display = { name: clipText(b.name, 80) || "Light show", page: `/xlights/sync/play/?show=${slug}`, public: true };
      await this.ctx.storage.put("display", this.display);
      await this.event("created", `Show created on the ${this.account.planName || this.account.plan} plan`);
      await this.register(slug);
      return json({ slug, key, show: this.summary(slug) });
    }
    if (p === "/admin/adopt") {
      // the original show joins Sevans Account; its existing key keeps working
      this.account = { ...(this.account || { keyHash: "", tokens: [], created: Date.now() }), ...planOf(b), status: "active", owner: owner(b.owner) };
      await this.saveAccount();
      await this.register(slug);
      return json({ slug, show: this.summary(slug) });
    }
    if (!this.known(slug) || slug === DEMO_SLUG) return err(404, "no such show");
    if (p === "/admin/summary") return json(this.summary(slug));
    if (!this.account) this.account = { keyHash: "", tokens: [], status: "active", created: Date.now(), plan: "original", planName: "", limits: { listeners: Number(this.env.SYNC_MAX_LISTENERS) || 2000, listens: 0 } };
    const A = this.account;
    if (p === "/admin/update") {
      if (b.plan) Object.assign(A, planOf(b));
      if ("owner" in b) A.owner = owner(b.owner);
      if (b.status === "suspended" || b.status === "active") {
        if (A.status !== b.status) await this.event(b.status === "suspended" ? "paused" : "resumed", b.status === "suspended" ? "Show paused by Sevans Technology" : "Show resumed");
        A.status = b.status;
        if (A.status === "suspended") for (const ws of this.ctx.getWebSockets("listener")) { try { ws.close(4003, "show paused"); } catch {} }
      }
      if (b.name) { this.display.name = clipText(b.name, 80); await this.ctx.storage.put("display", this.display); }
      await this.saveAccount();
      await this.register(slug);
      return json({ ok: true, show: this.summary(slug) });
    }
    if (p === "/admin/rotate") {
      const key = randomToken("hss_");
      A.keyHash = await sha256Hex(key);
      await this.saveAccount();
      await this.event("key", "Show key changed - paste the new key into the FPP plugin");
      return json({ slug, key });
    }
    if (p === "/admin/token") {
      const token = randomToken("hst_"), now = Date.now(), exp = now + 12 * 3600e3;
      A.tokens = (A.tokens || []).filter((t) => t.exp > now).slice(-19);
      A.tokens.push({ h: await sha256Hex(token), exp });
      await this.saveAccount();
      return json({ slug, token, expires: exp });
    }
    return err(404, "not found");
  }
  local(ts = Date.now()) {
    const P = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: this.tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
    return { date: `${P.year}-${P.month}-${P.day}`, hour: +P.hour };
  }
  // shows run past midnight, so a "night" starts at 6 AM local time
  night(ts = Date.now()) { return this.local(ts - 6 * 3600e3).date; }
  nightStats(n = this.night()) {
    const N = this.stats.nights;
    N[n] = N[n] || { sessions: 0, heard: 0, peak: 0, devices: 0, songs: 0, listenMs: 0 };
    return N[n];
  }
  async saveStats() {
    const keys = Object.keys(this.stats.nights).sort();
    while (keys.length > 400) delete this.stats.nights[keys.shift()];
    await this.ctx.storage.put("stats", this.stats);
  }
  async event(kind, text) {
    this.events.unshift({ t: Date.now(), kind, text: clipText(text, 160) });
    this.events.length = Math.min(this.events.length, 60);
    await this.ctx.storage.put("events", this.events);
  }
  online() { return !!this.timeline.updated && Date.now() - this.timeline.updated < OFFLINE_MS; }

  // what listeners see for a song: your edits, then the file's tags, then a matched recording (if allowed)
  named(x) {
    if (!x || !x.file) return x;
    const o = (this.info.overrides || {})[x.file] || {};
    const mt = this.display.autofill === false ? null : (this.info.matches || {})[x.file];
    const useMatch = mt && mt.status !== "none";
    let title = o.title || (!looksLikeFileName(x.title, x.file) ? x.title : "") || (useMatch && mt.title) || titleFromFile(x.file);
    let artist = o.artist || x.artist || (useMatch && mt.artist) || "";
    return { ...x, title, artist };
  }

  publicDisplay() {
    const d = this.display;
    return {
      name: d.name || this.info.name || this.env.SYNC_SHOW_NAME || "Light show",
      description: d.description || "",
      hours: d.hours || "",
      address: d.address || this.info.address || "",
      photo: d.photo ? `photo?v=${d.photo}` : "",
      public: d.public !== false,
      page: d.page || "/xlights/",
      presets: d.presets !== false,
      fm: d.fm || "",
    };
  }
  // "live" = FPP is connected and a song is playing right now; the live camera is only shared then
  liveNow() { return this.online() && this.timeline.status === "playing"; }
  // song requests: "buy me a coffee, pick a song" - open while the show is playing and the owner has switched them on
  requestsOpen() { return !!this.display.requests && !!this.display.coffee && this.liveNow(); }
  async saveRequests() {
    const now = Date.now();
    // keep the last day of requests, at most 60
    this.requests = this.requests.filter((r) => now - r.created < 864e5).slice(-60);
    await this.ctx.storage.put("requests", this.requests);
  }
  reqView(r) { return { id: r.id, code: r.code, title: r.title, artist: r.artist, file: r.file, name: r.name, status: r.status, created: r.created, paidBy: r.paidBy || "", position: r.status === "approved" || r.status === "queued" ? this.requests.filter((x) => x.status === "approved" || x.status === "queued").indexOf(r) + 1 : 0 }; }
  async approve(r, by) {
    if (r.status !== "waiting") return false;
    r.status = "approved"; r.paidBy = by; r.approvedAt = Date.now();
    await this.saveRequests();
    await this.event("request", `Song request approved: ${r.title}${r.name ? " for " + r.name : ""}`);
    this.broadcast({ type: "info", show: this.publicInfo(this.slugSeen || "") });
    return true;
  }

  publicInfo(slug) {
    const d = this.publicDisplay();
    return {
      slug,
      ...d,
      message: this.info.message || "",
      links: this.info.links || [],
      timeline: this.named(this.timeline),
      playlist: (this.info.playlist || []).map((x) => this.named(x)),
      upNext: this.named(this.info.upNext || null),
      showTimes: this.info.showTimes || [],
      nextShow: this.info.nextShow || null,
      sourceOnline: this.online(),
      code: this.display.code || "",   // printed on yard signs anyway
      requests: this.requestsOpen() ? { coffee: this.display.coffee || "", queue: this.requests.filter((r) => r.status === "approved" || r.status === "queued").map((r) => ({ title: r.title, name: r.name })) } : null,
      live: this.liveNow(),
      camera: this.liveNow() && this.display.camera ? this.display.camera : "",
      listeners: this.listeners(),
      full: this.listeners() >= this.maxListeners(),
      t: Date.now(),
    };
  }

  broadcast(obj) {
    const msg = JSON.stringify(obj);
    for (const ws of this.ctx.getWebSockets("listener")) {
      try { ws.send(msg); } catch { /* closed */ }
    }
  }

  // ---------- requests ----------
  async fetch(request) {
    const url = new URL(request.url);
    const p = url.pathname;
    const slug = request.headers.get("X-Hepta-Show") || "";
    const owner = () => this.isOwner(request, slug);
    if (slug) this.slugSeen = slug;
    if (p.startsWith("/admin/")) return request.headers.get(INTERNAL_HEADER) === "1" ? this.admin(p, request, slug) : err(404, "not found");
    if (!this.known(slug)) return err(404, "no such show");
    if (p === "/auth") return (await owner()) ? json({ ok: true }) : err(401, "show key required");
    if (!this.registered && slug !== DEMO_SLUG && !(await this.ctx.storage.get("registered"))) await this.register(slug);
    else this.registered = true;
    if (slug === DEMO_SLUG) {
      this.timeline = { ...DEMO_TIMELINE, updated: Date.now() };
      this.info = { name: "Hear the sync", playlist: [{ file: DEMO_FILE, title: DEMO_TIMELINE.title, artist: DEMO_TIMELINE.artist, duration: 32 }], showTimes: [] };
      this.display = { name: "Hear the sync", public: false };
    }

    if (p === "/" && request.method === "GET") return json({ ...this.publicInfo(slug), paused: this.paused() });

    // 4-character code / nearby lookups (single-show site)
    if (p === "/lookup") {
      const d = this.publicDisplay();
      const code = url.searchParams.get("code");
      if (code) {
        if (!this.display.code || code.toUpperCase() !== this.display.code) return err(404, "no show with that code");
        return json({ slug, name: d.name, page: d.page });
      }
      const lat = +url.searchParams.get("lat"), lng = +url.searchParams.get("lng");
      const dd = this.display;
      if (!isFinite(lat) || !isFinite(lng) || !d.public || !isFinite(dd.lat) || !isFinite(dd.lng) || dd.lat === null) return json({ shows: [] });
      const R = 6371000, rad = (x) => (x * Math.PI) / 180;
      const a = Math.sin(rad(lat - dd.lat) / 2) ** 2 + Math.cos(rad(dd.lat)) * Math.cos(rad(lat)) * Math.sin(rad(lng - dd.lng) / 2) ** 2;
      const m = 2 * R * Math.asin(Math.sqrt(a));
      const radius = Number(dd.radiusM) || 805;
      return json({ shows: m <= radius + 150 ? [{ slug, name: d.name, page: d.page, meters: Math.round(m), onNow: this.online() && this.timeline.status === "playing" }] : [] });
    }

    if (p === "/ws") {
      if (request.headers.get("Upgrade") !== "websocket") return err(426, "websocket only");
      if (this.paused()) return err(503, "this show is paused");
      if (this.listeners() >= this.maxListeners()) {
        this.stats.limitHits++; this.stats.lastLimitHit = Date.now();
        await this.saveStats();
        await this.event("limit", `Listener limit reached (${this.maxListeners()} at once)`);
        return err(503, "the show is at its listener limit");
      }
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server, ["listener"]);
      const device = (url.searchParams.get("d") || "").replace(/[^a-f0-9]/g, "").slice(0, 40);
      const platform = ["ios", "android", "desktop", "other"].includes(url.searchParams.get("p")) ? url.searchParams.get("p") : "other";
      server.serializeAttachment({ joined: Date.now(), device, platform });
      await this.onJoin(device);
      server.send(JSON.stringify({ type: "hello", show: this.publicInfo(slug) }));
      return new Response(null, { status: 101, webSocket: client });
    }

    // ---- from FPP ----
    if (p === "/state" && request.method === "POST") {
      if (!(await owner())) return err(401, "show key required");
      if (this.paused()) return err(403, "this show is paused - contact Sevans Technology");
      const b = await request.json().catch(() => null);
      if (!b) return err(400, "json body required");
      const now = Date.now();
      const wasOnline = this.online();
      const status = ["playing", "paused", "idle"].includes(b.status) ? b.status : "idle";
      const prev = this.timeline;
      const next = {
        status,
        file: status === "idle" ? "" : cleanMediaName(b.file || ""),
        title: clipText(b.title), artist: clipText(b.artist),
        duration: Number(b.duration) || 0,
        posMs: Math.max(0, Number(b.posMs) || 0),
        atMs: Math.abs((Number(b.atMs) || now) - now) < 30000 ? Number(b.atMs) : now,
        rate: 1, updated: now, seq: (prev.seq || 0) + 1,
      };
      if (!wasOnline) { await this.event("online", "Show player connected"); this.offlineNoted = false; }
      await this.ctx.storage.setAlarm(now + OFFLINE_MS + 5000);
      const predicted = prev.status === "playing" ? prev.posMs + (next.atMs - prev.atMs) : prev.posMs;
      if (prev.status === next.status && prev.file === next.file && Math.abs(predicted - next.posMs) < 12 && !b.force) {
        this.timeline.updated = now;
        await this.ctx.storage.put("timeline", this.timeline);
        return json({ ok: true, changed: false, listeners: this.listeners() });
      }
      this.timeline = next;
      await this.ctx.storage.put("timeline", next);
      if (next.status === "playing" && next.file && (prev.file !== next.file || prev.status === "idle")) {
        await this.countSong(next.file);
        const done = this.requests.find((r) => (r.status === "queued" || r.status === "approved") && r.file === next.file);
        if (done) { done.status = "played"; done.playedAt = now; await this.saveRequests(); }
      }
      this.broadcast({ type: "timeline", timeline: this.named(next) });
      return json({ ok: true, changed: true, listeners: this.listeners() });
    }

    if (p === "/info" && request.method === "POST") {
      if (!(await owner())) return err(401, "show key required");
      const b = await request.json().catch(() => ({}));
      const song = (x) => ({ file: cleanMediaName(x.file || ""), title: clipText(x.title), artist: clipText(x.artist), duration: Number(x.duration) || 0 });
      const I = this.info;
      if (Array.isArray(b.playlist)) {
        I.playlist = b.playlist.slice(0, 300).map(song);
        I.firstSeen = I.firstSeen || {};
        I.known = I.known || {};
        for (const x of I.playlist) {
          if (!I.firstSeen[x.file]) I.firstSeen[x.file] = Date.now();
          I.known[x.file] = { title: x.title, artist: x.artist, duration: x.duration };
        }
      }
      if ("upNext" in b) I.upNext = b.upNext ? song(b.upNext) : null;
      if (Array.isArray(b.showTimes)) I.showTimes = b.showTimes.slice(0, 30).map((x) => clipText(x, 80));
      if ("nextShow" in b) I.nextShow = b.nextShow ? { start: Number(b.nextShow.start) || 0, label: clipText(b.nextShow.label, 80) } : null;
      if ("message" in b) I.message = clipText(b.message, 400);
      if ("address" in b) I.address = clipText(b.address, 160);
      if (b.name) I.name = clipText(b.name, 80);
      if (b.source && typeof b.source === "object") {
        const src = {};
        for (const k of ["fpp", "platform", "host", "plugin", "timing", "resolution"]) src[k] = clipText(b.source[k], 80);
        for (const k of ["offsetMs", "clockRttMs"]) src[k] = Number(b.source[k]) || 0;
        I.source = { ...src, seen: Date.now() };
      }
      if (Array.isArray(b.links)) I.links = b.links.slice(0, 6).map((l) => ({ label: clipText(l.label, 40), url: /^https:\/\//.test(l.url || "") ? clipText(l.url, 300) : "" })).filter((l) => l.url);
      // the plugin's location fills in the display's until the owner sets one in the dashboard
      if (isFinite(b.lat) && isFinite(b.lng) && b.lat !== null && !isFinite(this.display.lat)) {
        this.display.lat = Number(b.lat); this.display.lng = Number(b.lng);
        await this.ctx.storage.put("display", this.display);
      }
      await this.ctx.storage.put("info", I);
      this.broadcast({ type: "info", show: this.publicInfo(slug) });
      return json({ ok: true });
    }

    if (p === "/event" && request.method === "POST") {
      if (!(await owner())) return err(401, "show key required");
      const b = await request.json().catch(() => ({}));
      await this.event(clipText(b.kind, 20) || "note", b.text);
      return json({ ok: true });
    }

    // ---- owner dashboard ----
    if (p === "/display") {
      if (request.method === "GET") return json({ ...this.publicDisplay(), ...(await owner() ? { requests: !!this.display.requests, coffee: this.display.coffee || "", bmcSecret: this.display.bmcSecret ? "********" : "", camera: this.display.camera || "", code: this.display.code || "", lat: this.display.lat ?? null, lng: this.display.lng ?? null, radiusM: this.display.radiusM || 805, autofill: this.display.autofill !== false } : {}) });
      if (request.method !== "POST") return err(405, "GET or POST");
      if (!(await owner())) return err(401, "show key required");
      const b = await request.json().catch(() => ({}));
      const D = this.display;
      for (const [k, n] of [["name", 80], ["description", 400], ["hours", 80], ["address", 200]]) if (k in b) D[k] = clipText(b[k], n);
      if ("page" in b) D.page = /^(\/[\w\-./]*|https:\/\/[^\s"]+)$/.test(b.page || "") ? clipText(b.page, 300) : "/xlights/";
      if ("lat" in b) D.lat = isFinite(b.lat) && b.lat !== null && b.lat !== "" ? Math.max(-90, Math.min(90, +b.lat)) : null;
      if ("lng" in b) D.lng = isFinite(b.lng) && b.lng !== null && b.lng !== "" ? Math.max(-180, Math.min(180, +b.lng)) : null;
      if ("radiusM" in b) D.radiusM = Math.max(100, Math.min(8000, Number(b.radiusM) || 805));
      for (const k of ["public", "autofill", "presets"]) if (k in b) D[k] = !!b[k];
      // FM transmitter frequency for car radios (e.g. "88.5 FM"), and a live camera page (https only: UniFi share link, YouTube live...)
      if ("fm" in b) D.fm = clipText(String(b.fm || "").replace(/\s*fm$/i, "").trim(), 12) ? clipText(String(b.fm).replace(/\s*fm$/i, "").trim(), 12) + " FM" : "";
      if ("requests" in b) D.requests = !!b.requests;
      if ("coffee" in b) D.coffee = /^https:\/\/[^\s"'<>]+$/.test(String(b.coffee || "").trim()) ? clipText(String(b.coffee).trim(), 200) : "";
      if ("bmcSecret" in b && b.bmcSecret !== "********") D.bmcSecret = clipText(String(b.bmcSecret || "").trim(), 200);
      if ("camera" in b) D.camera = /^https:\/\/[^\s"'<>]+$/.test(String(b.camera || "").trim()) ? clipText(String(b.camera).trim(), 300) : "";
      if ("photo" in b) D.photo = Number(b.photo) || 0;
      if (b.code === "new") {
        const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        D.code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (x) => A[x % A.length]).join("");
      } else if (b.code === "") D.code = "";
      await this.ctx.storage.put("display", D);
      await this.event("display", "Display details updated");
      await this.register(slug);
      this.broadcast({ type: "info", show: this.publicInfo(slug) });
      return json({ ok: true, display: { ...this.publicDisplay(), requests: !!D.requests, coffee: D.coffee || "", bmcSecret: D.bmcSecret ? "********" : "", camera: D.camera || "", code: D.code || "", lat: D.lat ?? null, lng: D.lng ?? null, radiusM: D.radiusM || 805, autofill: D.autofill !== false } });
    }

    // ---------------------------------------------------------------- song requests
    if (p === "/request" && request.method === "POST") {
      if (!this.requestsOpen()) return err(409, "requests are closed right now - they open while the show is playing");
      const b = await request.json().catch(() => ({}));
      const file = cleanMediaName(b.file || "");
      const song = (this.info.playlist || []).find((x) => x.file === file);
      if (!song) return err(400, "pick a song from tonight's playlist");
      const ip = await sha256Hex(request.headers.get("CF-Connecting-IP") || "local");
      const waiting = this.requests.filter((r) => r.status === "waiting");
      if (waiting.length >= 40) return err(429, "lots of requests right now - try again in a few minutes");
      if (waiting.filter((r) => r.ip === ip).length >= 3) return err(429, "you already have requests waiting for a coffee");
      const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", code = "SONG-" + Array.from(crypto.getRandomValues(new Uint8Array(4)), (x) => A[x % A.length]).join("");
      const n = this.named(song);
      const r = { id: randomToken("", 12), code, file, title: n.title, artist: n.artist, name: clipText(b.name, 30), status: "waiting", created: Date.now(), ip };
      this.requests.push(r);
      await this.saveRequests();
      return json({ ...this.reqView(r), coffee: this.display.coffee });
    }
    const rq = p.match(/^\/request\/([a-z0-9]{12})$/);
    if (rq && request.method === "GET") {
      const r = this.requests.find((x) => x.id === rq[1]);
      return r ? json(this.reqView(r)) : err(404, "request not found");
    }
    // Buy Me a Coffee webhook: HMAC-SHA256 of the raw body with the show's webhook secret; a coffee whose message
    // contains a waiting request's code approves it
    if (p === "/coffee" && request.method === "POST") {
      const raw = await request.text();
      const secret = this.display.bmcSecret || "";
      if (!secret) return err(404, "not set up");
      const sig = (request.headers.get("x-signature-sha256") || request.headers.get("x-bmc-signature") || request.headers.get("x-signature") || "").trim().toLowerCase().replace(/^sha256=/, "");
      const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      const mac = [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)))].map((x) => x.toString(16).padStart(2, "0")).join("");
      if (!sig || !safeEqual(sig, mac)) { await this.event("request", "A coffee webhook was refused (signature did not match)"); return err(401, "bad signature"); }
      const codes = (raw.toUpperCase().match(/SONG-[A-Z2-9]{4}/g) || []);
      let body = {}; try { body = JSON.parse(raw); } catch {}
      const d = body.data || body.response || {};
      const who = clipText(d.supporter_name || d.payer_name || d.supporter_email || "a supporter", 40);
      let n = 0;
      for (const c of codes) { const r = this.requests.find((x) => x.code === c && x.status === "waiting"); if (r && (await this.approve(r, "Coffee from " + who))) n++; }
      if (!n) await this.event("request", `Coffee from ${who} - no song request code in the message`);
      return json({ ok: true, approved: n });
    }
    if (p === "/requests" && request.method === "GET") {
      if (!(await owner())) return err(401, "show key required");
      return json({ requests: this.requests.slice().reverse().map((r) => this.reqView(r)), open: this.requestsOpen() });
    }
    const ro = p.match(/^\/requests\/([a-z0-9]{12})$/);
    if (ro && request.method === "POST") {
      if (!(await owner())) return err(401, "show key required");
      const b = await request.json().catch(() => ({}));
      const r = this.requests.find((x) => x.id === ro[1]);
      if (!r) return err(404, "request not found");
      if (b.status === "approved") await this.approve(r, "Approved by the show");
      else if (b.status === "declined" && r.status !== "played") { r.status = "declined"; await this.saveRequests(); }
      else if (b.status === "queued" && r.status === "approved") { r.status = "queued"; r.queuedAt = Date.now(); await this.saveRequests(); }
      return json({ ok: true, request: this.reqView(r) });
    }
    // the FPP plugin asks for the next paid request to queue after the current song
    if (p === "/requests/next" && request.method === "GET") {
      if (!(await owner())) return err(401, "show key required");
      const r = this.requests.find((x) => x.status === "approved");
      return json({ request: r ? this.reqView(r) : null });
    }

    if (p === "/stats") {
      if (!(await owner())) return err(401, "show key required");
      if (request.method === "POST" && url.searchParams.get("reset") === "1") {
        this.stats = { peak: 0, peakAt: 0, sessions: 0, uniques: 0, listenMs: 0, heard: 0, songs: 0, limitHits: 0, nights: {}, hours: {}, platforms: {} };
        await this.saveStats();
        await this.event("reset", "Viewer statistics reset");
      }
      const a = this.account || {};
      return json({ ...this.stats, listeningNow: this.listeners(), maxListeners: this.maxListeners(), tonight: this.night(),
        plan: { code: a.plan || (slug === this.env.SYNC_SHOW ? "original" : ""), name: a.planName || "", listens: (a.limits && a.limits.listens) || 0, status: a.status || "active" },
        listensThisYear: (this.stats.years || {})[this.year()] || 0, slug, page: this.publicDisplay().page, original: slug === this.env.SYNC_SHOW,
        source: this.info.source || null, timelineUpdated: this.timeline.updated || 0, online: this.online(), events: this.events });
    }

    if (p === "/tracks" || p === "/tracks/match") {
      if (!(await owner())) return err(401, "show key required");
      const I = this.info;
      I.overrides = I.overrides || {}; I.matches = I.matches || {};
      if (request.method === "POST") {
        const b = await request.json().catch(() => ({}));
        const file = cleanMediaName(b.file || "");
        if (!file) return err(400, "file required");
        if (p === "/tracks/match") {
          I.matches[file] = await this.match(file, slug);
        } else if (b.reset) {
          delete I.overrides[file];
          await this.env.SHOW_KV.delete(`sync-art:custom:${slug}/${file}`);
          await this.env.SHOW_KV.delete(`sync-art:hidden:${slug}/${file}`);
        } else {
          const o = { ...(I.overrides[file] || {}) };
          if ("title" in b) o.title = clipText(b.title);
          if ("artist" in b) o.artist = clipText(b.artist);
          if ("art" in b) {
            o.art = b.art === "hide" ? "hide" : b.art === "custom" ? "custom" : "";
            if (o.art === "hide") await this.env.SHOW_KV.put(`sync-art:hidden:${slug}/${file}`, "1");
            else await this.env.SHOW_KV.delete(`sync-art:hidden:${slug}/${file}`);
          }
          if (!o.title && !o.artist && !o.art) delete I.overrides[file]; else I.overrides[file] = o;
        }
        await this.ctx.storage.put("info", I);
        this.broadcast({ type: "info", show: this.publicInfo(slug) });
        if (p === "/tracks/match") return json({ file, match: I.matches[file] });
      }
      return json({ overrides: I.overrides, matches: I.matches, playlist: I.playlist || [], known: I.known || {}, firstSeen: I.firstSeen || {}, autofill: this.display.autofill !== false });
    }

    return err(404, "not found");
  }

  // look a song up on MusicBrainz (open music database) and remember the best recording and its cover
  async match(file, slug) {
    const known = (this.info.known || {})[file] || {};
    const title = (!looksLikeFileName(known.title, file) && known.title) || titleFromFile(file);
    const artist = known.artist || "";
    const q = artist ? `recording:"${title.replace(/"/g, "")}" AND artist:"${artist.replace(/"/g, "")}"` : `recording:"${title.replace(/"/g, "")}"`;
    const ua = { "User-Agent": "HeptaSync/2026.12 ( https://sevans.io/xlights/sync/ )", Accept: "application/json" };
    const out = { status: "none", checked: Date.now(), title: "", artist: "", score: 0, found: 0 };
    try {
      const r = await fetch(`https://musicbrainz.org/ws/2/recording?fmt=json&limit=5&query=${encodeURIComponent(q)}`, { headers: ua });
      if (!r.ok) return { ...out, status: "error" };
      const j = await r.json();
      const recs = j.recordings || [];
      out.found = recs.length;
      const best = recs[0];
      if (!best || best.score < 70) return out;
      out.title = clipText(best.title);
      out.artist = clipText((best["artist-credit"] || []).map((a) => a.name + (a.joinphrase || "")).join(""));
      out.score = best.score;
      const same = best.title.toLowerCase().replace(/\W/g, "") === title.toLowerCase().replace(/\W/g, "");
      out.status = best.score >= 95 && same ? "matched" : "partial";
      const len = best.length ? best.length / 1000 : 0;
      if (len && known.duration) out.coverage = Math.min(100, Math.round((Math.min(len, known.duration) / Math.max(len, known.duration)) * 100));
      // cover art from the Cover Art Archive, first release that has one
      for (const rel of (best.releases || []).slice(0, 4)) {
        const c = await fetch(`https://coverartarchive.org/release/${rel.id}/front-250`, { method: "HEAD", redirect: "manual" });
        if (c.status >= 200 && c.status < 400) {
          out.art = `https://coverartarchive.org/release/${rel.id}/front-250`;
          await this.env.SHOW_KV.put(`sync-art:match:${slug}/${file}`, out.art);
          break;
        }
      }
    } catch (e) { out.status = "error"; }
    return out;
  }

  async countSong(file) {
    const s = this.stats;
    s.songs++;
    this.nightStats().songs = (this.nightStats().songs || 0) + 1;
    await this.saveStats();
  }

  async onJoin(device) {
    const s = this.stats, n = this.nightStats(), night = this.night();
    s.sessions++; n.sessions++;
    if (device) {
      if (!(await this.ctx.storage.get(`seen:${device}`))) { s.uniques++; await this.ctx.storage.put(`seen:${device}`, 1); }
      const nKey = `seen:${night}:${device}`;
      if (!(await this.ctx.storage.get(nKey))) { n.devices++; await this.ctx.storage.put(nKey, 1); }
    }
    const now = this.listeners();
    if (now > s.peak) { s.peak = now; s.peakAt = Date.now(); }
    if (now > n.peak) n.peak = now;
    await this.saveStats();
  }

  async webSocketMessage(ws, message) {
    let m;
    try { m = JSON.parse(message); } catch { return; }
    if (m.type === "sync") ws.send(JSON.stringify({ type: "timeline", timeline: this.named(this.timeline) }));
    // a listen counts once a phone has heard 60 seconds of the show
    if (m.type === "heard") {
      const a = ws.deserializeAttachment() || {};
      if (a.heard) return;
      a.heard = Date.now();
      ws.serializeAttachment(a);
      const s = this.stats, n = this.nightStats(), h = this.local().hour;
      s.heard++; n.heard = (n.heard || 0) + 1;
      s.years = s.years || {}; s.years[this.year()] = (s.years[this.year()] || 0) + 1;
      s.hours[h] = (s.hours[h] || 0) + 1;
      s.platforms[a.platform || "other"] = (s.platforms[a.platform || "other"] || 0) + 1;
      await this.saveStats();
      await this.event("session", "Listen counted");
    }
  }
  async webSocketClose(ws) { await this.onLeave(ws); }
  async webSocketError(ws) { await this.onLeave(ws); }
  async onLeave(ws) {
    const a = ws.deserializeAttachment() || {};
    if (a.joined && !a.counted) {
      a.counted = true;
      try { ws.serializeAttachment(a); } catch {}
      const ms = Math.min(Date.now() - a.joined, 6 * 3600e3);
      if (a.heard) { this.stats.listenMs += ms; this.nightStats().listenMs = (this.nightStats().listenMs || 0) + ms; }
      await this.saveStats();
    }
  }

  // FPP stopped reporting: note it once in the activity log
  async alarm() {
    if (!this.online() && this.timeline.updated && !this.offlineNoted) {
      this.offlineNoted = true;
      await this.event("offline", "Show player went offline");
    }
  }
}
