/* Hepta Show Sync show dashboard - (c) Sevans Technology */
(() => {
  "use strict";
  // which show: a sign-in link from my.sevans.io or sevans.io/admin (#t=<token>&show=<id>), ?show=<id>, the last show
  // signed in on this device, or the original show
  const ORIGINAL = "blossom-time";
  const cleanId = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 60);
  const linkIn = new URLSearchParams(location.hash.replace(/^#/, ""));
  const linkToken = /^hst_[a-z0-9]{20,}$/.test(linkIn.get("t") || "") ? linkIn.get("t") : "";
  let lastShow = ""; try { lastShow = localStorage.getItem("hepta-sync-show") || sessionStorage.getItem("hepta-sync-show") || ""; } catch (e) {}
  const SHOW = cleanId(linkIn.get("show")) || cleanId(new URLSearchParams(location.search).get("show")) || cleanId(lastShow) || ORIGINAL;
  const API = `/xlights/api/show/${SHOW}`;
  const KEY_NAME = SHOW === ORIGINAL ? "hepta-sync-owner-key" : "hepta-sync-owner-key:" + SHOW;
  const PLUGIN_URL = "https://raw.githubusercontent.com/sevanstechnology/fpp-plugin-hepta-sync/main/pluginInfo.json";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const n = (x) => Number(x || 0).toLocaleString();
  const fmt = (ms) => { ms = Math.max(0, ms || 0); const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const fmtLong = (sec) => { if (!sec) return ""; const s = Math.round(sec * 100) / 100; return Math.floor(s / 60) + ":" + (s % 60).toFixed(2).padStart(5, "0"); };
  const ago = (t) => { if (!t) return "never"; const s = Math.round((Date.now() - t) / 1000); if (s < 10) return "just now"; if (s < 90) return s + " seconds ago"; if (s < 5400) return Math.round(s / 60) + " minutes ago"; if (s < 129600) return Math.round(s / 3600) + " hours ago"; return new Date(t).toLocaleDateString(); };
  const mins = (ms) => { const m = Math.round((ms || 0) / 60000); return m < 120 ? m + " min" : (m / 60).toFixed(1) + " h"; };
  const store = {
    get(k) { try { return localStorage.getItem(k) || sessionStorage.getItem(k) || ""; } catch (e) { return ""; } },
    set(k, v, keep) { try { (keep ? localStorage : sessionStorage).setItem(k, v); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) {} },
  };

  // ---------------------------------------------------------------- icons
  const P = {
    display: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M7 21h10M12 17v4"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    devices: '<rect x="2" y="4" width="14" height="10" rx="2"/><rect x="17" y="8" width="5" height="12" rx="1"/><path d="M6 18h6"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
    gauge: '<path d="M12 14l4-4"/><path d="M3.3 19a10 10 0 1 1 17.4 0"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
    box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
    help: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z"/>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    pulse: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    bars: '<path d="M12 20V10M18 20V4M6 20v-4"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    signal: '<path d="M2 20h.01M7 20v-4M12 20v-8M17 20V8M22 4v16"/>',
    pin: '<path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 1 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    map: '<path d="M1 6v16l7-4 8 4 7-4V2l-7 4-8-4z"/><path d="M8 2v16M16 6v16"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    layout: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>',
    car: '<path d="M5 17h14l-2-6H7zM7 11l2-5h6l2 5"/><circle cx="8" cy="18" r="1.5"/><circle cx="16" cy="18" r="1.5"/>',
    phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3L21 2M16 7l3 3M19 4l2 2"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
    refresh: '<path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.5 9a9 9 0 0 1 14.8-3.4L23 10M1 14l4.7 4.4A9 9 0 0 0 20.5 15"/>',
    check: '<path d="M22 11.1V12a10 10 0 1 1-5.9-9.1"/><path d="M22 4L12 14l-3-3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>',
    trend: '<path d="M23 6l-9.5 9.5-5-5L1 18"/><path d="M17 6h6v6"/>',
  };
  const I = (name, extra = "") => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${P[name] || ""}</svg>`;
  const paintIcons = (root = document) => root.querySelectorAll("svg[data-i]").forEach((s) => { s.outerHTML = I(s.dataset.i); });

  // ---------------------------------------------------------------- state
  let key = linkToken || store.get(KEY_NAME);
  if (linkToken) { store.set(KEY_NAME, linkToken, false); store.set("hepta-sync-show", SHOW, false); history.replaceState(null, "", location.pathname + location.search); }
  const isOriginal = () => SHOW === ORIGINAL;
  const showPage = () => (S.display && S.display.page) || (isOriginal() ? "/xlights/" : `/xlights/sync/play/?show=${SHOW}`);
  const planName = () => { const p = (S.stats && S.stats.plan) || {}; return p.name || (p.code === "original" || isOriginal() ? "Sevans show plan" : "Hepta Show Sync"); };
  const S = { show: null, stats: null, display: null, tracks: null, files: null, offset: 0 };
  const authed = (path, opt = {}) => fetch(API + path, { cache: "no-store", ...opt, headers: { Authorization: "Bearer " + key, ...(opt.json ? { "Content-Type": "application/json" } : {}), ...(opt.headers || {}) }, body: opt.json ? JSON.stringify(opt.json) : opt.body });
  const toast = (msg) => { const t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2600); };

  async function loadShow() {
    const t0 = Date.now();
    const r = await fetch(API, { cache: "no-store" }).catch(() => null);
    if (!r || !r.ok) return;
    S.show = await r.json();
    S.offset = S.show.t - (t0 + Date.now()) / 2;
  }
  async function loadStats() {
    const r = await authed("/stats").catch(() => null);
    if (r && r.status === 401) return signOut();
    if (r && r.ok) S.stats = await r.json();
  }
  async function loadDisplay() { const r = await authed("/display").catch(() => null); if (r && r.ok) S.display = await r.json(); }
  async function loadTracks() { const r = await authed("/tracks").catch(() => null); if (r && r.ok) S.tracks = await r.json(); }
  async function loadFiles() { const r = await authed("/media").catch(() => null); if (r && r.ok) S.files = (await r.json()).files || []; }

  // ---------------------------------------------------------------- shell
  const ROUTES = { display: viewDisplay, requests: viewRequests, tracks: viewTracks, devices: viewDevices, stats: viewStats, usage: viewUsage, billing: viewBilling, signs: viewSigns, settings: viewSettings };
  let current = "";
  function route() {
    const r = (location.hash || "#display").slice(1).split("?")[0];
    current = ROUTES[r] ? r : "display";
    document.querySelectorAll("[data-nav]").forEach((a) => a.dataset.nav === current ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    $("acctMenu").hidden = true;
    render(true);
  }
  function render(fresh) {
    if (!S.show) return;
    const sideOn = S.show.sourceOnline;
    $("sideDot").className = sideOn ? "on" : "";
    $("sideName").textContent = S.show.name;
    if (S.stats) { $("planMax").textContent = n(S.stats.maxListeners); $("planName").textContent = planName(); }
    $("showPageLink").href = showPage();
    // don't redraw a page while someone is typing in it
    if (!fresh && document.activeElement && $("main").contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    const y = window.scrollY;
    $("main").innerHTML = ROUTES[current]();
    paintIcons($("main"));
    bind[current] && bind[current]();
    if (!fresh) window.scrollTo(0, y);
  }
  const bind = {};

  function openModal(html, wide) {
    $("dialog").className = "dialog" + (wide ? "" : " sm");
    $("dialog").innerHTML = html;
    paintIcons($("dialog"));
    $("modal").classList.add("open");
    $("dialog").querySelectorAll("[data-close]").forEach((b) => b.onclick = closeModal);
    const f = $("dialog").querySelector("input,textarea,select,button");
    if (f) setTimeout(() => f.focus(), 30);
  }
  function closeModal() { $("modal").classList.remove("open"); $("dialog").innerHTML = ""; }
  $("modal").addEventListener("click", (e) => { if (e.target === $("modal")) closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("modal").classList.contains("open")) closeModal(); });

  function pickImage() {
    return new Promise((res) => {
      const f = $("filePick");
      f.value = "";
      f.onchange = () => res(f.files[0] || null);
      f.click();
    });
  }
  async function putImage(path, file) {
    if (file.size > 5 * 1024 * 1024) { toast("That image is over 5 MB. Try a smaller one."); return false; }
    const r = await authed(path, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
    if (!r.ok) { toast("Upload failed: " + ((await r.json().catch(() => ({}))).error || r.status)); return false; }
    return true;
  }

  // ---------------------------------------------------------------- display
  const sw = (id, on, label) => `<label class="switch"><input type="checkbox" id="${id}" ${on ? "checked" : ""} aria-label="${esc(label)}"><span></span></label>`;
  function viewDisplay() {
    const s = S.show, d = S.display || {}, st = S.stats || {};
    const tonight = (st.nights || {})[st.tonight] || {};
    const on = s.sourceOnline;
    const src = st.source || {};
    const pub = d.public !== false;
    const radiusMi = ((d.radiusM || 805) / 1609.34).toFixed(d.radiusM && d.radiusM < 800 ? 2 : 1);
    return `
    <div class="page-head">
      <div><h1>${esc(s.name)} <span class="badge ${pub ? "good" : ""}">${I("globe", 'width="13" height="13"')} ${pub ? "Public" : "Private"}</span></h1>
        <div class="sub">Last updated ${ago(s.timeline && s.timeline.updated)}</div></div>
      <button class="btn light" id="editDisplay">${I("edit")} Edit display</button>
    </div>
    <div class="cols">
      <div class="stack">
        <div class="photo">${s.photo ? `<img src="${API}/${esc(s.photo)}" alt="Your display">` : `<div class="ph-empty"><div>${I("image", 'width="34" height="34"')}<br>Add a photo of your display. Visitors see it on the show page.</div></div>`}
          <button class="btn sm" id="changePhoto">${I("camera")} ${s.photo ? "Change photo" : "Add photo"}</button></div>
        <div class="card">
          <h2>Live analytics</h2><p class="muted" style="margin:3px 0 0;font-size:.88rem">Real-time display performance</p>
          <div class="live2">
            <div>${I("users")}<div><span class="stat-big">${n(s.listeners)}</span><small>Active now</small></div></div>
            <div>${I("pulse")}<div><span class="stat-big">${n(tonight.heard)}</span><small>Listens tonight</small></div></div>
          </div>
          <div class="linkrow"><a href="#stats">${I("bars")} View detailed analytics</a></div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2>Connectors</h2><p><span style="color:${on ? "var(--good)" : "var(--bad)"}">●</span> ${on ? 1 : 0} online · 1 total</p></div><a class="btn sm" href="#devices">Manage ${I("arrow")}</a></div>
          <div class="row" style="justify-content:space-between;font-size:.8rem;margin-bottom:6px"><span class="muted">Connection status</span><b>${on ? 100 : 0}%</b></div>
          <div class="meter" style="margin-bottom:14px"><i style="width:${on ? 100 : 0}%"></i></div>
          <div class="source ${on ? "" : "off"}"><span class="ic">${I("signal")}</span><div class="grow"><b>${esc(src.host || "FPP")}</b><div class="muted" style="font-size:.82rem">Local player${src.fpp ? " · FPP " + esc(src.fpp) : ""}</div></div>
            <span class="badge accent">Active</span><span class="badge ${on ? "good" : "bad"}">${on ? "Online" : "Offline"}</span></div>
        </div>
        <div class="card">
          <h2>Car &amp; Bluetooth</h2><p class="muted" style="margin:3px 0 14px;font-size:.88rem">Delay settings for listeners using CarPlay, Android Auto, car stereos and Bluetooth speakers</p>
          <div class="setting"><span class="ic">${I("car")}</span><div class="grow"><b>Show delay presets</b><small>Car stereo and Bluetooth buttons plus a fine-tune slider on the player</small></div>${sw("presets", d.presets !== false, "Show delay presets")}</div>
          <div class="setting"><span class="ic">${I("phone")}</span><div class="grow"><b>Phone speaker timing</b><small>Automatic: each phone measures its own speaker delay</small></div><span class="badge good">On</span></div>
          <div class="note" style="margin-top:12px">${I("info")}<span>Bluetooth and car delay can't be measured from a web page, so listeners pick it once and their phone remembers it.</span></div>
        </div>
      </div>
      <div class="stack">
        <div class="card signcard">
          ${isOriginal() ? '<img src="/xlights/qr.svg" alt="QR code for sevans.io/lights">' : ""}
          <div><b>Yard signs</b><p>Your QR code and short link, ready to print. Weatherproof printed signs from Sevans Technology on request.</p></div>
          <a class="btn light" href="#signs">Signs ${I("arrow")}</a>
        </div>
        <div class="card">
          <h2 style="margin-bottom:16px">Display details</h2>
          <div class="kv">${I("pin")}<div><b>Location</b><span>${esc(d.address || "No address yet")}</span>
            <span style="font-size:.82rem;margin-top:4px">${isFinite(d.lat) && d.lat !== null ? `<span style="color:#4f7cff">●</span> ${radiusMi} mi (${n(d.radiusM || 805)} m) radius · <a href="https://www.openstreetmap.org/?mlat=${d.lat}&mlon=${d.lng}#map=17/${d.lat}/${d.lng}" target="_blank" rel="noopener">View on map</a>` : "No map location: visitors can't find you with \"Shows near me\""}</span></div></div>
          <div class="kv">${I("clock")}<div><b>Display hours</b><span>${esc(d.hours || (s.showTimes || [])[0] || "Not set")}</span></div></div>
          <div class="kv">${I("info")}<div><b>Description</b><span>${esc(d.description || "No description yet")}</span></div></div>
        </div>
        <div class="card">
          <h2 style="margin-bottom:14px">Display settings</h2>
          <div class="setting"><span class="ic">${I("globe")}</span><div class="grow"><b>Public display</b><small>Let nearby visitors find and connect to your show</small></div>${sw("public", pub, "Public display")}</div>
          <div class="setting"><span class="ic">${I("layout")}</span><div class="grow"><b>Landing page</b><small>${esc(showPage())}: where visitors land from your QR code and display code</small></div><a class="btn sm" href="${esc(showPage())}" target="_blank">Open</a></div>
        </div>
        <div class="card">
          <h2>Display code</h2><p class="muted" style="margin:3px 0 14px;font-size:.88rem">A 4-character code visitors can type at <b>sevans.io/xlights/listen</b> instead of scanning or searching</p>
          ${d.code ? `<div class="row"><span class="codebox">${esc(d.code)}</span><div class="row"><button class="btn sm" id="newCode">${I("refresh")} New code</button><button class="btn sm danger" id="noCode">Remove</button></div></div>`
            : `<div class="note">${I("info")}<span>No code yet. Make one to print on your sign next to the QR code.</span></div><button class="btn p" id="newCode" style="margin-top:12px">${I("plus")} Create display code</button>`}
        </div>
      </div>
    </div>`;
  }
  async function saveDisplay(patch, msg) {
    const r = await authed("/display", { method: "POST", json: patch });
    if (!r.ok) { toast("Couldn't save: " + ((await r.json().catch(() => ({}))).error || r.status)); return false; }
    S.display = (await r.json()).display;
    await loadShow();
    if (msg) toast(msg);
    render();
    return true;
  }
  bind.display = () => {
    $("editDisplay").onclick = editDisplay;
    $("changePhoto").onclick = async () => { const f = await pickImage(); if (f && await putImage("/photo", f)) { await loadShow(); await loadDisplay(); render(); toast("Photo updated"); } };
    $("presets").onchange = (e) => saveDisplay({ presets: e.target.checked }, e.target.checked ? "Delay presets shown to listeners" : "Delay presets hidden");
    $("public").onchange = (e) => saveDisplay({ public: e.target.checked }, e.target.checked ? "Your display is public" : "Your display is private");
    if ($("newCode")) $("newCode").onclick = () => saveDisplay({ code: "new" }, "New display code made");
    if ($("noCode")) $("noCode").onclick = () => saveDisplay({ code: "" }, "Display code removed");
  };
  function editDisplay() {
    const d = S.display || {}, s = S.show;
    const radii = [[402, "0.25 mi"], [805, "0.5 mi"], [1609, "1 mi"], [3219, "2 mi"], [8047, "5 mi"]];
    openModal(`
      <div class="d-head"><div><h2>Edit display</h2><p>Update your display information and settings</p></div><button class="iconbtn" data-close aria-label="Close">${I("x")}</button></div>
      <div class="d-body">
        <div class="d-sec"><h3>${I("info")} Basic information</h3>
          <div class="field"><label class="lbl" for="fName">Display name</label><input type="text" id="fName" maxlength="80" value="${esc(d.name || s.name)}"></div>
          <div class="field"><label class="lbl" for="fDesc">Description</label><textarea id="fDesc" maxlength="400">${esc(d.description || "")}</textarea></div>
          <div class="field"><label class="lbl" for="fHours">${I("clock", 'width="14" height="14" style="vertical-align:-2px"')} Display hours</label><input type="text" id="fHours" maxlength="80" placeholder="4PM - 11PM" value="${esc(d.hours || "")}"></div>
          <div class="field"><label class="lbl" for="fFm">${I("music", 'width="14" height="14" style="vertical-align:-2px"')} FM station</label><input type="text" id="fFm" maxlength="12" inputmode="decimal" placeholder="e.g. 88.5" value="${esc((d.fm || "").replace(/ FM$/, ""))}"><div class="hint">If you also broadcast on an FM transmitter. Shown on your show page and yard signs.</div></div>
          <div class="field"><label class="lbl" for="fCam">${I("display", 'width="14" height="14" style="vertical-align:-2px"')} Live camera link</label><input type="url" id="fCam" maxlength="300" placeholder="https://monitor.ui.com/..." value="${esc(d.camera || "")}"><div class="hint">A public camera page (UniFi Protect share link, YouTube live...). Visitors only see it while the show is playing.</div></div>
        </div>
        <div class="d-sec"><h3>${I("pin")} Location &amp; coverage</h3>
          <div class="field"><label class="lbl" for="fAddr">Display location</label>
            <div class="row"><input type="text" id="fAddr" class="grow" style="width:auto" maxlength="200" placeholder="Street address" value="${esc(d.address || "")}"><button class="btn sm" id="findAddr" type="button">${I("search")} Find</button></div>
            <div class="hint" id="geoHint">${isFinite(d.lat) && d.lat !== null ? `Map point: ${(+d.lat).toFixed(5)}, ${(+d.lng).toFixed(5)}` : "Press Find to put your address on the map, or enter the point below."}</div></div>
          <div class="row field"><div class="grow"><label class="lbl" for="fLat">Latitude</label><input type="text" id="fLat" value="${d.lat ?? ""}"></div><div class="grow"><label class="lbl" for="fLng">Longitude</label><input type="text" id="fLng" value="${d.lng ?? ""}"></div></div>
          <div class="field"><label class="lbl" for="fRad">Coverage radius</label><select id="fRad">${radii.map(([m, l]) => `<option value="${m}" ${Math.abs((d.radiusM || 805) - m) < 50 ? "selected" : ""}>${l}</option>`).join("")}</select>
            <div class="hint">Phones inside this circle see your show under "Shows near me".</div></div>
        </div>
        <div class="d-sec"><h3>${I("upload")} Display photo</h3>
          <div class="row"><button class="btn sm" id="fPhoto" type="button">${I("image")} Choose photo</button><span class="muted" id="fPhotoName" style="font-size:.85rem">${s.photo ? "A photo is set" : "No photo yet"}</span></div>
        </div>
        <div class="d-sec"><h3>${I("gear")} Display settings</h3>
          <div class="setting"><div class="grow"><b>Public display</b><small>When on, nearby visitors can discover and connect to your display</small></div>${sw("fPub", d.public !== false, "Public display")}</div>
          <div class="field" style="margin-top:12px"><label class="lbl" for="fPage">Landing page</label><input type="text" id="fPage" value="${esc(showPage())}"><div class="hint">Where the display code and "Shows near me" send visitors.</div></div>
        </div>
      </div>
      <div class="d-foot"><button class="btn" data-close>Cancel</button><button class="btn light" id="fSave">Save changes</button></div>`, true);
    let photo = null;
    $("fPhoto").onclick = async () => { photo = await pickImage(); if (photo) $("fPhotoName").textContent = photo.name; };
    $("findAddr").onclick = async () => {
      const q = $("fAddr").value.trim();
      if (!q) return;
      $("geoHint").textContent = "Looking up the address…";
      try {
        const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`, { headers: { Accept: "application/json" } });
        const j = await r.json();
        if (!j.length) { $("geoHint").textContent = "Couldn't find that address. Try adding the city, or enter the map point below."; return; }
        $("fLat").value = (+j[0].lat).toFixed(6); $("fLng").value = (+j[0].lon).toFixed(6);
        $("geoHint").textContent = "Found: " + j[0].display_name;
      } catch (e) { $("geoHint").textContent = "Couldn't reach the map service. Enter the map point below."; }
    };
    $("fSave").onclick = async () => {
      $("fSave").disabled = true;
      if (photo && !(await putImage("/photo", photo))) { $("fSave").disabled = false; return; }
      const ok = await saveDisplay({
        name: $("fName").value, description: $("fDesc").value, hours: $("fHours").value, address: $("fAddr").value, fm: $("fFm").value.trim(), camera: $("fCam").value.trim(),
        lat: $("fLat").value === "" ? null : +$("fLat").value, lng: $("fLng").value === "" ? null : +$("fLng").value,
        radiusM: +$("fRad").value, public: $("fPub").checked, page: $("fPage").value.trim() || showPage(),
      }, "Display saved");
      if (ok) closeModal(); else $("fSave").disabled = false;
    };
  }

  // ---------------------------------------------------------------- tracks
  let tFilter = "all", tQuery = "", matching = false;
  function trackList() {
    const T = S.tracks || {}, files = new Map((S.files || []).map((f) => [f.name, f]));
    const map = new Map();
    for (const p of T.playlist || []) map.set(p.file, { file: p.file });
    for (const f of S.files || []) if (!map.has(f.name)) map.set(f.name, { file: f.name });
    return [...map.values()].map((t) => {
      const k = (T.known || {})[t.file] || {}, o = (T.overrides || {})[t.file] || {}, m = (T.matches || {})[t.file];
      const tagTitle = k.title && k.title !== t.file.replace(/\.[^.]+$/, "") ? k.title : "";
      const useM = T.autofill !== false && m && m.status !== "none" && m.status !== "error";
      const title = o.title || tagTitle || (useM && m.title) || "";
      const artist = o.artist || k.artist || (useM && m.artist) || "";
      const src = { title: o.title ? "you" : tagTitle ? "file" : useM && m.title ? "match" : "", artist: o.artist ? "you" : k.artist ? "file" : useM && m.artist ? "match" : "" };
      const suggest = m && m.status === "partial" && ((m.title && m.title !== title) || (m.artist && m.artist !== artist));
      return { file: t.file, title, artist, src, o, m, k, f: files.get(t.file), first: (T.firstSeen || {})[t.file], suggest };
    }).sort((a, b) => (a.title || a.file).localeCompare(b.title || b.file));
  }
  function matchLine(m) {
    if (!m) return matching ? "Looking for a match…" : "Not checked yet";
    if (m.status === "matched") return `Matched recording${m.coverage ? ` · ${m.coverage}% of this track` : ""}`;
    if (m.status === "partial") return `Partly matched · ${m.found} recording${m.found === 1 ? "" : "s"} found`;
    if (m.status === "error") return "Couldn't check right now";
    return "No match found";
  }
  function viewTracks() {
    const all = trackList();
    const groups = { all, missing: all.filter((t) => !t.title || !t.artist), suggest: all.filter((t) => t.suggest), edited: all.filter((t) => t.o.title || t.o.artist || t.o.art), notup: all.filter((t) => !t.f) };
    const list = groups[tFilter].filter((t) => !tQuery || (t.title + " " + t.artist + " " + t.file).toLowerCase().includes(tQuery));
    const T = S.tracks || {};
    const unchecked = all.filter((t) => !t.m).length;
    return `
    <div class="page-head"><div><h1>Track info</h1><div class="sub">The title, artist and album art your listeners see on their phones for each track. Changes here apply to this display only.</div></div></div>
    <div class="card" style="padding:14px 16px;margin-bottom:16px"><div class="row" style="flex-wrap:nowrap;align-items:flex-start">${sw("autofill", T.autofill !== false, "Fill in missing info from matches")}
      <div><b>Fill in missing art, titles and artists from matches</b><div class="muted" style="font-size:.85rem">${T.autofill !== false ? "On. Matches from the MusicBrainz music database fill in missing fields for listeners. Anything your file carries, and anything you set, always wins." : "Off. Listeners see only what your files carry and what you set."}${T.autofill !== false && unchecked ? ` <span id="matchProg">${matching ? "Matching…" : unchecked + " not checked yet."}</span>` : ""}</div></div></div></div>
    <div class="row" style="justify-content:space-between;margin-bottom:12px">
      <div class="tabs" role="group" aria-label="Filter tracks">
        ${[["all", "All"], ["missing", "Missing info"], ["suggest", "Suggestions"], ["edited", "Edited by you"], ["notup", "Not uploaded"]].map(([k, l]) => `<button type="button" data-tf="${k}" aria-pressed="${tFilter === k}">${l} <span>${groups[k].length}</span></button>`).join("")}
      </div>
      <div style="position:relative;width:min(280px,100%)"><input type="search" id="tq" placeholder="Search tracks" value="${esc(tQuery)}" style="padding-left:34px"><span style="position:absolute;left:11px;top:10px;color:var(--faint)">${I("search", 'width="16" height="16"')}</span></div>
    </div>
    <div class="card flush">${list.length ? list.map((t, i) => `
      <div class="track">
        <div class="art">${I("music")}<img src="${API}/art/${encodeURIComponent(t.file)}" alt="" loading="lazy" onerror="this.remove()"></div>
        <div style="min-width:0"><b>${t.title ? esc(t.title) : '<span class="nofill">No title</span>'}</b><div class="who">${t.artist ? esc(t.artist) : '<span class="nofill">No artist</span>'}</div>
          <div class="meta"><span class="mono">${esc(t.file)}</span>${t.k.duration ? " · " + fmtLong(t.k.duration) : ""}${t.f ? "" : ' · <span style="color:var(--gold)">not uploaded</span>'}</div>
          <div class="st">${matchLine(t.m)}${t.suggest ? ` · <a href="#" data-accept="${i}">Use “${esc(t.m.title)}”${t.m.artist ? " by " + esc(t.m.artist) : ""}</a>` : ""}</div></div>
        <button class="btn sm" data-edit="${i}">Edit</button>
      </div>`).join("") : `<div class="empty"><b>${all.length ? "Nothing here" : "No tracks yet"}</b>${all.length ? "Try another filter or search." : "Tracks appear once FPP sends a playlist or uploads songs."}</div>`}</div>`;
  }
  bind.tracks = () => {
    const list = (() => { const all = trackList(); const g = { all, missing: all.filter((t) => !t.title || !t.artist), suggest: all.filter((t) => t.suggest), edited: all.filter((t) => t.o.title || t.o.artist || t.o.art), notup: all.filter((t) => !t.f) }; return g[tFilter].filter((t) => !tQuery || (t.title + " " + t.artist + " " + t.file).toLowerCase().includes(tQuery)); })();
    document.querySelectorAll("[data-tf]").forEach((b) => b.onclick = () => { tFilter = b.dataset.tf; render(); });
    $("tq").oninput = (e) => { tQuery = e.target.value.toLowerCase(); const pos = e.target.selectionStart; render(true); $("tq").focus(); $("tq").setSelectionRange(pos, pos); };
    $("autofill").onchange = async (e) => { await saveDisplay({ autofill: e.target.checked }); await loadTracks(); render(); if (e.target.checked) runMatcher(); };
    document.querySelectorAll("[data-edit]").forEach((b) => b.onclick = () => editTrack(list[+b.dataset.edit]));
    document.querySelectorAll("[data-accept]").forEach((a) => a.onclick = async (e) => {
      e.preventDefault();
      const t = list[+a.dataset.accept];
      await authed("/tracks", { method: "POST", json: { file: t.file, title: t.m.title, artist: t.m.artist } });
      await loadTracks(); render(); toast("Suggestion used");
    });
  };
  // look up unmatched tracks one at a time (the music database asks for no more than one request a second)
  async function runMatcher() {
    if (matching || !S.tracks || S.tracks.autofill === false) return;
    matching = true;
    try {
      for (;;) {
        const todo = trackList().filter((t) => !t.m || (t.m.status === "error" && Date.now() - (t.m.checked || 0) > 3600e3));
        if (!todo.length || !key || S.tracks.autofill === false) break;
        const t = todo[0];
        const r = await authed("/tracks/match", { method: "POST", json: { file: t.file } }).catch(() => null);
        if (!r || !r.ok) break;
        const j = await r.json();
        S.tracks.matches = S.tracks.matches || {};
        S.tracks.matches[t.file] = j.match;
        if (current === "tracks") render();
        await new Promise((res) => setTimeout(res, 1300));
      }
    } finally { matching = false; if (current === "tracks") render(); }
  }
  function editTrack(t) {
    const hidden = t.o.art === "hide", from = (k) => t.src[k] === "you" ? "Edited by you." : t.src[k] === "file" ? "From your file." : t.src[k] === "match" ? "From a matched recording." : "Not set.";
    openModal(`
      <div class="d-head"><div><h2>Track details</h2><p>Changes apply to this display only.</p></div><button class="iconbtn" data-close aria-label="Close">${I("x")}</button></div>
      <div class="d-body">
        <h3 style="margin-bottom:10px">Album art</h3>
        <div class="artedit"><div class="art" id="artPrev">${I("music")}${hidden ? "" : `<img src="${API}/art/${encodeURIComponent(t.file)}?v=${Date.now()}" alt="" onerror="this.remove()">`}</div>
          <div><div class="muted" style="font-size:.88rem;margin-bottom:8px" id="artSrc">${hidden ? "Hidden from listeners." : t.o.art === "custom" ? "Your own image." : "From your file, or a matched cover."}</div>
            <div class="row"><button class="btn sm" id="artReplace">${I("image")} Replace art</button><button class="btn sm" id="artHide">${hidden ? "Show art" : "Hide art"}</button></div>
            <div class="hint">PNG, JPEG or WebP. Only this display's listeners see it.</div></div></div>
        <h3 style="margin:18px 0 10px">Title and artist</h3>
        <div class="field"><label class="lbl" for="tTitle">Title</label><input type="text" id="tTitle" maxlength="120" value="${esc(t.title)}"><div class="hint">${from("title")}</div></div>
        <div class="field"><label class="lbl" for="tArtist">Artist</label><input type="text" id="tArtist" maxlength="120" value="${esc(t.artist)}"><div class="hint">${from("artist")}</div></div>
        <div class="filebox"><b>This file</b><dl>
          <dt>File name</dt><dd class="mono">${esc(t.file)}</dd>
          <dt>Duration</dt><dd>${t.k.duration ? fmtLong(t.k.duration) : "—"}</dd>
          <dt>First seen</dt><dd>${t.first ? new Date(t.first).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" }) : "—"}</dd>
          <dt>Uploaded</dt><dd>${t.f ? (t.f.size / 1e6).toFixed(1) + " MB" : "Not yet"}</dd>
          <dt>Contains</dt><dd>${matchLine(t.m)}${t.m && t.m.title ? `: “${esc(t.m.title)}”${t.m.artist ? " by " + esc(t.m.artist) : ""}` : ""} <a href="#" id="reMatch">Check again</a></dd>
        </dl></div>
      </div>
      <div class="d-foot"><button class="btn sm" id="tReset" style="margin-right:auto;border:0;color:var(--muted)">Reset to the file's values</button><button class="btn" data-close>Cancel</button><button class="btn light" id="tSave">Save</button></div>`, false);
    const done = async (msg) => { await loadTracks(); closeModal(); render(); toast(msg); };
    $("artReplace").onclick = async () => {
      const f = await pickImage();
      if (f && await putImage(`/art/${encodeURIComponent(t.file)}`, f)) {
        await authed("/tracks", { method: "POST", json: { file: t.file, art: "custom" } });
        await done("Album art replaced");
      }
    };
    $("artHide").onclick = async () => { await authed("/tracks", { method: "POST", json: { file: t.file, art: hidden ? "" : "hide" } }); await done(hidden ? "Album art shown" : "Album art hidden"); };
    $("tReset").onclick = async () => { await authed(`/art/${encodeURIComponent(t.file)}`, { method: "DELETE" }); await authed("/tracks", { method: "POST", json: { file: t.file, reset: true } }); await done("Back to the file's values"); };
    $("reMatch").onclick = async (e) => {
      e.preventDefault(); e.target.textContent = "Checking…";
      await authed("/tracks/match", { method: "POST", json: { file: t.file } });
      await done("Checked the music database");
    };
    $("tSave").onclick = async () => {
      const title = $("tTitle").value.trim(), artist = $("tArtist").value.trim();
      // only store what differs from the file/match, so later fixes to the file still show through
      const patch = { file: t.file, title: title !== t.title || t.src.title === "you" ? title : (t.o.title || ""), artist: artist !== t.artist || t.src.artist === "you" ? artist : (t.o.artist || "") };
      await authed("/tracks", { method: "POST", json: patch });
      await done("Track saved");
    };
  }

  // ---------------------------------------------------------------- devices
  let addType = "local";
  function viewDevices() {
    const s = S.show, st = S.stats || {}, src = st.source || {}, on = s.sourceOnline, tl = s.timeline || {};
    const uploaded = new Set((S.files || []).map((f) => f.name));
    const ready = on && (!tl.file || uploaded.has(tl.file));
    const state = tl.status === "playing" ? "playing" : tl.status === "paused" ? "paused" : "idle";
    return `
    <div class="card" style="padding:24px">
    <div class="page-head" style="margin-top:0"><div><h1>Devices <span class="badge mono ${on ? "good" : "bad"}"><span class="dot"></span> ${on ? "ALL ONLINE" : "OFFLINE"}</span></h1>
      <div class="sub"><b style="color:var(--text)">${esc(s.name)}</b> · 1 source · audience follows ${esc(src.host || "FPP")}</div></div>
      <div class="row"><a class="btn sm" href="/xlights/sync/docs/#setup" target="_blank" style="border:0">Setup guide</a><button class="btn sm green" id="addDev">${I("plus")} Add device</button></div></div>
    <div class="strip">
      <div><div class="k">Active source</div><b>${esc(src.host || "FPP")}</b><small>local player · ${on ? "connected" : "offline"}</small></div>
      <div><div class="k">Sources</div><b>1 <small>of 1</small></b><small>1 local player</small></div>
      <div><div class="k">Audience</div><b>${n(s.listeners)} <small>phones</small></b><small>connected to the active source now</small></div>
      <div class="ready ${ready ? "" : "no"}"><div><b>● ${ready ? "READY" : on ? "SONG NOT UPLOADED" : "NOT CONNECTED"}</b><br><small>${ready ? "audience hears " + esc(src.host || "FPP") : on ? "upload this song in the plugin" : "start Hepta Show Sync on FPP"}</small></div></div>
    </div>
    <div class="dev-cols">
      <div class="card"><div class="label-mono">Show source</div>
        <div class="row" style="align-items:flex-start;flex-wrap:nowrap">${I("signal", 'width="18" height="18" style="color:var(--muted);margin-top:3px"')}
          <div class="grow"><div class="row" style="justify-content:space-between"><div><b>${esc(src.host || "FPP")}</b> <span class="mono muted" style="margin-left:6px">LOCAL PLAYER · ${esc(src.host || "FPP")} (FPP)</span></div>
            <div class="row"><span class="badge mono accent">ACTIVE</span><span class="badge ${on ? "good" : "bad"}"><span class="dot"></span> ${on ? "Connected" : "Offline"}</span></div></div>
            <div class="dev-line"><span class="ok">feeds the audience</span> &nbsp; offset ${src.offsetMs > 0 ? "+" : ""}${src.offsetMs || 0} ms &nbsp; ${state} &nbsp; ${src.fpp ? "FPP " + esc(src.fpp) : ""} &nbsp; ${esc(src.platform || "")}<br>
              plugin ${esc(src.plugin || "—")} &nbsp; timing ${esc(src.timing || "—")}${src.resolution === "1s" ? " (whole seconds)" : ""} &nbsp; clock ±${src.clockRttMs ? Math.max(1, Math.round(src.clockRttMs / 2)) : "—"} ms &nbsp; last exchange ${tl.updated ? new Date(tl.updated).toLocaleString([], { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" }) : "never"}</div>
            <div class="row" style="justify-content:flex-end;margin-top:6px"><button class="btn sm" id="configDev" style="border:0">Configure</button><button class="btn sm" id="keyDev" style="border:0">Change key</button></div></div></div>
        <div class="note" style="margin-top:14px;border:0;padding:12px 0 0;border-top:1px solid var(--line);border-radius:0;background:none">Only the active source feeds the audience. Phones follow whatever FPP is playing, including gaps and lights-only sequences.</div>
      </div>
      <div class="stack">
        <div class="card"><div class="label-mono">Add a device</div>
          <button class="choice" data-add="local" aria-pressed="${addType === "local"}"><b>${I("signal", 'width="14" height="14"')} Local player</b><small>FPP · the show runs on your Pi; phones sync to it</small></button>
          <button class="choice" data-add="cloud" aria-pressed="${addType === "cloud"}"><b>Cloud player</b><small>hosted playback for drone shows and fireworks · coming soon</small></button>
          <button class="choice" data-add="other" aria-pressed="${addType === "other"}"><b>xSchedule, Light-O-Rama, screen or timecode</b><small>connectors in development</small></button>
          ${addType === "local" ? `<label class="lbl" style="margin-top:6px">Plugin Manager address</label><div class="copy"><input type="text" readonly value="${PLUGIN_URL}" id="pluginUrl"><button class="btn sm" id="copyPlugin">${I("copy")}</button></div>
            <div class="hint">FPP › Content Setup › Plugin Manager: paste, load, <b>Install</b>. Then enter show code <b class="mono">${SHOW}</b> and your show key from <a href="https://my.sevans.io/#/showsync" target="_blank">my.sevans.io › Light shows</a>.</div>`
          : `<div class="note">${I("info")}<span>Not available yet. <a href="mailto:hello@sevans.io?subject=Hepta%20Sync%20${addType === "cloud" ? "cloud%20player" : "connectors"}">Tell us</a> what you'd use and we'll let you know.</span></div>`}
          <div class="mono" style="color:var(--gold);font-size:.76rem;margin-top:12px">// 1 of 1 source slots used</div>
        </div>
        <div class="card"><div class="label-mono">Types</div>
          <div class="kv">${I("signal")}<div><b>Local player</b><span style="font-size:.85rem">Your own FPP keeps running the show. A small plugin tells Hepta Show Sync what's playing, and phones sync to it.</span></div></div>
          <div class="kv">${I("globe")}<div><b>Cloud player</b><span style="font-size:.85rem">Hepta Show Sync plays the soundtrack itself: no box needed. For drones and fireworks.</span></div></div>
        </div>
      </div>
    </div></div>`;
  }
  bind.devices = () => {
    $("addDev").onclick = () => { addType = "local"; render(); $("pluginUrl") && $("pluginUrl").select(); };
    document.querySelectorAll("[data-add]").forEach((b) => b.onclick = () => { addType = b.dataset.add; render(); });
    if ($("copyPlugin")) $("copyPlugin").onclick = async () => { try { await navigator.clipboard.writeText(PLUGIN_URL); toast("Copied"); } catch (e) { $("pluginUrl").select(); } };
    $("configDev").onclick = () => openModal(`
      <div class="d-head"><div><h2>Configure ${esc((S.stats.source || {}).host || "FPP")}</h2><p>These settings live on the show player itself.</p></div><button class="iconbtn" data-close aria-label="Close">${I("x")}</button></div>
      <div class="d-body"><ol style="padding-left:18px;color:var(--muted);display:grid;gap:8px;margin:4px 0 12px">
        <li>On FPP, open <b style="color:var(--text)">Content Setup › Hepta Show Sync</b>.</li>
        <li><b style="color:var(--text)">Connection</b> tab: timing nudge, MultiSync, song uploads.</li>
        <li><b style="color:var(--text)">Songs</b> tab: upload every song in the music folder.</li></ol>
        <div class="note">${I("info")}<span>FPP only connects out to Hepta Show Sync, so it can't be changed from here. That keeps your show player off the internet.</span></div></div>
      <div class="d-foot"><button class="btn light" data-close>Done</button></div>`);
    $("keyDev").onclick = () => openModal(`
      <div class="d-head"><div><h2>Your show key</h2><p>Show keys live in your Sevans Account, like license keys.</p></div><button class="iconbtn" data-close aria-label="Close">${I("x")}</button></div>
      <div class="d-body"><ol style="padding-left:18px;color:var(--muted);display:grid;gap:8px;margin:4px 0">
        <li>Open <b>my.sevans.io › Light shows</b>. Your show's key is on its card: <b>Show</b> or <b>Copy</b> it, or make a new one if it may have leaked.</li>
        <li>Paste it into FPP › Content Setup › Hepta Show Sync › Connection (server <span class="mono">https://sevans.io/xlights</span>, show code <span class="mono">${esc(SHOW)}</span>) and Save.</li>
        <li>A new key stops the old one at once, so update FPP right after.</li></ol></div>
      <div class="d-foot"><a class="btn primary" href="https://my.sevans.io/#/showsync" target="_blank">Open my.sevans.io</a><button class="btn light" data-close>Done</button></div>`);
  };

  // ---------------------------------------------------------------- viewer stats
  let metric = "heard", range = 30;
  const METRICS = { heard: "Listens", devices: "Phones", peak: "Most at once", listen: "Listening minutes", songs: "Songs played" };
  function nightList(days) {
    const st = S.stats || {}, N = st.nights || {}, out = [];
    const base = new Date((st.tonight || new Date().toISOString().slice(0, 10)) + "T12:00:00");
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(base.getTime() - i * 86400e3).toISOString().slice(0, 10);
      out.push({ d, ...(N[d] || {}) });
    }
    return out;
  }
  const mval = (x) => metric === "listen" ? Math.round((x.listenMs || 0) / 60000) : (x[metric] || 0);
  function barChart(rows, label, value, color = "var(--accent)") {
    const W = 760, H = 240, L = 34, B = 26, T = 10, max = Math.max(4, ...rows.map(value));
    const mag = Math.pow(10, Math.floor(Math.log10(max))), step = max / mag > 5 ? mag * 2 : mag, top = Math.ceil(max / step) * step;
    const y = (v) => T + (H - T - B) * (1 - v / top), bw = (W - L) / rows.length, every = Math.ceil(rows.length / 10);
    let g = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(METRICS[metric] || "")} chart">`;
    for (let v = 0; v <= top; v += step) g += `<line class="g" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke-dasharray="3 4"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
    rows.forEach((r, i) => {
      const v = value(r), x = L + i * bw;
      g += `<rect x="${x + bw * 0.2}" y="${y(v)}" width="${bw * 0.6}" height="${Math.max(0, y(0) - y(v))}" rx="3" fill="${color}"><title>${esc(label(r))}: ${v}</title></rect>`;
      if (i % every === 0) g += `<text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${esc(label(r))}</text>`;
    });
    return g + "</svg>";
  }
  function viewStats() {
    const st = S.stats || {};
    const rows = nightList(range);
    const hours = Array.from({ length: 24 }, (_, h) => ({ h, v: (st.hours || {})[h] || 0 }));
    const order = [...hours.slice(14), ...hours.slice(0, 6)]; // 2 PM through 5 AM
    const plat = st.platforms || {}, platTotal = Object.values(plat).reduce((a, b) => a + b, 0) || 1;
    const avg = st.heard ? st.listenMs / st.heard : 0;
    return `
    <div class="page-head"><div><h1>Viewer statistics</h1><div class="sub">See who's listening to “${esc(S.show.name)}”</div></div><button class="btn sm" id="csv">${I("upload", 'style="transform:rotate(180deg)"')} Export CSV</button></div>
    <div class="kpis">
      <div class="kpi"><span>Listener sessions</span><b>${n(st.heard)}</b><small>Counted at 60 seconds heard</small></div>
      <div class="kpi"><span>Listening time</span><b>${mins(st.listenMs)}</b><small>${avg ? mins(avg) + " per session on average." : "No listens yet."}</small></div>
      <div class="kpi"><span>Songs played</span><b>${n(st.songs)}</b><small>${n(st.uniques)} phones this season · biggest crowd ${n(st.peak)}</small></div>
    </div>
    <div class="card flush chart" style="margin-bottom:18px">
      <div class="card-head" style="padding:18px 20px 0"><div><h2>${METRICS[metric]} per night</h2><p>A listener session counts once 60 seconds of the show has been heard. Nights run 6 AM to 6 AM.</p></div>
        <div class="row"><select id="metric" style="width:auto">${Object.entries(METRICS).map(([k, l]) => `<option value="${k}" ${k === metric ? "selected" : ""}>${l}</option>`).join("")}</select>
        <select id="range" style="width:auto">${[[14, "2 weeks"], [30, "30 days"], [60, "60 days"], [120, "Season"]].map(([v, l]) => `<option value="${v}" ${v === range ? "selected" : ""}>${l}</option>`).join("")}</select></div></div>
      <div style="padding:6px 20px 16px">${barChart(rows, (r) => new Date(r.d + "T12:00:00").toLocaleDateString([], { month: "short", day: "numeric" }), mval)}</div>
    </div>
    <div class="cols">
      <div class="card chart"><h2>Busiest times</h2><p class="muted" style="margin:3px 0 10px;font-size:.88rem">Listens by the hour they started, 2 PM to 6 AM</p>
        ${barChart(order, (r) => (r.h % 12 || 12) + (r.h < 12 ? "a" : "p"), (r) => r.v, "var(--gold)")}</div>
      <div class="card"><h2>Devices</h2><p class="muted" style="margin:3px 0 14px;font-size:.88rem">What listeners use</p>
        ${[["ios", "iPhone & iPad"], ["android", "Android"], ["desktop", "Computer"], ["other", "Other"]].map(([k, l]) => `<div style="margin-bottom:12px"><div class="row" style="justify-content:space-between;font-size:.88rem"><span>${l}</span><b>${Math.round((plat[k] || 0) / platTotal * 100)}%</b></div><div class="meter violet"><i style="width:${(plat[k] || 0) / platTotal * 100}%"></i></div></div>`).join("")}
        <div class="hint">Counted per listen. Nothing about the person is kept.</div></div>
    </div>
    <div class="card flush" style="margin-top:18px"><div style="padding:18px 20px 6px"><h2>Night by night</h2></div>
      <table><thead><tr><th>Night</th><th class="n">Listens</th><th class="n">Phones</th><th class="n">Most at once</th><th class="n">Listening</th><th class="n">Songs</th></tr></thead><tbody>
      ${rows.slice().reverse().filter((r) => r.sessions || r.songs).map((r) => `<tr><td>${new Date(r.d + "T12:00:00").toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}</td><td class="n">${n(r.heard)}</td><td class="n">${n(r.devices)}</td><td class="n">${n(r.peak)}</td><td class="n">${mins(r.listenMs)}</td><td class="n">${n(r.songs)}</td></tr>`).join("") || `<tr><td colspan="6" class="muted">No listeners in this range yet.</td></tr>`}
      </tbody></table></div>`;
  }
  bind.stats = () => {
    $("metric").onchange = (e) => { metric = e.target.value; render(); };
    $("range").onchange = (e) => { range = +e.target.value; render(); };
    $("csv").onclick = () => {
      const N = (S.stats || {}).nights || {};
      const lines = ["night,listens,phones,opened,most_at_once,listening_minutes,songs", ...Object.keys(N).sort().map((d) => { const x = N[d]; return [d, x.heard || 0, x.devices || 0, x.sessions || 0, x.peak || 0, Math.round((x.listenMs || 0) / 60000), x.songs || 0].join(","); })];
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
      a.download = "hepta-sync-viewers.csv"; a.click();
    };
  };

  // ---------------------------------------------------------------- usage
  function viewUsage() {
    const st = S.stats || {}, s = S.show, N = st.nights || {};
    const tn = N[st.tonight] || {}, yd = N[new Date(new Date(st.tonight + "T12:00:00").getTime() - 86400e3).toISOString().slice(0, 10)] || {};
    const days = Math.max(1, Object.keys(N).length);
    const max = st.maxListeners || 2000, listenCap = (st.plan && st.plan.listens) || 0, yearListens = st.listensThisYear || 0;
    const evIcon = { session: "check", online: "signal", offline: "x", upload: "upload", display: "edit", limit: "info", reset: "refresh" };
    return `
    <div class="page-head"><div><h1>Usage &amp; limits</h1><div class="sub">Your season's listens and phones-at-once limit</div></div><button class="btn sm" id="refresh">${I("refresh")} Refresh</button></div>
    <div class="card planbar"><span class="ic">${I("trend")}</span><div class="grow"><b>${esc(planName())}</b> ${isOriginal() ? '<span class="badge">YOUR OWN SHOW</span>' : ""}<div class="muted" style="font-size:.85rem">${listenCap ? n(listenCap) + " listens a year" : "No yearly listen limit"} · ${n(max)} phones at once</div></div><a class="btn sm" href="/xlights/sync/pricing/" target="_blank">${I("trend")} Compare plans</a></div>
    <div class="usage2">
      <div class="card"><div class="u-head"><h3>${I("pulse", 'width="16" height="16" style="vertical-align:-3px"')} Season listens</h3><span class="badge ${listenCap && yearListens >= listenCap ? "" : "good"}">${listenCap ? Math.round(yearListens / listenCap * 100) + "% used" : "No limit"}</span></div>
        <div class="u-num"><b>${n(yearListens)}</b><span>listens this year${listenCap ? " / " + n(listenCap) : ""}</span></div><div class="meter"><i style="width:${listenCap ? Math.min(100, yearListens / listenCap * 100) : yearListens ? 100 : 0}%"></i></div>
        <div class="u-sub"><div><small>Daily average</small><b>${(st.heard / days).toFixed(1)} listens</b></div><div><small>Phones</small><b>${n(st.uniques)}</b></div></div></div>
      <div class="card"><div class="u-head"><h3>${I("users", 'width="16" height="16" style="vertical-align:-3px"')} Phones at once</h3><span class="badge accent">${Math.round(s.listeners / max * 100)}% of max</span></div>
        <div class="u-num"><b>${n(s.listeners)}</b><span>now / ${n(max)} max</span></div><div class="meter blue"><i style="width:${Math.min(100, s.listeners / max * 100)}%"></i></div>
        <div class="setting" style="margin-top:14px"><div class="grow"><b>Limit hit status</b></div><span style="color:${st.limitHits ? "var(--bad)" : "var(--good)"};font-size:.85rem">${st.limitHits ? `${n(st.limitHits)} times · last ${ago(st.lastLimitHit)}` : "Never exceeded"}</span></div></div>
    </div>
    <div class="usage2" style="margin-top:0">
      <div class="card"><div class="u-head"><h3>Active displays</h3>${I("display", 'width="16" height="16" style="color:var(--muted)"')}</div><div class="u-num"><b>1</b><span>/ 1</span></div><div class="meter light"><i style="width:100%"></i></div></div>
      <div class="card"><div class="u-head"><h3>Tonight's listens</h3>${I("trend", 'width="16" height="16" style="color:var(--muted)"')}</div><div class="u-num"><b>${n(tn.heard)}</b></div><div class="muted" style="font-size:.85rem">${tn.heard >= (yd.heard || 0) ? "Up" : "Down"} from ${n(yd.heard)} last night</div></div>
    </div>
    <div class="card flush" style="margin-bottom:18px"><div class="card-head" style="padding:18px 20px 0"><div><h2>Display status</h2><p>Real-time status of your displays</p></div><a class="btn sm" href="#display">Manage displays ${I("arrow")}</a></div>
      <table><thead><tr><th>Display name</th><th>Status</th><th>Current listeners</th><th>Tonight's listens</th><th>Sources</th><th></th></tr></thead><tbody>
      <tr><td><b>${esc(s.name)}</b></td><td><span style="color:${s.sourceOnline ? "var(--good)" : "var(--faint)"}">●</span> ${s.sourceOnline ? "Online" : "Offline"}</td><td>${I("users", 'width="14" height="14" style="vertical-align:-2px;color:var(--muted)"')} ${n(s.listeners)}</td><td>${n(tn.heard)}</td><td style="color:var(--gold)">1 / 1</td><td><a href="${esc(showPage())}" target="_blank" aria-label="Open show page">${I("eye", 'width="16" height="16"')}</a></td></tr>
      </tbody></table></div>
    <div class="card"><h2>Recent activity</h2><p class="muted" style="margin:3px 0 14px;font-size:.88rem">Latest events from your display</p>
      <div class="activity">${(st.events || []).slice(0, 15).map((e) => `<div>${I(evIcon[e.kind] || "info")}<div><b style="font-size:.9rem">${esc(e.text)}</b><small>${esc(S.show.name)} · ${ago(e.t)}</small></div></div>`).join("") || '<div class="muted">Nothing yet.</div>'}</div></div>
    <div class="card row" style="margin-top:18px;padding:12px 16px"><span class="muted grow" style="font-size:.88rem">${I("info", 'width="15" height="15" style="vertical-align:-3px"')} Need help understanding your usage?</span><a class="btn sm" href="/xlights/sync/docs/#plans" target="_blank">${I("book")} View guide</a><a class="btn sm" href="/xlights/sync/pricing/" target="_blank">Compare plans</a></div>`;
  }
  bind.usage = () => { $("refresh").onclick = async () => { await Promise.all([loadShow(), loadStats()]); render(); toast("Updated"); }; };

  // ---------------------------------------------------------------- billing, signs, settings
  // ---------------------------------------------------------------- song requests ("buy me a coffee, pick a song")
  async function loadRequests() { const r = await authed("/requests").catch(() => null); if (r && r.ok) S.requests = await r.json(); }
  function viewRequests() {
    if (!S.requests) { S.requests = { requests: [] }; loadRequests().then(() => render(true)); }
    const d = S.display || {}, R = (S.requests && S.requests.requests) || [];
    const hook = `${location.origin}${API}/coffee`;
    const badge = (st) => ({ waiting: '<span class="badge">Waiting for coffee</span>', approved: '<span class="badge good">Paid · up next</span>', queued: '<span class="badge good">Queued on FPP</span>', played: '<span class="badge">Played</span>', declined: '<span class="badge">Declined</span>' }[st] || st);
    const open = d.requests && d.coffee;
    return `
    <div class="page-head"><div><h1>Song requests</h1><div class="sub">Visitors buy you a coffee and pick a song from tonight's playlist; it plays right after the current song.</div></div></div>
    <div class="card" style="margin-bottom:18px">
      <div class="row" style="justify-content:space-between;gap:14px;flex-wrap:wrap"><div><h2>Requests are ${open ? (S.show && S.show.sourceOnline ? "on" : "on (they open when the show is playing)") : "off"}</h2>
        <p class="muted" style="margin:4px 0 0">When on, every song in the playlist on your show page gets a "Request" button while the show is playing.</p></div>
        <label class="row" style="gap:8px"><input type="checkbox" id="rqOn" ${d.requests ? "checked" : ""}> Take song requests</label></div>
      <div class="field" style="margin-top:14px"><label class="lbl" for="rqCoffee">Your Buy Me a Coffee page</label><input type="url" id="rqCoffee" placeholder="https://buymeacoffee.com/yourname" value="${esc(d.coffee || "")}"></div>
      <div class="field"><label class="lbl" for="rqSecret">Buy Me a Coffee webhook secret (optional, approves requests by itself)</label><input type="password" id="rqSecret" placeholder="${d.bmcSecret ? "saved - type a new one to replace it" : "paste the secret from Buy Me a Coffee"}" autocomplete="off"></div>
      <div class="hint" style="margin-bottom:12px">In Buy Me a Coffee, add a webhook for new supporters with this address: <span class="mono" style="word-break:break-all">${esc(hook)}</span>. Each request gets a code like <span class="mono">SONG-AB12</span>; when a coffee's message contains it, the request is approved and FPP plays the song next. Without the webhook, approve requests here.</div>
      <button class="btn primary" id="rqSave">Save</button>
    </div>
    <div class="card"><h2>Tonight's requests</h2>
      ${R.length ? `<div style="display:grid;gap:10px;margin-top:10px">${R.map((r) => `<div class="row" style="justify-content:space-between;gap:12px;flex-wrap:wrap;border:1px solid var(--line);border-radius:12px;padding:10px 12px"><div><b>${esc(r.title)}</b>${r.artist ? ` <span class="muted">· ${esc(r.artist)}</span>` : ""}<div class="muted" style="font-size:.85rem">${esc(r.name || "A visitor")} · <span class="mono">${esc(r.code)}</span> · ${new Date(r.created).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}${r.paidBy ? " · " + esc(r.paidBy) : ""}</div></div>
        <div class="row" style="gap:8px">${badge(r.status)}${r.status === "waiting" ? `<button class="btn sm primary" data-rq="${r.id}" data-st="approved">Approve</button>` : ""}${r.status === "waiting" || r.status === "approved" ? `<button class="btn sm" data-rq="${r.id}" data-st="declined">Decline</button>` : ""}</div></div>`).join("")}</div>`
        : `<p class="muted">No requests yet tonight.</p>`}
    </div>`;
  }
  bind.requests = () => {
    $("rqSave").onclick = async () => {
      const patch = { requests: $("rqOn").checked, coffee: $("rqCoffee").value.trim() };
      if ($("rqSecret").value.trim()) patch.bmcSecret = $("rqSecret").value.trim();
      if (patch.requests && !patch.coffee) { toast("Add your Buy Me a Coffee page first"); return; }
      await saveDisplay(patch, "Song requests saved");
    };
    document.querySelectorAll("[data-rq]").forEach((b) => b.onclick = async () => {
      b.disabled = true;
      const r = await authed("/requests/" + b.dataset.rq, { method: "POST", json: { status: b.dataset.st } });
      if (!r.ok) toast("Couldn't update the request");
      await loadRequests(); render(true);
    });
  };

  function viewBilling() {
    if (!isOriginal()) {
      const p = (S.stats && S.stats.plan) || {};
      return `
    <div class="page-head"><div><h1>Billing &amp; subscription</h1><div class="sub">Your plan and how you pay</div></div></div>
    <div class="card" style="margin-bottom:18px"><h2>${esc(planName())} <span class="badge ${p.status === "suspended" ? "" : "good"}">${p.status === "suspended" ? "Paused" : "Active"}</span></h2>
      <p class="muted" style="margin:4px 0 14px">Up to ${n(S.stats ? S.stats.maxListeners : 0)} phones at once${p.listens ? " and " + n(p.listens) + " listens a year" : ""}. Plans, payments and receipts are in your Sevans Account.</p>
      <div class="row"><a class="btn primary" href="https://my.sevans.io/#/showsync" target="_blank">Change plan</a><a class="btn light" href="https://my.sevans.io/#/billing" target="_blank">Receipts</a><a class="btn" href="/xlights/sync/pricing/" target="_blank">Compare plans</a></div></div>`;
    }
    return `
    <div class="page-head"><div><h1>Billing &amp; subscription</h1><div class="sub">Your plan and how you pay</div></div></div>
    <div class="card" style="margin-bottom:18px"><div class="row" style="justify-content:space-between"><div><h2>Sevans show plan <span class="badge good">Active</span></h2><p class="muted" style="margin:4px 0 0">Your own show, run by Sevans Technology. Every feature, no charge.</p></div><b style="font-size:1.6rem">$0</b></div></div>
    <div class="card"><h2>For other shows</h2><p class="muted" style="margin:4px 0 14px">Home, Home Plus, Business and Business Pro plans bill yearly through Sevans Account at my.sevans.io.</p>
      <div class="row"><a class="btn light" href="/xlights/sync/pricing/" target="_blank">View plans</a><a class="btn" href="https://my.sevans.io/#/showsync" target="_blank">Sevans Account</a></div></div>`;
  }
  // a card at the top of Yard signs: the sign designer (all shows)
  const signCard = () => `<div class="card" style="margin-bottom:18px;border-color:var(--accent)"><div class="row" style="justify-content:space-between;gap:14px;flex-wrap:wrap"><div><h2>Design &amp; order yard signs</h2><p class="muted" style="margin:4px 0 0">Your QR code, message, colors and FM station on a weatherproof, double-sided sign. Order printed signs or download the print file.</p></div><a class="btn primary" href="/xlights/sync/signs/?show=${encodeURIComponent(SHOW)}" target="_blank">${I("box")} Open the sign designer</a></div></div>`;
  function viewSigns() { const h = viewSignsBody(), i = h.indexOf('<div class="card"'); return i < 0 ? h + signCard() : h.slice(0, i) + signCard() + h.slice(i); }
  function viewSignsBody() {
    if (!isOriginal()) {
      const link = location.origin + showPage();
      return `
    <div class="page-head"><div><h1>Yard signs</h1><div class="sub">Get visitors from the street to your show page.</div></div></div>
    <div class="card"><h2>Your show link</h2><p class="muted" style="margin:4px 0 14px">Put this link (as a QR code) and your display code on a sign by the street. Visitors can also open <b>sevans.io/xlights/listen</b> and tap "Find shows near me".</p>
      <div class="filebox"><dl style="margin:0"><dt>Show link</dt><dd><a href="${esc(link)}" target="_blank" class="mono" style="font-size:.85rem">${esc(link)}</a></dd><dt>Display code</dt><dd class="mono">${S.display && S.display.code ? esc(S.display.code) : 'Make one on the <a href="#display">Display</a> page'}</dd></dl></div>
      <p class="muted" style="margin:14px 0 0">Weatherproof printed signs from Sevans Technology: <a href="mailto:hello@sevans.io?subject=Yard%20signs%20for%20${encodeURIComponent(SHOW)}">ask for a quote</a>.</p></div>`;
    }
    return `
    <div class="page-head"><div><h1>Yard signs</h1><div class="sub">Get visitors from the street to your show page.</div></div>${isOriginal() ? `<a class="btn light" href="/xlights/sign.html" target="_blank">${I("box")} Print a sign</a>` : ""}</div>
    <div class="cols">
      <div class="card"><h2>Print your own</h2><p class="muted" style="margin:4px 0 14px">A letter-size sign with your QR code and <b>sevans.io/lights</b>. Print it, slip it in a sheet protector, and zip-tie it to a stake.</p>
        <div class="signcard" style="grid-template-columns:110px minmax(0,1fr)"><img src="/xlights/qr.svg" alt="QR code for sevans.io/lights" style="width:110px;height:110px"><div><b class="mono" style="font-size:1rem">sevans.io/lights</b><p>${S.display && S.display.code ? `Display code <b class="mono">${esc(S.display.code)}</b> · ` : ""}Opens your show page with the Listen button.</p></div></div>
        <div class="row" style="margin-top:14px"><a class="btn" href="/xlights/sign.html" target="_blank">Open the printable sign</a><a class="btn" href="/xlights/qr.svg" download="blossom-time-qr.svg">Download QR code</a></div></div>
      <div class="card"><h2>Printed weatherproof signs</h2><p class="muted" style="margin:4px 0 14px">24 × 18 in corrugated plastic with a metal stake, double-sided, printed by Sevans Technology with your QR code, message and colors.</p>
        <a class="btn light" href="mailto:hello@sevans.io?subject=Hepta%20Sync%20yard%20signs&body=Show%3A%20${encodeURIComponent(S.show.name)}%0AHow%20many%3A%20%0ASize%20(24x18%20or%2036x24)%3A%20">Request signs</a></div>
    </div>
    <div class="card" style="margin-top:18px"><h2 style="margin-bottom:12px">Orders</h2><div class="empty"><b>No sign orders yet</b>Printed signs you order will show up here so you can follow them from printing to your door.</div></div>`;
  }
  function viewSettings() {
    const theme = document.documentElement.dataset.theme || "system";
    return `
    <div class="page-head"><div><h1>Settings</h1><div class="sub">This dashboard, this device and your show</div></div></div>
    <div class="stack" style="max-width:760px">
      <div class="card"><h2>Appearance</h2><p class="muted" style="margin:4px 0 12px">Choose how the dashboard looks on this device.</p>
        <div class="tabs" role="group" aria-label="Theme">${[["system", "Match my device"], ["dark", "Dark"], ["light", "Light"]].map(([k, l]) => `<button type="button" data-theme="${k}" aria-pressed="${theme === k}">${l}</button>`).join("")}</div></div>
      <div class="card"><h2>Show</h2><div class="filebox" style="margin:12px 0 0"><dl style="margin:0">
        <dt>Show code</dt><dd class="mono">${SHOW}</dd><dt>Plugin</dt><dd><span class="mono" style="font-size:.75rem">${PLUGIN_URL}</span></dd><dt>Show page</dt><dd><a href="${esc(showPage())}" target="_blank">${esc(location.host + showPage())}</a></dd></dl></div></div>
      <div class="card"><h2>Signed in on this device</h2><p class="muted" style="margin:4px 0 12px">You signed in with the show key. Anyone with the key can manage this show, so only share it with people who help run it.</p>
        <div class="row"><button class="btn" id="signOut2">Sign out</button><button class="btn" id="keyHow">Change the key</button></div></div>
      <div class="card" style="border-color:color-mix(in srgb,var(--bad) 40%,var(--line))"><h2 style="color:var(--bad)">Danger zone</h2><p class="muted" style="margin:4px 0 12px">Start your viewer statistics over: listens, phones, peaks and the night-by-night history. Songs, tracks and settings stay.</p>
        <button class="btn danger" id="resetStats">Reset statistics</button></div>
    </div>`;
  }
  bind.settings = () => {
    document.querySelectorAll("[data-theme]").forEach((b) => b.onclick = () => setTheme(b.dataset.theme));
    $("signOut2").onclick = signOut;
    $("keyHow").onclick = () => { location.hash = "devices"; setTimeout(() => $("keyDev") && $("keyDev").click(), 50); };
    $("resetStats").onclick = () => {
      openModal(`<div class="d-head"><div><h2>Reset statistics?</h2><p>This can't be undone.</p></div><button class="iconbtn" data-close aria-label="Close">${I("x")}</button></div>
        <div class="d-body"><p class="muted" style="margin-top:0">Type <b class="mono" style="color:var(--text)">RESET</b> to clear every listen, phone count, peak and night.</p><input type="text" id="resetWord" autocomplete="off"></div>
        <div class="d-foot"><button class="btn" data-close>Cancel</button><button class="btn danger" id="resetGo" disabled>Reset statistics</button></div>`);
      $("resetWord").oninput = (e) => ($("resetGo").disabled = e.target.value !== "RESET");
      $("resetGo").onclick = async () => { await authed("/stats?reset=1", { method: "POST" }); await loadStats(); closeModal(); render(); toast("Statistics reset"); };
    };
  };
  function setTheme(t) {
    if (t === "system") { delete document.documentElement.dataset.theme; try { localStorage.removeItem("hs-theme"); } catch (e) {} }
    else { document.documentElement.dataset.theme = t; try { localStorage.setItem("hs-theme", t); } catch (e) {} }
    paintTheme(); render(true);
  }
  function paintTheme() {
    const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : !matchMedia("(prefers-color-scheme: light)").matches;
    $("themeBtn").innerHTML = I(dark ? "moon" : "sun");
  }

  // ---------------------------------------------------------------- start
  function signOut() { store.del(KEY_NAME); store.del("hepta-sync-show"); location.hash = ""; location.href = location.pathname; }
  $("signOut").onclick = signOut;
  $("avatar").onclick = () => ($("acctMenu").hidden = !$("acctMenu").hidden);
  document.addEventListener("click", (e) => { if (!$("acctMenu").hidden && !e.target.closest("#acctMenu,#avatar")) $("acctMenu").hidden = true; });
  $("themeBtn").onclick = () => setTheme((document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark")) === "dark" ? "light" : "dark");
  $("collapse").innerHTML = I("sidebar");
  $("collapse").onclick = () => { $("app").classList.toggle("collapsed"); try { localStorage.setItem("hs-collapsed", $("app").classList.contains("collapsed") ? "1" : ""); } catch (e) {} };
  try { if (localStorage.getItem("hs-collapsed")) $("app").classList.add("collapsed"); } catch (e) {}
  paintIcons(); paintTheme();

  $("login").onsubmit = async (e) => {
    e.preventDefault();
    key = $("key").value.trim();
    const want = cleanId($("showId").value) || ORIGINAL;
    if (want !== SHOW) {
      // another show: check the key against it, then reload the dashboard for that show
      const r2 = await fetch(`/xlights/api/show/${want}/stats`, { cache: "no-store", headers: { Authorization: "Bearer " + key } }).catch(() => null);
      if (!r2 || !r2.ok) { $("loginErr").textContent = r2 && r2.status === 401 ? "That key didn't work for that show." : r2 && r2.status === 404 ? "No show with that ID." : "Couldn't reach Hepta Show Sync."; return; }
      try { (($("remember").checked) ? localStorage : sessionStorage).setItem(want === ORIGINAL ? "hepta-sync-owner-key" : "hepta-sync-owner-key:" + want, key); } catch (e2) {}
      store.set("hepta-sync-show", want, $("remember").checked);
      location.href = location.pathname + "?show=" + want;
      return;
    }
    const r = await authed("/stats").catch(() => null);
    if (!r || !r.ok) { $("loginErr").textContent = r && r.status === 401 ? "That key didn't work." : r && r.status === 404 ? "No show with that ID." : "Couldn't reach Hepta Show Sync."; return; }
    store.set(KEY_NAME, key, $("remember").checked);
    store.set("hepta-sync-show", SHOW, $("remember").checked);
    start();
  };
  async function start() {
    $("login").hidden = true; $("app").hidden = false;
    await Promise.all([loadShow(), loadStats(), loadDisplay(), loadTracks(), loadFiles()]);
    window.addEventListener("hashchange", route);
    route();
    runMatcher();
    setInterval(async () => { await loadShow(); if (current === "requests") await loadRequests(); render(); }, 5000);
    setInterval(async () => { await loadStats(); render(); }, 20000);
    setInterval(async () => { await loadFiles(); }, 120000);
  }
  $("showId").value = SHOW;
  if (key) authed("/stats").then((r) => { if (r.ok) start(); else { store.del(KEY_NAME); $("login").hidden = false; if (linkToken) $("loginErr").textContent = "That sign-in link has expired. Open the dashboard again from your Sevans Account."; } }).catch(() => { $("login").hidden = false; });
  else $("login").hidden = false;
})();
