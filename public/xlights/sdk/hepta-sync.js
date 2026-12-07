/*! Hepta Show Sync listener SDK - (c) Sevans Technology
 *
 * Plays a show's soundtrack on this device, locked to the show's timeline.
 *
 *   <script src="https://sevans.io/xlights/sdk/hepta-sync.js"></script>
 *   <hepta-sync-player show="blossom-time" compact></hepta-sync-player>
 *
 * The API lives next to the script: <script>/../api/... (here https://sevans.io/xlights/api/...).
 * "compact" hides the show name, playlist, show times, message and links (for pages that show their own).
 *
 * or, without the ready-made player:
 *
 *   const hs = new HeptaSync({ show: "blossom-time" });
 *   hs.addEventListener("state", e => console.log(e.detail));
 *   button.onclick = () => hs.start();   // must be called from a tap
 */
(function () {
  "use strict";
  const DEFAULT_SERVER = (function () {
    try {
      const s = document.currentScript && document.currentScript.src;
      if (s) return s.replace(/[?#].*$/, "").replace(/\/sdk\/hepta-sync\.js$/, "");
    } catch (e) {}
    return "https://sevans.io/xlights";
  })();

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };
  function deviceId() {
    let id = store.get("hepta-sync-device", "");
    if (!id) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
      store.set("hepta-sync-device", id);
    }
    return id;
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const LONG_TRACK_S = 420; // longer songs stream instead of being decoded whole
  // 0.1 s of silence: played inside the Listen tap so the phone lets the <audio> player start later
  const SILENT_WAV = "data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==";

  // ---------------------------------------------------------------------------------
  // Clock: offset between performance.now() and the Hepta Show Sync server clock.
  // NTP-style: keep recent round trips, trust the one with the smallest round trip.
  // ---------------------------------------------------------------------------------
  class Clock {
    constructor(server) {
      this.server = server;
      this.samples = [];
      this.offset = null; // serverMs - perfMs
      this.rtt = null;
      this.timer = null;
    }
    async sample() {
      const t0 = performance.now();
      const r = await fetch(this.server + "/api/time?_=" + Math.random().toString(36).slice(2), { cache: "no-store" });
      const t1 = performance.now();
      const { t } = await r.json();
      return { rtt: t1 - t0, offset: t - (t0 + t1) / 2, at: t1 };
    }
    add(s) {
      this.samples.push(s);
      if (this.samples.length > 24) this.samples.shift();
      // ignore very old samples so a changed network path is picked up
      const fresh = this.samples.filter((x) => s.at - x.at < 120000);
      const best = fresh.reduce((a, b) => (b.rtt < a.rtt ? b : a));
      // smooth small changes between equally good samples
      const good = fresh.filter((x) => x.rtt <= best.rtt * 1.25 + 4);
      const offs = good.map((x) => x.offset).sort((a, b) => a - b);
      this.offset = offs[Math.floor(offs.length / 2)];
      this.rtt = best.rtt;
    }
    async burst(n) {
      try { await this.sample(); } catch (e) {} // warm up DNS/TLS; not used
      for (let i = 0; i < n; i++) {
        try { this.add(await this.sample()); } catch (e) {}
        await sleep(60);
      }
    }
    async start() {
      await this.burst(8);
      clearInterval(this.timer);
      this.timer = setInterval(() => this.sample().then((s) => this.add(s), () => {}), 4000);
    }
    stop() { clearInterval(this.timer); this.timer = null; }
    now() { return this.offset === null ? null : performance.now() + this.offset; }
  }

  // ---------------------------------------------------------------------------------
  // HeptaSync engine
  // ---------------------------------------------------------------------------------
  class HeptaSync extends EventTarget {
    constructor(opts) {
      super();
      opts = opts || {};
      this.server = (opts.server || DEFAULT_SERVER).replace(/\/$/, "");
      this.slug = opts.show;
      this.clock = new Clock(this.server);
      this.show = null;
      this.timeline = null;
      this.remember = opts.remember !== false;
      this.delayMs = this.remember ? Number(store.get("hepta-sync-delay", 0)) || 0 : 0;
      this.volume = 1;
      this.ctx = null;
      this.master = null;
      this.buffers = new Map(); // file -> Promise<AudioBuffer>
      this.voice = null; // { src, gain, file, anchorCtx, anchorPos, rate }
      this.ws = null;
      this.wsTries = 0;
      this.mode = "off";
      this.lastErr = null;
      this.listening = false;
      this.loop = null;
    }

    emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
    setMode(mode, extra) {
      // a listen counts once this phone has played 60 seconds of the show
      const now = performance.now();
      if (this.mode === "playing" && this.lastModeAt) this.heardMs = (this.heardMs || 0) + (now - this.lastModeAt);
      this.lastModeAt = now;
      if (!this.heardSent && this.heardMs >= 60000 && this.ws && this.ws.readyState === 1) {
        try { this.ws.send('{"type":"heard"}'); this.heardSent = true; } catch (e) {}
      }
      this.mode = mode;
      this.emit("state", Object.assign({ mode, errorMs: this.lastErr, rttMs: this.clock.rtt, delayMs: this.delayMs }, extra || {}));
    }

    // connect to the show for details (no audio yet)
    async connect() {
      if (this.ws) return;
      try {
        const r = await fetch(`${this.server}/api/show/${this.slug}`, { cache: "no-store" });
        if (r.ok) this.onShow(await r.json());
        else this.emit("error", { message: r.status === 404 ? "Show not found" : "Show unavailable" });
      } catch (e) {}
      this.openSocket();
    }
    openSocket() {
      const ua = navigator.userAgent || "";
      const plat = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "ios" : /Android/.test(ua) ? "android" : /Windows|Macintosh|Linux|CrOS/.test(ua) ? "desktop" : "other";
      const u = this.server.replace(/^http/, "ws") + `/api/show/${this.slug}/ws?d=${deviceId()}&p=${plat}`;
      const ws = new WebSocket(u);
      this.ws = ws;
      ws.onopen = () => { this.wsTries = 0; this.wsOpen = true; this.heardSent = false; };
      ws.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch (x) { return; }
        if (m.type === "hello" || m.type === "info") this.onShow(m.show);
        if (m.type === "timeline") this.onTimeline(m.timeline);
      };
      ws.onclose = () => {
        if (this.ws !== ws) return;
        this.ws = null;
        this.wsOpen = false;
        if (this.show && this.show.full && this.listening) this.setMode("full");
        const wait = Math.min(15000, 500 * 2 ** this.wsTries++);
        setTimeout(() => { if (!this.ws && this.wantSocket !== false) this.openSocket(); }, wait);
      };
      clearInterval(this.hb);
      this.hb = setInterval(() => { try { ws.readyState === 1 && ws.send('{"type":"hb"}'); } catch (e) {} }, 25000);
    }
    onShow(show) {
      if (!show) return;
      this.show = show;
      this.emit("show", show);
      if (show.timeline) this.onTimeline(show.timeline);
      if (show.upNext && show.upNext.file && this.listening) this.load(show.upNext.file).catch(() => {});
    }
    onTimeline(tl) {
      if (this.timeline && tl.seq && this.timeline.seq === tl.seq && this.timeline.file === tl.file) {
        // same moment in the show; only the names may have been edited
        if (tl.title !== this.timeline.title || tl.artist !== this.timeline.artist) {
          this.timeline = Object.assign({}, this.timeline, { title: tl.title, artist: tl.artist });
          this.emit("timeline", this.timeline);
        }
        return;
      }
      this.timeline = tl;
      this.emit("timeline", tl);
      if (this.listening) this.reconcile(true);
    }

    // where the show is, in ms into the current track, at a given server time
    showPosAt(serverMs) {
      const tl = this.timeline;
      if (!tl || tl.status === "idle" || !tl.file) return null;
      if (tl.status === "paused") return tl.posMs;
      const p = tl.posMs + (serverMs - tl.atMs) * (tl.rate || 1);
      if (tl.loop && tl.duration > 0) { const d = tl.duration * 1000; return ((p % d) + d) % d; }
      return p;
    }
    artUrl(file) { return file ? `${this.server}/api/show/${this.slug}/art/${encodeURIComponent(file)}` : ""; }
    position() {
      const now = this.clock.now();
      return now === null ? null : this.showPosAt(now);
    }

    // must run inside a tap/click so phones allow audio
    async start() {
      if (this.listening) return;
      this.listening = true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!this.ctx) {
        try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {} // play with the ringer switch off (iOS)
        this.ctx = new AC({ latencyHint: "playback" });
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(this.ctx.destination);
        // unlock on iOS: a short silent buffer inside the tap
        const b = this.ctx.createBuffer(1, 1, 22050), s = this.ctx.createBufferSource();
        s.buffer = b; s.connect(this.ctx.destination); s.start(0);
      }
      if (!this.el) {
        this.el = new Audio();
        this.el.preload = "auto";
        this.el.setAttribute("playsinline", "");
        this.el.src = SILENT_WAV;
        this.el.play().catch(() => {});
      }
      await this.ctx.resume();
      this.setMode("syncing");
      this.connect();
      await this.clock.start();
      this.loop = setInterval(() => this.reconcile(false), 500);
      document.addEventListener("visibilitychange", this._vis = () => {
        if (document.visibilityState === "visible" && this.listening) {
          this.ctx.resume();
          this.clock.burst(4).then(() => this.reconcile(true));
        }
      });
      this.reconcile(true);
    }
    stop() {
      this.listening = false;
      clearInterval(this.loop);
      this.clock.stop();
      if (this._vis) document.removeEventListener("visibilitychange", this._vis);
      this.stopVoice(0.05);
      if (this.el) { this.el.pause(); this.elFile = ""; }
      if (this.ctx) this.ctx.suspend();
      this.lastErr = null;
      this.setMode("off");
    }
    setDelay(ms) {
      this.delayMs = Math.max(-500, Math.min(1500, Math.round(ms)));
      if (this.remember) store.set("hepta-sync-delay", this.delayMs);
      this.reconcile(true);
      this.setMode(this.mode);
    }
    setVolume(v) {
      this.volume = Math.max(0, Math.min(1, v));
      if (this.master) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
      if (this.el) this.el.volume = this.volume;
    }

    load(file) {
      if (!this.buffers.has(file)) {
        const p = fetch(`${this.server}/api/show/${this.slug}/media/${encodeURIComponent(file)}`)
          .then((r) => { if (!r.ok) throw new Error("song not available"); return r.arrayBuffer(); })
          .then((ab) => new Promise((res, rej) => this.ctx.decodeAudioData(ab, res, rej)));
        p.catch(() => this.buffers.delete(file));
        this.buffers.set(file, p);
        // keep memory small on phones: the playing song plus one more
        while (this.buffers.size > 3) this.buffers.delete(this.buffers.keys().next().value);
      }
      return this.buffers.get(file);
    }

    // map between this AudioContext's clock and performance.now(): when will a sample scheduled
    // for context time t actually come out of the speaker?
    outputMap() {
      const ctx = this.ctx;
      let ts = ctx.getOutputTimestamp ? ctx.getOutputTimestamp() : null;
      if (!ts || !ts.performanceTime || !ts.contextTime) {
        ts = { contextTime: ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0), performanceTime: performance.now() };
      }
      return {
        perfAt: (ctxT) => ts.performanceTime + (ctxT - ts.contextTime) * 1000,
        ctxAt: (perfT) => ts.contextTime + (perfT - ts.performanceTime) / 1000,
      };
    }

    stopVoice(fade) {
      const v = this.voice;
      this.voice = null;
      if (!v) return;
      const t = this.ctx.currentTime;
      try {
        v.gain.gain.cancelScheduledValues(t);
        v.gain.gain.setValueAtTime(v.gain.gain.value, t);
        v.gain.gain.linearRampToValueAtTime(0, t + (fade || 0.03));
        v.src.stop(t + (fade || 0.03) + 0.01);
      } catch (e) {}
    }

    // streamed playback for long tracks: seek to the show's spot, then steer with small speed changes
    reconcileStream(tl) {
      this.stopVoice(0.05);
      const el = this.el, offset = this.clock.offset;
      if (!el) return;
      const lat = ((this.ctx && (this.ctx.outputLatency || this.ctx.baseLatency)) || 0.03) * 1000;
      const expected = this.showPosAt(performance.now() + offset + this.delayMs + lat);
      if (expected === null) return;
      if (this.elFile !== tl.file) {
        this.elFile = tl.file;
        el.src = `${this.server}/api/show/${this.slug}/media/${encodeURIComponent(tl.file)}`;
        el.volume = this.volume;
        this.elSeekAt = 0;
        this.setMode("loading", { file: tl.file });
      }
      if (expected / 1000 >= (tl.duration || Infinity) - 0.2) { el.pause(); return this.setMode("waiting"); }
      if (el.paused) {
        try { el.currentTime = (expected + 250) / 1000; } catch (e) {}
        el.playbackRate = 1;
        el.play().catch(() => this.setMode("unavailable", { file: tl.file }));
        this.elSeekAt = performance.now();
        return this.setMode("loading", { file: tl.file });
      }
      if (el.readyState < 3 || el.seeking) return this.setMode("loading", { file: tl.file });
      const err = el.currentTime * 1000 - expected;
      this.lastErr = Math.round(err);
      const settling = performance.now() - this.elSeekAt < 1500;
      if (Math.abs(err) > 150 && !settling) {
        el.currentTime = (expected + 120) / 1000; // seeking takes a moment; aim slightly ahead
        el.playbackRate = 1;
        this.elSeekAt = performance.now();
      } else {
        el.playbackRate = Math.abs(err) < 12 ? 1 : 1 - Math.max(-0.05, Math.min(0.05, err / 2000));
      }
      this.setMode("playing", { file: tl.file, streamed: true });
    }

    async reconcile(hard) {
      if (!this.listening || !this.ctx || this.busy) return;
      const tl = this.timeline;
      if (this.clock.offset === null) return this.setMode("syncing");
      if (!this.show || !tl) return this.setMode("waiting");
      if (tl.status !== "playing" || !tl.file) {
        this.stopVoice(0.15);
        if (this.el && !this.el.paused) this.el.pause();
        this.lastErr = null;
        return this.setMode(tl.status === "paused" ? "paused" : "waiting");
      }
      if (this.voice && this.voice.file !== tl.file) this.stopVoice(0.08);
      // long tracks (DJ mixes, ride-throughs) stream instead: decoding 25 minutes would run a phone out of memory
      if (!tl.loop && (tl.duration || 0) > LONG_TRACK_S) return this.reconcileStream(tl);
      if (this.el && !this.el.paused && this.elFile) { this.el.pause(); this.elFile = ""; }

      let buf;
      const pending = this.buffers.get(tl.file);
      if (!pending || !this.voice) {
        this.busy = true;
        if (!pending) this.setMode("loading", { file: tl.file });
        try { buf = await this.load(tl.file); }
        catch (e) { this.busy = false; return this.setMode("unavailable", { file: tl.file }); }
        this.busy = false;
        if (this.timeline !== tl) return this.reconcile(true); // song changed while loading
      }

      const map = this.outputMap();
      const ctx = this.ctx;
      const offset = this.clock.offset;

      if (this.voice) {
        // how far is what we're playing from where the show is, right now at the speaker?
        const audibleCtx = map.ctxAt(performance.now());
        const v = this.voice;
        let actual = v.anchorPos + (audibleCtx - v.anchorCtx) * 1000 * v.rate;
        if (v.loop && v.dur) actual = ((actual % v.dur) + v.dur) % v.dur;
        const expected = this.showPosAt(performance.now() + offset + this.delayMs);
        let err = actual - expected;
        if (tl.loop && v.dur) { err = ((err % v.dur) + v.dur * 1.5) % v.dur - v.dur / 2; } // compare around the loop point
        this.lastErr = Math.round(err);
        if (Math.abs(err) > 45 || (hard && Math.abs(err) > 20)) {
          this.stopVoice(0.04);
        } else {
          // small drift: nudge the speed (inaudible) instead of jumping
          const want = Math.abs(err) < 4 ? 1 : 1 - Math.max(-0.004, Math.min(0.004, err / 4000));
          if (want !== v.rate) {
            const now = ctx.currentTime;
            v.anchorPos += (now - v.anchorCtx) * 1000 * v.rate;
            v.anchorCtx = now;
            v.rate = want;
            v.src.playbackRate.setValueAtTime(want, now);
          }
          return this.setMode("playing", { file: tl.file });
        }
      }

      // (re)start: schedule a little ahead so it lands exactly where the show will be
      buf = buf || (await this.load(tl.file));
      const when = ctx.currentTime + 0.12;
      const audiblePerf = map.perfAt(when);
      const posMs = this.showPosAt(audiblePerf + offset + this.delayMs);
      if (posMs === null) return;
      if (!tl.loop && posMs >= buf.duration * 1000 - 50) { this.lastErr = null; return this.setMode("waiting"); }
      const src = ctx.createBufferSource();
      if (tl.loop) src.loop = true;
      const gain = ctx.createGain();
      src.buffer = buf;
      src.connect(gain).connect(this.master);
      gain.gain.setValueAtTime(0, when);
      gain.gain.linearRampToValueAtTime(1, when + 0.04);
      let startAt = when, startPos = posMs;
      if (posMs < 0) { startAt = when - posMs / 1000; startPos = 0; } // song starts slightly in the future
      src.start(startAt, startPos / 1000);
      this.voice = { src, gain, file: tl.file, anchorCtx: startAt, anchorPos: startPos, rate: 1, loop: !!tl.loop, dur: buf.duration * 1000 };
      src.onended = () => { if (this.voice && this.voice.src === src) this.voice = null; };
      this.lastErr = 0;
      this.setMode("playing", { file: tl.file });
    }
  }

  // ---------------------------------------------------------------------------------
  // <hepta-sync-player show="slug" server="https://sync.hepta.stream" compact>
  // Theme with CSS variables on the element: --hs-accent, --hs-bg, --hs-panel, --hs-ink, --hs-muted, --hs-line, --hs-font
  // ---------------------------------------------------------------------------------
  const MARK = `<svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="50,4 85.96,21.32 94.85,60.24 69.96,91.45 30.04,91.45 5.15,60.24 14.04,21.32" fill="currentColor"/><path d="M33 41a12 12 0 0 1 0 18M43 33a23 23 0 0 1 0 34M53 25a34 34 0 0 1 0 50" fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round"/><circle cx="25" cy="50" r="5" fill="#fff"/></svg>`;
  const CSS = `
  :host{--hs-accent:#7C5CFF;--hs-bg:#0B0D17;--hs-panel:#141829;--hs-ink:#E6E9F2;--hs-muted:#A8B0C2;--hs-line:#242a40;--hs-good:#3DDC97;--hs-warn:#E9B949;
    --hs-font:"Space Grotesk",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;display:block;color:var(--hs-ink);font-family:var(--hs-font)}
  *{box-sizing:border-box}
  .card{background:var(--hs-panel);border:1px solid var(--hs-line);border-radius:20px;padding:20px;display:grid;gap:16px}
  .top{display:flex;align-items:center;gap:12px}
  .mark{width:34px;height:34px;color:var(--hs-accent);flex:none}
  .name{font-weight:700;font-size:1.15rem;line-height:1.2}
  .sub{color:var(--hs-muted);font-size:.85rem}
  .big{appearance:none;border:0;border-radius:999px;background:var(--hs-accent);color:#fff;font:700 1.15rem var(--hs-font);padding:18px 22px;
    width:100%;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:10px;min-height:60px;transition:transform .1s,filter .2s}
  .big:active{transform:scale(.98)}
  .big.on{background:transparent;border:2px solid var(--hs-accent);color:var(--hs-ink)}
  .big svg{width:22px;height:22px}
  .now{display:grid;gap:6px}
  .label{text-transform:uppercase;letter-spacing:.08em;font-size:.7rem;color:var(--hs-muted);font-weight:600}
  .title{font-size:1.25rem;font-weight:700;line-height:1.25;overflow-wrap:anywhere}
  .artist{color:var(--hs-muted)}
  .nowtop{display:flex;gap:14px;align-items:center}
  .nowtop img{width:64px;height:64px;border-radius:10px;object-fit:cover;flex:none;background:var(--hs-line)}
  .bar{height:6px;background:var(--hs-line);border-radius:6px;overflow:hidden}
  .bar i{display:block;height:100%;width:0;background:var(--hs-accent);border-radius:6px}
  .times{display:flex;justify-content:space-between;font-size:.75rem;color:var(--hs-muted);font-variant-numeric:tabular-nums}
  .status{display:flex;align-items:center;gap:8px;font-size:.85rem;color:var(--hs-muted)}
  .dot{width:9px;height:9px;border-radius:50%;background:var(--hs-muted);flex:none}
  .dot.good{background:var(--hs-good);box-shadow:0 0 0 4px color-mix(in srgb,var(--hs-good) 20%,transparent)}
  .dot.warn{background:var(--hs-warn)}
  .row{display:flex;gap:8px;flex-wrap:wrap}
  .chip{appearance:none;border:1px solid var(--hs-line);background:transparent;color:var(--hs-ink);border-radius:999px;padding:8px 12px;font:500 .85rem var(--hs-font);cursor:pointer;min-height:38px}
  .chip[aria-pressed=true]{border-color:var(--hs-accent);background:color-mix(in srgb,var(--hs-accent) 18%,transparent)}
  details{border-top:1px solid var(--hs-line);padding-top:12px}
  summary{cursor:pointer;font-weight:600;font-size:.9rem;list-style:none;display:flex;justify-content:space-between}
  summary::after{content:"+";color:var(--hs-muted)} details[open] summary::after{content:"\\2212"}
  .adj{display:grid;gap:10px;margin-top:12px}
  input[type=range]{width:100%;accent-color:var(--hs-accent)}
  .nudge{display:flex;align-items:center;justify-content:space-between;gap:8px;font-variant-numeric:tabular-nums}
  ol{margin:10px 0 0;padding:0;list-style:none;display:grid;gap:2px;max-height:320px;overflow:auto}
  li{display:flex;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:10px;font-size:.92rem}
  li.cur{background:color-mix(in srgb,var(--hs-accent) 16%,transparent);font-weight:600}
  li small{color:var(--hs-muted);font-variant-numeric:tabular-nums}
  .msg{font-size:.92rem;line-height:1.5;color:var(--hs-ink);white-space:pre-line}
  .links{display:flex;gap:8px;flex-wrap:wrap}
  .links a{color:var(--hs-ink);text-decoration:none;border:1px solid var(--hs-line);border-radius:999px;padding:8px 14px;font-size:.85rem;font-weight:600}
  .links a:hover{border-color:var(--hs-accent)}
  .tip{font-size:.8rem;color:var(--hs-muted);line-height:1.45}
  .foot{font-size:.72rem;color:var(--hs-muted);text-align:center}
  .foot a{color:inherit}
  .compact .top,.compact #msg,.compact #links,.compact #plWrap,.compact #stWrap{display:none!important}
  [hidden]{display:none!important}`;

  const fmt = (ms) => {
    if (!isFinite(ms) || ms < 0) ms = 0;
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const PRESETS = [
    { id: "phone", label: "Phone speaker", ms: 0 },
    { id: "headphones", label: "Bluetooth", ms: 180 },
    { id: "car", label: "Car stereo", ms: 250 },
  ];

  class HeptaSyncPlayer extends HTMLElement {
    connectedCallback() {
      if (this.hs) return;
      const slug = this.getAttribute("show");
      this.hs = new HeptaSync({ show: slug, server: this.getAttribute("server") || undefined });
      const root = this.attachShadow({ mode: "open" });
      root.innerHTML = `<style>${CSS}</style>
      <div class="card" part="card">
        <div class="top"><span class="mark">${MARK}</span><div><div class="name" id="name">Loading show…</div><div class="sub" id="where"></div></div></div>
        <button class="big" id="go" type="button"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg><span>Listen on this phone</span></button>
        <div class="status"><span class="dot" id="dot"></span><span id="st">Tap Listen, then turn your volume up.</span></div>
        <div class="now" id="now">
          <div class="nowtop"><img id="art" alt="" hidden><div style="min-width:0">
          <div class="label" id="nowLabel">Now playing</div>
          <div class="title" id="title">—</div>
          <div class="artist" id="artist"></div></div></div>
          <div class="bar"><i id="prog"></i></div>
          <div class="times"><span id="el">0:00</span><span id="du">0:00</span></div>
        </div>
        <div class="sub" id="next" hidden></div>
        <div class="msg" id="msg" hidden></div>
        <div class="links" id="links" hidden></div>
        <details id="adjust"><summary>Listening through a car or Bluetooth?</summary>
          <div class="adj">
            <div class="row" id="presets"></div>
            <div class="nudge"><span class="sub">Fine tune</span><b id="dms">0 ms</b></div>
            <input type="range" id="delay" min="-300" max="800" step="10" aria-label="Audio delay in milliseconds">
            <div class="tip">If the music sounds behind the lights, slide right. Ahead of the lights, slide left. Your phone remembers this.</div>
            <label class="row" style="align-items:center"><input type="checkbox" id="wake"> <span class="sub">Keep my screen on while listening</span></label>
          </div>
        </details>
        <details id="plWrap" hidden><summary>Tonight's playlist</summary><ol id="pl"></ol></details>
        <details id="stWrap" hidden><summary>Show times</summary><ol id="times"></ol></details>
        <div class="foot">Synced by Hepta Show Sync from <a href="https://sevans.io" target="_blank" rel="noopener">Sevans Technology</a> · <span id="lc"></span></div>
      </div>`;
      const $ = (id) => root.getElementById(id);
      this.$ = $;
      const hs = this.hs;

      $("go").onclick = () => this.toggle();
      const presets = $("presets");
      PRESETS.forEach((p) => {
        const b = document.createElement("button");
        b.className = "chip"; b.type = "button"; b.textContent = p.label; b.dataset.ms = p.ms;
        b.onclick = () => { hs.setDelay(p.ms); this.paintDelay(); };
        presets.appendChild(b);
      });
      $("delay").oninput = (e) => { hs.setDelay(+e.target.value); this.paintDelay(); };
      $("wake").checked = store.get("hepta-sync-wake", true);
      $("wake").onchange = (e) => { store.set("hepta-sync-wake", e.target.checked); this.wake(); };
      this.paintDelay();

      hs.addEventListener("show", (e) => this.paintShow(e.detail));
      hs.addEventListener("timeline", () => this.paintNow());
      hs.addEventListener("state", (e) => this.paintState(e.detail));
      hs.addEventListener("error", (e) => { $("name").textContent = e.detail.message; });
      if (this.hasAttribute("compact")) root.querySelector(".card").classList.add("compact");
      hs.connect();
      this.tick = setInterval(() => this.paintProgress(), 250);
    }
    disconnectedCallback() { clearInterval(this.tick); this.hs && this.hs.stop(); }

    async toggle() {
      const hs = this.hs, b = this.$("go");
      if (hs.listening) {
        hs.stop();
        b.classList.remove("on");
        b.querySelector("span").textContent = "Listen on this phone";
        b.querySelector("svg").innerHTML = '<path d="M8 5v14l11-7z"/>';
        this.releaseWake();
      } else {
        b.classList.add("on");
        b.querySelector("span").textContent = "Stop listening";
        b.querySelector("svg").innerHTML = '<path d="M7 6h4v12H7zM13 6h4v12h-4z"/>';
        this.$("adjust").open = false;
        await hs.start();
        this.wake();
      }
    }
    async wake() {
      if (!this.hs.listening || !this.$("wake").checked || !("wakeLock" in navigator)) return this.releaseWake();
      try { this.lock = await navigator.wakeLock.request("screen"); } catch (e) {}
      if (!this._wv) document.addEventListener("visibilitychange", this._wv = () => { if (document.visibilityState === "visible") this.wake(); });
    }
    releaseWake() { try { this.lock && this.lock.release(); } catch (e) {} this.lock = null; }

    paintDelay() {
      const ms = this.hs.delayMs;
      this.$("delay").value = ms;
      this.$("dms").textContent = (ms > 0 ? "+" : "") + ms + " ms";
      this.$("presets").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.ms === ms)));
    }
    paintShow(s) {
      const $ = this.$;
      $("name").textContent = s.name || "Light show";
      $("where").textContent = s.address || "";
      $("msg").hidden = !s.message; $("msg").textContent = s.message || "";
      $("links").hidden = !(s.links && s.links.length);
      $("links").innerHTML = (s.links || []).map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join("");
      $("lc").textContent = s.listeners ? `${s.listeners} listening` : "";
      $("adjust").hidden = s.presets === false;
      $("next").hidden = !s.upNext;
      $("next").textContent = s.upNext ? `Up next: ${s.upNext.title || s.upNext.file}` : "";
      $("plWrap").hidden = !(s.playlist && s.playlist.length);
      $("stWrap").hidden = !(s.showTimes && s.showTimes.length);
      $("times").innerHTML = (s.showTimes || []).map((t) => `<li>${esc(t)}</li>`).join("");
      this.paintNow();
    }
    paintNow() {
      const s = this.hs.show || {}, tl = this.hs.timeline || {};
      const $ = this.$;
      const song = (s.playlist || []).find((x) => x.file === tl.file) || {};
      const playing = tl.status === "playing" && tl.file;
      $("nowLabel").textContent = playing ? "Now playing" : tl.status === "paused" ? "Paused" : "Between songs";
      $("title").textContent = playing || tl.status === "paused" ? tl.title || song.title || (tl.file || "").replace(/\.[^.]+$/, "") : nextShowText(s) || "The show will start soon";
      $("artist").textContent = playing ? tl.artist || song.artist || "" : "";
      this.duration = tl.duration || song.duration || 0;
      const art = $("art"), want = playing ? this.hs.artUrl(tl.file) : "";
      if (want !== this.artFor) {
        this.artFor = want; art.hidden = true;
        if (want) { art.onload = () => { if (this.artFor === want) art.hidden = false; }; art.onerror = () => { art.hidden = true; }; art.src = want; }
      }
      $("du").textContent = fmt(this.duration * 1000);
      $("pl").innerHTML = (s.playlist || []).map((x) => `<li class="${x.file === tl.file && playing ? "cur" : ""}"><span>${esc(x.title || x.file)}${x.artist ? ` <small>· ${esc(x.artist)}</small>` : ""}</span><small>${x.duration ? fmt(x.duration * 1000) : ""}</small></li>`).join("");
    }
    paintProgress() {
      const pos = this.hs.position();
      const d = this.duration * 1000;
      if (pos === null || !d) { this.$("prog").style.width = "0"; this.$("el").textContent = "0:00"; return; }
      this.$("prog").style.width = Math.min(100, (pos / d) * 100) + "%";
      this.$("el").textContent = fmt(Math.min(pos, d));
    }
    paintState(st) {
      const dot = this.$("dot"), txt = this.$("st");
      dot.className = "dot";
      const text = {
        off: "Tap Listen, then turn your volume up.",
        syncing: "Syncing your phone's clock…",
        waiting: "Connected. Music starts with the next song.",
        paused: "The show is paused.",
        loading: "Loading the song…",
        unavailable: "This song isn't available to stream.",
        full: "The show is full right now. Try again in a few minutes.",
        playing: "In sync with the show",
      }[st.mode] || "";
      if (st.mode === "playing") {
        dot.classList.add(Math.abs(st.errorMs || 0) <= 25 ? "good" : "warn");
        const acc = st.rttMs ? Math.max(2, Math.round(st.rttMs / 2)) : null;
        txt.textContent = text + (acc && acc > 40 ? " (weak signal)" : "");
      } else {
        if (st.mode === "waiting" || st.mode === "syncing" || st.mode === "loading") dot.classList.add("warn");
        txt.textContent = text;
      }
      if (this.hs.show) this.$("lc").textContent = this.hs.show.listeners ? `${this.hs.show.listeners} listening` : "";
    }
  }
  function nextShowText(s) {
    if (s.nextShow && s.nextShow.start) {
      const d = new Date(s.nextShow.start);
      const same = new Date().toDateString() === d.toDateString();
      return `Next show ${same ? "tonight" : d.toLocaleDateString([], { weekday: "long" })} at ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
    }
    return "";
  }

  window.HeptaSync = HeptaSync;
  if (!customElements.get("hepta-sync-player")) customElements.define("hepta-sync-player", HeptaSyncPlayer);
})();
