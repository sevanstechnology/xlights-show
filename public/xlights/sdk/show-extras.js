/* Hepta Show Sync - show page extras. (c) Sevans Technology
   <div data-live-camera data-show="blossom-time" data-camera="https://..."></div>  the show's live camera, only while the
     show is playing (the link comes from the show's settings, or from data-camera on the page); visitors can hide it
   <p data-fm data-show="blossom-time"></p>               "Or tune your car radio to 88.5 FM", only if the show has a station
   Reads /xlights/api/show/<show> every 30 seconds; the show service only shares the camera link while FPP is online
   and playing, so the camera appears when the show starts and disappears when it stops. Plain ES5 for older phones. */
(function () {
  "use strict";
  var css = ".hs-cam{margin:18px 0 0;border-radius:18px;overflow:hidden;border:1px solid rgba(255,255,255,.14);background:#0B0D17;color:#F5F7FA;font-family:inherit}" +
    ".hs-cam-h{display:flex;align-items:center;gap:10px;padding:12px 14px;font-weight:600}" +
    ".hs-cam-h i{width:9px;height:9px;border-radius:50%;background:#ef4444;box-shadow:0 0 0 4px rgba(239,68,68,.25);animation:hsl 1.6s infinite}" +
    "@keyframes hsl{50%{opacity:.35}}" +
    ".hs-cam-h a{margin-left:auto;font-size:.85rem;font-weight:500;color:#c9cfdc}" +
    ".hs-cam iframe{display:block;width:100%;height:min(72vh,520px);border:0;background:#000}" +
    ".hs-cam small{display:block;padding:8px 14px 12px;color:#8a93a8;font-size:.8rem}" +
    ".hs-cam-h button{background:none;border:1px solid rgba(255,255,255,.2);color:#c9cfdc;border-radius:99px;padding:3px 10px;font:inherit;font-size:.8rem;cursor:pointer}" +
    ".hs-cam-open{display:inline-flex;align-items:center;gap:8px;margin:14px auto 0;background:rgba(239,68,68,.1);border:1px solid rgba(239,68,68,.4);color:#F5F7FA;border-radius:99px;padding:7px 14px;font:inherit;font-weight:600;cursor:pointer}" +
    ".hs-cam-open i{width:8px;height:8px;border-radius:50%;background:#ef4444}";
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  var boxes = [].slice.call(document.querySelectorAll("[data-live-camera],[data-fm]"));
  var shows = {};
  boxes.forEach(function (b) { var s = (b.getAttribute("data-show") || "").replace(/[^a-z0-9-]/g, ""); if (s) shows[s] = true; });

  function esc(x) { return String(x).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function paint(slug, info) {
    boxes.forEach(function (b) {
      if ((b.getAttribute("data-show") || "") !== slug) return;
      if (b.hasAttribute("data-fm")) {
        b.hidden = !info.fm;
        if (info.fm) b.innerHTML = "No phone handy? Tune your car radio to <b>" + esc(info.fm) + "</b>.";
        return;
      }
      // the show's own camera setting wins; a page can also name its camera (data-camera), shown only while the show is live
      var pageCam = /^https:\/\//.test(b.getAttribute("data-camera") || "") ? b.getAttribute("data-camera") : "";
      var cam = info.camera || (info.live ? pageCam : "");
      if (!cam) { if (b.innerHTML) b.innerHTML = ""; b.hidden = true; b.removeAttribute("data-src"); b.removeAttribute("data-mode"); return; }
      b.hidden = false;
      var mode = hiddenByViewer() ? "closed" : "open";
      if (b.getAttribute("data-src") === cam && b.getAttribute("data-mode") === mode) return;   // already showing: don't reload the stream
      b.setAttribute("data-src", cam); b.setAttribute("data-mode", mode);
      if (mode === "closed") {
        b.innerHTML = '<div style="text-align:center"><button type="button" class="hs-cam-open"><i></i>Show the live camera</button></div>';
        b.querySelector("button").onclick = function () { setHidden(false); paint(slug, info); };
        return;
      }
      b.innerHTML = '<div class="hs-cam"><div class="hs-cam-h"><i></i>Live from the show<a href="' + esc(cam) + '" target="_blank" rel="noopener">Open full screen</a><button type="button">Hide</button></div>' +
        '<iframe src="' + esc(cam) + '" title="Live camera of the show" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="no-referrer" loading="lazy"></iframe>' +
        "<small>The camera is on while the show is playing.</small></div>";
      b.querySelector(".hs-cam-h button").onclick = function () { setHidden(true); paint(slug, info); };
    });
  }
  // a visitor who hides the camera keeps it hidden for this visit
  function hiddenByViewer() { try { return sessionStorage.getItem("hs-cam-hidden") === "1"; } catch (e) { return false; } }
  function setHidden(v) { try { if (v) sessionStorage.setItem("hs-cam-hidden", "1"); else sessionStorage.removeItem("hs-cam-hidden"); } catch (e) {} }
  function check(slug) {
    var x = new XMLHttpRequest();
    x.open("GET", "/xlights/api/show/" + slug + "?t=" + Date.now());
    x.onload = function () { try { if (x.status === 200) paint(slug, JSON.parse(x.responseText)); } catch (e) {} };
    x.send();
  }
  Object.keys(shows).forEach(function (slug) {
    check(slug);
    setInterval(function () { if (!document.hidden) check(slug); }, 30000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) check(slug); });
  });
})();
