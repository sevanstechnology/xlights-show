// Hepta Sync, built into the light show page: the show's music on every phone, locked to the lights.
// (c) Sevans Technology
//
//   GET  /xlights/api/time                        shared clock (phones and FPP measure their offset to it)
//   GET  /xlights/api/show/<show>                 public details, live timeline, playlist
//   WS   /xlights/api/show/<show>/ws              live updates for phones
//   POST /xlights/api/show/<show>/state           FPP: "at server time T the song was at position P"   (key)
//   POST /xlights/api/show/<show>/info            FPP: playlist, up next, next show time               (key)
//   PUT  /xlights/api/show/<show>/media/<file>    FPP: upload a song                                    (key)
//   GET  /xlights/api/show/<show>/media/<file>    phones: download a song
//   GET  /xlights/api/show/<show>/stats           listeners now, peaks, unique devices per night       (key)
//
// The key is the same one FPP already uses for /xlights/show/api/update: only its SHA-256 is kept here
// (UPDATE_KEY_SHA256 in wrangler.jsonc). Songs are stored in the SHOW_KV namespace in 20 MB pieces (95 MB per song max).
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

  const m = p.match(/^\/xlights\/api\/show\/([a-z0-9-]+)(\/.*)?$/);
  if (!m) return err(404, "not found");
  const slug = m[1], rest = m[2] || "/";
  // this site runs one show, plus the always-on "demo" show behind the Hear the sync page
  const demo = slug === DEMO_SLUG;
  if (!demo && (!env.SYNC_SHOW || slug !== env.SYNC_SHOW)) return err(404, "no such show");
  if (demo && rest.startsWith("/media/")) {
    if (request.method !== "GET" && request.method !== "HEAD") return err(405, "the demo is read-only");
    return env.ASSETS.fetch(new Request(new URL(DEMO_ASSET, url).toString(), { method: request.method, headers: request.headers }));
  }
  if (demo && request.method !== "GET") return err(405, "the demo is read-only");

  // owner dashboard: which songs are uploaded
  if (rest === "/media" && request.method === "GET") {
    if (!(await keyOk(request, env))) return err(401, "show key required");
    const prefix = `sync-media-meta:${slug}/`, files = [];
    let cursor;
    do {
      const page = await env.SHOW_KV.list({ prefix, cursor });
      for (const k of page.keys) files.push({ name: k.name.slice(prefix.length), ...(k.metadata || {}) });
      cursor = page.list_complete ? null : page.cursor;
    } while (cursor);
    return json({ files });
  }
  const mm = rest.match(/^\/media\/(.+)$/);
  if (mm) return media(request, env, slug, cleanMediaName(mm[1]));

  const show = env.SHOWS.get(env.SHOWS.idFromName(slug));
  const fwd = new URL(request.url);
  fwd.pathname = rest;
  const h = new Headers(request.headers);
  h.set("X-Hepta-Show", slug);
  return show.fetch(new Request(fwd.toString(), { method: request.method, headers: h, body: request.body }));
}

async function media(request, env, slug, name) {
  if (!name) return err(400, "bad file name");
  const key = `sync-media:${slug}/${name}`, metaKey = `sync-media-meta:${slug}/${name}`;
  if (request.method === "PUT" || request.method === "DELETE") {
    if (!(await keyOk(request, env))) return err(401, "show key required");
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

// ======================================================================================
// Show: the live timeline, show info, listener sockets and stats. WebSocket hibernation keeps
// idle listeners free.
// ======================================================================================
export class Show {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    ctx.blockConcurrencyWhile(async () => {
      const got = await ctx.storage.get(["timeline", "info", "stats"]);
      this.timeline = got.get("timeline") || { status: "idle", seq: 0 };
      this.info = got.get("info") || { playlist: [], showTimes: [] };
      this.stats = got.get("stats") || { peak: 0, peakAt: 0, sessions: 0, uniques: 0, listenMs: 0, nights: {} };
    });
    // heartbeat pings are answered without waking the object
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"type":"hb"}', '{"type":"hb"}'));
  }

  listeners() { return this.ctx.getWebSockets("listener").length; }

  // the owner's title/artist edits (dashboard > Tracks) win over the file's own tags
  named(x) {
    if (!x || !x.file) return x;
    const o = (this.info.overrides || {})[x.file];
    return o ? { ...x, title: o.title || x.title, artist: o.artist || x.artist } : x;
  }

  publicInfo(slug) {
    return {
      slug,
      name: this.info.name || this.env.SYNC_SHOW_NAME || "Light show",
      address: this.info.address || "",
      message: this.info.message || "",
      links: this.info.links || [],
      timeline: this.named(this.timeline),
      playlist: (this.info.playlist || []).map((x) => this.named(x)),
      upNext: this.named(this.info.upNext || null),
      showTimes: this.info.showTimes || [],
      nextShow: this.info.nextShow || null,
      sourceOnline: !!this.timeline.updated && Date.now() - this.timeline.updated < 45000,
      listeners: this.listeners(),
      full: this.listeners() >= (Number(this.env.SYNC_MAX_LISTENERS) || 2000),
      t: Date.now(),
    };
  }

  broadcast(obj) {
    const msg = JSON.stringify(obj);
    for (const ws of this.ctx.getWebSockets("listener")) {
      try { ws.send(msg); } catch { /* closed */ }
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    const p = url.pathname;
    const slug = request.headers.get("X-Hepta-Show") || "";
    if (slug === DEMO_SLUG) {
      this.timeline = { ...DEMO_TIMELINE, updated: Date.now() };
      this.info = { name: "Hear the sync", playlist: [{ file: DEMO_FILE, title: DEMO_TIMELINE.title, artist: DEMO_TIMELINE.artist, duration: 32 }], showTimes: [] };
    }

    if (p === "/" && request.method === "GET") return json(this.publicInfo(slug));

    if (p === "/ws") {
      if (request.headers.get("Upgrade") !== "websocket") return err(426, "websocket only");
      if (this.listeners() >= (Number(this.env.SYNC_MAX_LISTENERS) || 2000)) return err(503, "the show is at its listener limit");
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server, ["listener"]);
      const device = (url.searchParams.get("d") || "").replace(/[^a-f0-9]/g, "").slice(0, 40);
      server.serializeAttachment({ joined: Date.now(), device });
      await this.onJoin(device);
      server.send(JSON.stringify({ type: "hello", show: this.publicInfo(slug) }));
      return new Response(null, { status: 101, webSocket: client });
    }

    if (p === "/state" && request.method === "POST") {
      if (!(await keyOk(request, this.env))) return err(401, "show key required");
      const b = await request.json().catch(() => null);
      if (!b) return err(400, "json body required");
      const now = Date.now();
      const status = ["playing", "paused", "idle"].includes(b.status) ? b.status : "idle";
      const prev = this.timeline;
      const next = {
        status,
        file: status === "idle" ? "" : cleanMediaName(b.file || ""),
        title: String(b.title || "").slice(0, 120),
        artist: String(b.artist || "").slice(0, 120),
        duration: Number(b.duration) || 0,
        posMs: Math.max(0, Number(b.posMs) || 0),
        // when (on the shared clock) that position was true; trusted within reason
        atMs: Math.abs((Number(b.atMs) || now) - now) < 30000 ? Number(b.atMs) : now,
        rate: 1,
        updated: now,
        seq: (prev.seq || 0) + 1,
      };
      // a heartbeat that agrees with what phones already have only refreshes "updated"
      const predicted = prev.status === "playing" ? prev.posMs + (next.atMs - prev.atMs) : prev.posMs;
      if (prev.status === next.status && prev.file === next.file && Math.abs(predicted - next.posMs) < 12 && !b.force) {
        this.timeline.updated = now;
        await this.ctx.storage.put("timeline", this.timeline);
        return json({ ok: true, changed: false, listeners: this.listeners() });
      }
      this.timeline = next;
      await this.ctx.storage.put("timeline", next);
      if (next.status === "playing" && next.file && (prev.file !== next.file || prev.status === "idle")) this.countSong();
      this.broadcast({ type: "timeline", timeline: this.named(next) });
      return json({ ok: true, changed: true, listeners: this.listeners() });
    }

    if (p === "/info" && request.method === "POST") {
      if (!(await keyOk(request, this.env))) return err(401, "show key required");
      const b = await request.json().catch(() => ({}));
      const clip = (s, n = 120) => String(s || "").replace(/[\u0000-\u001f]/g, " ").slice(0, n);
      const song = (x) => ({ file: cleanMediaName(x.file || ""), title: clip(x.title), artist: clip(x.artist), duration: Number(x.duration) || 0 });
      const I = this.info;
      if (Array.isArray(b.playlist)) I.playlist = b.playlist.slice(0, 200).map(song);
      if ("upNext" in b) I.upNext = b.upNext ? song(b.upNext) : null;
      if (Array.isArray(b.showTimes)) I.showTimes = b.showTimes.slice(0, 30).map((s) => clip(s, 80));
      if ("nextShow" in b) I.nextShow = b.nextShow ? { start: Number(b.nextShow.start) || 0, label: clip(b.nextShow.label, 80) } : null;
      if ("message" in b) I.message = clip(b.message, 400);
      if ("address" in b) I.address = clip(b.address, 160);
      if (b.name) I.name = clip(b.name, 80);
      // details about the show player, for the owner's dashboard only
      if (b.source && typeof b.source === "object") {
        const src = {};
        for (const k of ["fpp", "platform", "host", "plugin", "timing", "resolution"]) src[k] = clip(b.source[k], 80);
        for (const k of ["offsetMs", "clockRttMs"]) src[k] = Number(b.source[k]) || 0;
        I.source = { ...src, seen: Date.now() };
      }
      if (Array.isArray(b.links)) I.links = b.links.slice(0, 6).map((l) => ({ label: clip(l.label, 40), url: /^https:\/\//.test(l.url || "") ? clip(l.url, 300) : "" })).filter((l) => l.url);
      await this.ctx.storage.put("info", I);
      this.broadcast({ type: "info", show: this.publicInfo(slug) });
      return json({ ok: true });
    }

    if (p === "/stats" && request.method === "GET") {
      if (!(await keyOk(request, this.env))) return err(401, "show key required");
      return json({ ...this.stats, listeningNow: this.listeners(), maxListeners: Number(this.env.SYNC_MAX_LISTENERS) || 2000,
        source: this.info.source || null, timelineUpdated: this.timeline.updated || 0 });
    }

    // owner: track titles and artists shown to listeners
    if (p === "/tracks") {
      if (!(await keyOk(request, this.env))) return err(401, "show key required");
      const I = this.info;
      I.overrides = I.overrides || {};
      if (request.method === "POST") {
        const b = await request.json().catch(() => ({}));
        const file = cleanMediaName(b.file || "");
        if (!file) return err(400, "file required");
        const clip = (v) => String(v || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 120);
        const title = clip(b.title), artist = clip(b.artist);
        if (title || artist) I.overrides[file] = { title, artist };
        else delete I.overrides[file];
        await this.ctx.storage.put("info", I);
        this.broadcast({ type: "info", show: this.publicInfo(slug) });
      }
      return json({ overrides: I.overrides, playlist: I.playlist || [] });
    }

    return err(404, "not found");
  }

  async countSong() {
    const s = this.stats;
    s.songs = (s.songs || 0) + 1;
    const night = new Date(Date.now() - 6 * 3600e3).toISOString().slice(0, 10);
    s.nights[night] = s.nights[night] || { sessions: 0, peak: 0, devices: 0 };
    s.nights[night].songs = (s.nights[night].songs || 0) + 1;
    await this.ctx.storage.put("stats", s);
  }

  async onJoin(device) {
    const s = this.stats;
    s.sessions++;
    const night = new Date(Date.now() - 6 * 3600e3).toISOString().slice(0, 10); // shows run past midnight
    s.nights[night] = s.nights[night] || { sessions: 0, peak: 0, devices: 0 };
    s.nights[night].sessions++;
    if (device) {
      if (!(await this.ctx.storage.get(`seen:${device}`))) { s.uniques++; await this.ctx.storage.put(`seen:${device}`, 1); }
      const nKey = `seen:${night}:${device}`;
      if (!(await this.ctx.storage.get(nKey))) { s.nights[night].devices++; await this.ctx.storage.put(nKey, 1); }
    }
    const now = this.listeners();
    if (now > s.peak) { s.peak = now; s.peakAt = Date.now(); }
    if (now > s.nights[night].peak) s.nights[night].peak = now;
    const keys = Object.keys(s.nights).sort();
    while (keys.length > 60) delete s.nights[keys.shift()];
    await this.ctx.storage.put("stats", s);
  }

  async webSocketMessage(ws, message) {
    let m;
    try { m = JSON.parse(message); } catch { return; }
    if (m.type === "sync") ws.send(JSON.stringify({ type: "timeline", timeline: this.named(this.timeline) }));
  }
  async webSocketClose(ws) { await this.onLeave(ws); }
  async webSocketError(ws) { await this.onLeave(ws); }
  async onLeave(ws) {
    const a = ws.deserializeAttachment() || {};
    if (a.joined && !a.counted) {
      a.counted = true;
      try { ws.serializeAttachment(a); } catch {}
      this.stats.listenMs += Math.min(Date.now() - a.joined, 6 * 3600e3);
      await this.ctx.storage.put("stats", this.stats);
    }
  }
}
