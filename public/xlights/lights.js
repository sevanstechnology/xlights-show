/* Christmas pixel lights for the xLights pages.
   - A C9 light string draped under the header, running xLights-style effects (chase, twinkle, wave, rainbow).
     Click any bulb to switch to the next effect.
   - Light "pixel snow" falling behind the page.
   Respects prefers-reduced-motion (steady lights, no snow). Pages opt in with:
   <script src="/xlights/lights.js" defer></script>   Add data-snow="off" on the script tag to skip the snow. */
(() => {
  if (window.__sdLights) return;
  window.__sdLights = true;
  const me = document.currentScript;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const COLORS = ["#ff3b4e", "#ffb627", "#2fe07f", "#36c5ff", "#a27bff", "#ff7a2f", "#ff5ec4"];
  const NS = "http://www.w3.org/2000/svg";

  const css = document.createElement("style");
  css.textContent = `
  .xl-string { position: relative; z-index: 5; height: 58px; margin-bottom: -58px; pointer-events: none; overflow: hidden; }
  .xl-string svg { display: block; width: 100%; height: 58px; }
  .xl-string .bulb { pointer-events: auto; cursor: pointer; }
  .xl-string .glass { transition: opacity .18s linear, fill .5s linear; }
  .xl-string .halo { transition: opacity .18s linear, fill .5s linear; }
  .xl-string .bulb:hover .glass { opacity: 1 !important; }
  .xl-string .pop { animation: xl-pop .45s ease-out; transform-box: fill-box; transform-origin: 50% 0; }
  @keyframes xl-pop { 0% { transform: rotate(0) } 30% { transform: rotate(14deg) } 60% { transform: rotate(-9deg) } 100% { transform: rotate(0) } }
  .xl-fx { position: absolute; right: 14px; top: 40px; font: 600 10px/1 system-ui, sans-serif; letter-spacing: .1em; text-transform: uppercase; color: rgba(245,247,250,.45); opacity: 0; transition: opacity .4s; }
  .xl-fx.on { opacity: 1; }
  canvas.xl-snow { position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 3; opacity: .8; }
  `;
  document.head.appendChild(css);

  // ------------------------------------------------------------ the light string
  const wrap = document.createElement("div");
  wrap.className = "xl-string";
  wrap.setAttribute("aria-hidden", "true");
  const label = document.createElement("div");
  label.className = "xl-fx";
  wrap.appendChild(label);
  const anchor = document.querySelector("header.site");
  if (anchor) anchor.after(wrap); else document.body.prepend(wrap);

  let bulbs = [];
  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function build() {
    const W = Math.max(320, wrap.clientWidth || innerWidth);
    const step = W < 600 ? 38 : 46, swag = step * 4, top = 4, sag = 14;
    const svg = el("svg", { viewBox: `0 0 ${W} 58`, preserveAspectRatio: "none" });
    let d = `M0 ${top}`;
    for (let x = 0; x < W; x += swag) d += ` Q${x + swag / 2} ${top + sag * 2} ${x + swag} ${top}`;
    el("path", { d, fill: "none", stroke: "#1d4a2c", "stroke-width": 2.2 }, svg);
    el("path", { d, fill: "none", stroke: "#2f6b40", "stroke-width": .8, transform: "translate(0 -.6)" }, svg);
    bulbs = [];
    let i = 0;
    for (let x = step / 2; x < W; x += step, i++) {
      const t = (x % swag) / swag;
      const y = top + 4 * sag * t * (1 - t);
      const tilt = (t - .5) * -28;
      const g = el("g", { class: "bulb", transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, svg);
      const inner = el("g", { transform: `rotate(${tilt.toFixed(1)})` }, g);
      const c = COLORS[i % COLORS.length];
      const halo = el("circle", { class: "halo", cx: 0, cy: 16, r: 15, fill: c, opacity: .25, filter: "url(#xlblur)" }, inner);
      el("rect", { x: -3.2, y: 0, width: 6.4, height: 7, rx: 1.4, fill: "#173d24" }, inner);
      const glass = el("path", { class: "glass", d: "M-4.6 7 C-7.5 12 -6.6 21 0 27 C6.6 21 7.5 12 4.6 7 Z", fill: c }, inner);
      el("path", { d: "M-2.2 10 C-3.4 13 -3.2 17 -1.6 20", stroke: "rgba(255,255,255,.55)", "stroke-width": 1.2, fill: "none", "stroke-linecap": "round" }, inner);
      g.addEventListener("click", () => {
        inner.classList.remove("pop"); void inner.getBBox(); inner.classList.add("pop");
        next(true);
      });
      bulbs.push({ glass, halo, base: c, color: c, on: 1 });
    }
    const defs = el("defs", {}, svg);
    const f = el("filter", { id: "xlblur", x: "-50%", y: "-50%", width: "200%", height: "200%" }, defs);
    el("feGaussianBlur", { stdDeviation: 5 }, f);
    wrap.querySelector("svg")?.remove();
    wrap.prepend(svg);
    paint(0);
  }

  // ------------------------------------------------------------ effects, named like xLights' own
  const hsl = (h) => `hsl(${h % 360} 95% 60%)`;
  const FX = [
    { name: "Chase", fn: (b, i, f) => { b.color = b.base; b.on = (i + f) % 4 === 0 ? 1 : (i + f) % 4 === 1 ? .55 : .12; } },
    { name: "Twinkle", fn: (b) => { b.color = b.base; if (Math.random() < .12) b.on = b.on > .5 ? .15 : 1; } },
    { name: "Color Wash", fn: (b, i, f) => { b.on = 1; b.color = hsl(f * 6); } },
    { name: "Rainbow", fn: (b, i, f) => { b.on = 1; b.color = hsl(i * 22 + f * 9); } },
    { name: "Bars", fn: (b, i, f) => { b.on = 1; b.color = COLORS[Math.floor((i + f / 2) / 3) % COLORS.length]; } },
    { name: "Strobe", fn: (b, i, f) => { b.color = "#fff7e0"; b.on = Math.random() < .07 ? 1 : .08; } },
    { name: "Steady", fn: (b) => { b.color = b.base; b.on = 1; } },
  ];
  let fx = 0, frame = 0, since = 0;
  function paint(f) {
    const e = FX[fx];
    bulbs.forEach((b, i) => {
      e.fn(b, i, f);
      b.glass.setAttribute("fill", b.color);
      b.halo.setAttribute("fill", b.color);
      b.glass.style.opacity = .35 + .65 * b.on;
      b.halo.style.opacity = .05 + .4 * b.on;
    });
  }
  let labelTimer;
  function next(byClick) {
    fx = (fx + 1) % (still ? 1 : FX.length - 1);
    since = 0;
    if (byClick) {
      label.textContent = "Effect: " + FX[fx].name;
      label.classList.add("on");
      clearTimeout(labelTimer);
      labelTimer = setTimeout(() => label.classList.remove("on"), 1600);
    }
  }
  build();
  let rw;
  addEventListener("resize", () => { clearTimeout(rw); rw = setTimeout(build, 200); });
  if (still) { fx = FX.length - 1; paint(0); }
  else {
    setInterval(() => {
      if (document.hidden) return;
      frame++; since++;
      if (since > 75) next(false);   // a new effect every ~10 seconds
      paint(frame);
    }, 130);
  }

  // ------------------------------------------------------------ pixel snow
  if (still || (me && me.dataset.snow === "off")) return;
  const cv = document.createElement("canvas");
  cv.className = "xl-snow";
  cv.setAttribute("aria-hidden", "true");
  document.body.prepend(cv);
  const ctx = cv.getContext("2d");
  let flakes = [], W = 0, H = 0, dpr = 1;
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.min(80, Math.round(W * H / 16000));
    while (flakes.length < n) flakes.push(flake(true));
    flakes.length = n;
  }
  function flake(anywhere) {
    const coloured = Math.random() < .22;
    return {
      x: Math.random() * W, y: anywhere ? Math.random() * H : -6,
      s: Math.random() < .3 ? 3 : 2, v: .25 + Math.random() * .55, drift: Math.random() * Math.PI * 2,
      c: coloured ? COLORS[Math.floor(Math.random() * COLORS.length)] : "#ffffff", a: .25 + Math.random() * .45,
    };
  }
  function tick() {
    if (!document.hidden) {
      ctx.clearRect(0, 0, W, H);
      for (const f of flakes) {
        f.y += f.v; f.drift += .012; f.x += Math.sin(f.drift) * .25;
        if (f.y > H + 6) Object.assign(f, flake(false));
        ctx.globalAlpha = f.a * (.75 + .25 * Math.sin(f.drift * 3));
        ctx.fillStyle = f.c;
        ctx.shadowColor = f.c; ctx.shadowBlur = f.s * 3;
        ctx.fillRect(Math.round(f.x), Math.round(f.y), f.s, f.s);
      }
    }
    requestAnimationFrame(tick);
  }
  size();
  addEventListener("resize", size);
  requestAnimationFrame(tick);
})();
