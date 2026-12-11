/* Christmas pixel lights for the xLights pages.
   - Straight strips of the show page's own bulbs along the top edge of each section, running pixel effects
     the way an xLights sequence does (Chase, Wave, Twinkle, Color Wash, Bars, Butterfly). Click a strip for
     the next effect.
   - Any element with data-xl-strip becomes a strip too (used for the Show Doctor hero).
   - Light pixel snow behind the page.
   Steady lights and no snow for people who ask for reduced motion.
   <script src="/xlights/lights.js" defer data-strips="CSS selector" data-snow="off"></script>
   data-strips picks the sections that get a strip (default: every section in <main> after the first). */
(() => {
  if (window.__sdLights) return;
  window.__sdLights = true;
  const me = document.currentScript;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // The show page's own palette
  const COLORS = ["#ff4d5e", "#3ccf7e", "#E9B949", "#5ab0ff", "#b9a8ff", "#ff9f43"];

  const css = document.createElement("style");
  css.textContent = `
  .xl-edge { position: relative; }
  .xl-strip { --gap: 30px; position: relative; display: flex; justify-content: space-between; align-items: flex-start;
    width: min(880px, calc(100% - 40px)); margin: 0 auto; height: 30px; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .xl-edge > .xl-strip { position: absolute; top: 0; left: 50%; transform: translate(-50%, -36px); margin: 0; z-index: 2; }
  .xl-strip::before { content: ''; position: absolute; left: -10px; right: -10px; top: 3px; border-top: 2px solid #2b3150; }
  .xl-strip i { position: relative; top: 9px; width: 12px; height: 17px; flex: none;
    border-radius: 50% 50% 50% 50% / 60% 60% 40% 40%; background: var(--c); opacity: var(--o, 1);
    box-shadow: 0 0 calc(4px + 12px * var(--o, 1)) calc(3px * var(--o, 1)) var(--c);
    transition: opacity .12s linear, box-shadow .12s linear, background-color .4s linear; }
  .xl-strip i::before { content: ''; position: absolute; top: -6px; left: 2px; width: 8px; height: 6px; background: #3a4160; border-radius: 2px; }
  .xl-strip .xl-fx { position: absolute; right: 0; top: 32px; font: 600 10px/1 system-ui, sans-serif; letter-spacing: .12em;
    text-transform: uppercase; color: #9aa3b8; opacity: 0; transition: opacity .4s; pointer-events: none; }
  .xl-strip .xl-fx.on { opacity: 1; }
  .strand::before { border-radius: 0 !important; height: 0 !important; top: 11px !important; }   /* straight wire on the original strands too */
  canvas.xl-snow { position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 3; opacity: .8; }
  `;
  document.head.appendChild(css);

  // ------------------------------------------------------------ effects, named like xLights' own
  const hsl = (h) => `hsl(${((h % 360) + 360) % 360} 90% 62%)`;
  const FX = [
    { name: "Chase", fn: (i, f, n, s) => { const k = (i - f) % 5; s.c = COLORS[Math.floor(i / 1) % COLORS.length]; s.o = k === 0 ? 1 : k === -1 || k === 4 ? .5 : .12; } },
    { name: "Wave", fn: (i, f, n, s) => { s.c = COLORS[i % COLORS.length]; s.o = .15 + .85 * (.5 + .5 * Math.sin(i * .55 - f * .35)) ** 2; } },
    { name: "Twinkle", fn: (i, f, n, s) => { s.c = COLORS[i % COLORS.length]; if (Math.random() < .1) s.o = s.o > .5 ? .18 : 1; } },
    { name: "Color Wash", fn: (i, f, n, s) => { s.o = 1; s.c = hsl(f * 5); } },
    { name: "Bars", fn: (i, f, n, s) => { s.o = 1; s.c = COLORS[Math.floor((i + f / 2) / 3) % COLORS.length]; } },
    { name: "Butterfly", fn: (i, f, n, s) => { const m = Math.abs(i - (n - 1) / 2); s.o = 1; s.c = hsl(m * 28 - f * 8); } },
    { name: "Steady", fn: (i, f, n, s) => { s.c = COLORS[i % COLORS.length]; s.o = 1; } },
  ];

  const strips = [];
  function makeStrip(host) {
    const strip = host.matches("[data-xl-strip]") ? host : document.createElement("div");
    strip.classList.add("xl-strip");
    strip.setAttribute("aria-hidden", "true");
    strip.title = "Click for the next effect";
    if (strip !== host) { host.classList.add("xl-edge"); host.prepend(strip); }
    const label = document.createElement("span");
    label.className = "xl-fx";
    const st = { el: strip, label, bulbs: [], state: [], fx: (strips.length * 2) % (FX.length - 1), frame: 0, since: 0, seen: false };
    st.fill = () => {
      const n = Math.max(6, Math.min(30, Math.floor(strip.clientWidth / 30)));
      if (n === st.bulbs.length) return;
      strip.innerHTML = "";
      st.bulbs = []; st.state = [];
      for (let i = 0; i < n; i++) {
        const b = document.createElement("i");
        strip.appendChild(b);
        st.bulbs.push(b); st.state.push({ c: COLORS[i % COLORS.length], o: 1 });
      }
      strip.appendChild(label);
      paint(st);
    };
    strip.addEventListener("click", () => {
      st.fx = (st.fx + 1) % (FX.length - 1); st.since = 0;
      label.textContent = FX[st.fx].name; label.classList.add("on");
      clearTimeout(st.t); st.t = setTimeout(() => label.classList.remove("on"), 1500);
    });
    strips.push(st);
    st.fill();
  }
  function paint(st) {
    const e = still ? FX[FX.length - 1] : FX[st.fx], n = st.bulbs.length;
    st.bulbs.forEach((b, i) => {
      const s = st.state[i];
      e.fn(i, st.frame, n, s);
      b.style.setProperty("--c", s.c);
      b.style.setProperty("--o", s.o.toFixed(2));
    });
  }

  const sel = (me && me.dataset.strips) || "main > section:not(:first-child), main section:not(:first-of-type)";
  const hosts = new Set([...document.querySelectorAll(sel)]);
  document.querySelectorAll("[data-xl-strip]").forEach((el) => hosts.add(el));
  hosts.forEach(makeStrip);

  let rw;
  addEventListener("resize", () => { clearTimeout(rw); rw = setTimeout(() => strips.forEach((s) => s.fill()), 200); });
  if (!still) {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      const st = strips.find((s) => s.el === e.target); if (st) st.seen = e.isIntersecting;
    }));
    strips.forEach((s) => io.observe(s.el));
    setInterval(() => {
      if (document.hidden) return;
      for (const st of strips) {
        if (!st.seen) continue;
        st.frame++; st.since++;
        if (st.since > 80) { st.fx = (st.fx + 1) % (FX.length - 1); st.since = 0; }   // new effect every ~10 s
        paint(st);
      }
    }, 125);
  }

  // ------------------------------------------------------------ pixel snow
  if (still || (me && me.dataset.snow === "off")) return;
  const cv = document.createElement("canvas");
  cv.className = "xl-snow";
  cv.setAttribute("aria-hidden", "true");
  document.body.prepend(cv);
  const ctx = cv.getContext("2d");
  let flakes = [], W = 0, H = 0;
  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.min(70, Math.round(W * H / 18000));
    while (flakes.length < n) flakes.push(flake(true));
    flakes.length = n;
  }
  function flake(anywhere) {
    return {
      x: Math.random() * W, y: anywhere ? Math.random() * H : -6,
      s: Math.random() < .3 ? 3 : 2, v: .25 + Math.random() * .5, drift: Math.random() * Math.PI * 2,
      c: Math.random() < .2 ? COLORS[Math.floor(Math.random() * COLORS.length)] : "#ffffff", a: .25 + Math.random() * .4,
    };
  }
  function tick() {
    if (!document.hidden) {
      ctx.clearRect(0, 0, W, H);
      for (const f of flakes) {
        f.y += f.v; f.drift += .012; f.x += Math.sin(f.drift) * .25;
        if (f.y > H + 6) Object.assign(f, flake(false));
        ctx.globalAlpha = f.a;
        ctx.fillStyle = f.c; ctx.shadowColor = f.c; ctx.shadowBlur = f.s * 3;
        ctx.fillRect(Math.round(f.x), Math.round(f.y), f.s, f.s);
      }
    }
    requestAnimationFrame(tick);
  }
  size();
  addEventListener("resize", size);
  requestAnimationFrame(tick);
})();
