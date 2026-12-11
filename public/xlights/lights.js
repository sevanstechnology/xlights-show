/* Christmas lights for the xLights pages, kept quiet on purpose.
   - The show page's original bulb strands (.strand) get a straight wire.
   - Any element with data-xl-strip becomes the same strand: one row of the original bulbs with a slow,
     soft twinkle (used for the Show Doctor hero).
   Steady lights for people who ask for reduced motion.
   <script src="/xlights/lights.js" defer></script> */
(() => {
  if (window.__sdLights) return;
  window.__sdLights = true;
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
  `;
  document.head.appendChild(css);

  document.querySelectorAll("[data-xl-strip]").forEach((el) => {
    el.classList.add("xl-strip");
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = Array.from({ length: 10 }, (_, i) =>
      `<i style="--c:${COLORS[i % COLORS.length]};--d:${(i * 0.4).toFixed(1)}s"></i>`).join("");
  });
})();
