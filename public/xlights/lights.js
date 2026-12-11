/* Christmas lights for the xLights pages, kept quiet on purpose.
   - The show page's original bulb strands (.strand) get a straight wire.
   - Any element with data-xl-strip becomes the same strand: one row of the original bulbs with a slow,
     soft twinkle (the show, story and Show Doctor heroes).
   - Gentle pixel snow falling behind the page.
   Steady lights and no snow for people who ask for reduced motion.
   <script src="/xlights/lights.js" defer></script>   (data-snow="off" on the tag skips the snow) */
(() => {
  if (window.__sdLights) return;
  window.__sdLights = true;
  const me = document.currentScript;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // The show page's own palette, in the same order as its hero strand
  const COLORS = ["#ff4d5e", "#3ccf7e", "#E9B949", "#5ab0ff", "#b9a8ff"];

  const css = document.createElement("style");
  css.textContent = `
  .strand::before { border-radius: 0 !important; height: 0 !important; top: 11px !important; }
  .xl-strip { position: relative; display: flex; justify-content: center; gap: clamp(18px, 4vw, 38px);
    width: fit-content; max-width: calc(100% - 60px); margin: 0 auto; padding-top: 8px; height: 40px; }
  .xl-strip::before { content: ''; position: absolute; left: -28px; right: -28px; top: 11px; border-top: 2px solid #2b3150; }
  .xl-strip i { position: relative; top: 10px; width: 12px; height: 17px; flex: none;
    border-radius: 50% 50% 50% 50% / 60% 60% 40% 40%; background: var(--c); box-shadow: 0 0 14px 3px var(--c);
    animation: xl-twinkle 3.2s ease-in-out infinite; animation-delay: var(--d); }
  .xl-strip i::before { content: ''; position: absolute; top: -6px; left: 2px; width: 8px; height: 6px; background: #3a4160; border-radius: 2px; }
  @keyframes xl-twinkle { 0%, 100% { opacity: 1; } 50% { opacity: .4; box-shadow: 0 0 4px 0 var(--c); } }
  .xl-hero-strip { margin-bottom: 30px; position: relative; z-index: 1; }
  @media (max-width: 520px) { .xl-strip i:nth-child(n+8) { display: none; } }
  @media (prefers-reduced-motion: reduce) { .xl-strip i { animation: none; } }
  canvas.xl-snow { position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 3; opacity: .75; }
  `;
  document.head.appendChild(css);

  document.querySelectorAll("[data-xl-strip]").forEach((el) => {
    el.classList.add("xl-strip");
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = Array.from({ length: 10 }, (_, i) =>
      `<i style="--c:${COLORS[i % COLORS.length]};--d:${(i * 0.4).toFixed(1)}s"></i>`).join("");
  });

  // ------------------------------------------------------------ pixel snow
  if (still || (me && me.dataset.snow === "off")) return;
  const cv = document.createElement("canvas");
  cv.className = "xl-snow";
  cv.setAttribute("aria-hidden", "true");
  document.body.prepend(cv);
  const ctx = cv.getContext("2d");
  let flakes = [], W = 0, H = 0;
  function flake(anywhere) {
    return {
      x: Math.random() * W, y: anywhere ? Math.random() * H : -6,
      s: Math.random() < .3 ? 3 : 2, v: .25 + Math.random() * .5, drift: Math.random() * Math.PI * 2,
      c: Math.random() < .2 ? COLORS[Math.floor(Math.random() * COLORS.length)] : "#ffffff", a: .25 + Math.random() * .4,
    };
  }
  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.min(60, Math.round(W * H / 20000));
    while (flakes.length < n) flakes.push(flake(true));
    flakes.length = n;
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
