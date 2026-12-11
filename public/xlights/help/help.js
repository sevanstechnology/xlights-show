// Show Doctor page (sevans.io/xlights/help/). Talks to src/doctor.js at /xlights/doctor/api/.
// Show files are read in the browser and cut down to a short text summary (names, sizes, channels, controllers)
// before anything is sent: no file paths, no passwords.
(() => {
  "use strict";
  const API = "/xlights/doctor/api/";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ------------------------------------------------------------ small markdown (escaped first, so it is safe)
  function md(text) {
    const lines = esc(text).split(/\r?\n/);
    let html = "", list = null, code = false, buf = [];
    const inline = (s) => s.replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/(^|\W)\*([^*\n]+)\*(?=\W|$)/g, "$1<i>$2</i>");
    const close = () => { if (list) { html += `</${list}>`; list = null; } };
    for (const raw of lines) {
      if (/^```/.test(raw)) { if (code) { html += `<pre>${buf.join("\n")}</pre>`; buf = []; } else close(); code = !code; continue; }
      if (code) { buf.push(raw); continue; }
      const ol = raw.match(/^\s*\d+[.)]\s+(.*)$/), ul = raw.match(/^\s*[-*•]\s+(.*)$/), h = raw.match(/^#{1,4}\s+(.*)$/);
      if (ol || ul) {
        const t = ol ? "ol" : "ul";
        if (list !== t) { close(); html += `<${t}>`; list = t; }
        html += `<li>${inline((ol || ul)[1])}</li>`;
      } else if (h) { close(); html += `<h4>${inline(h[1])}</h4>`; }
      else if (raw.trim()) { close(); html += `<p>${inline(raw)}</p>`; }
      else close();
    }
    if (code) html += `<pre>${buf.join("\n")}</pre>`;
    close();
    return html;
  }

  // ------------------------------------------------------------ status badge + "Am I human?" check
  let tsWidget = null, tsReady = null, workshopOpen = true;
  fetch(API + "status").then((r) => r.json()).then((s) => {
    workshopOpen = !!s.open;
    const b = $("#badge");
    $("#badgeText").textContent = `${s.inLine || 0} in line · workshop ${s.open ? "open" : "closed"}`;
    b.classList.toggle("closed", !s.open);
    b.hidden = false;
    if (s.turnstile) loadTurnstile(s.turnstile);
  }).catch(() => {});

  function loadTurnstile(sitekey) {
    tsReady = new Promise((resolve) => {
      window.sdTurnstileLoaded = () => {
        tsWidget = window.turnstile.render("#ts", { sitekey, size: "flexible", appearance: "interaction-only", theme: "dark" });
        resolve();
      };
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=sdTurnstileLoaded";
      s.async = true;
      document.head.appendChild(s);
    });
  }
  async function humanToken() {
    if (!tsReady) return "";
    await tsReady;
    for (let i = 0; i < 60; i++) {
      const t = window.turnstile.getResponse(tsWidget);
      if (t) return t;
      await new Promise((r) => setTimeout(r, 250));
    }
    return "";
  }
  function humanUsed() { if (tsWidget !== null && window.turnstile) window.turnstile.reset(tsWidget); }

  async function post(path, data) {
    const turnstile = await humanToken();
    try {
      return await fetch(API + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...data, turnstile }) });
    } finally { humanUsed(); }
  }
  async function postJson(path, data) {
    const r = await post(path, data);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Something went wrong. Please try again.");
    return j;
  }

  // ------------------------------------------------------------ hero bulbs + tabs
  const bc = ["#ff5d73", "#E9B949", "#3ddc97", "#4cc9f0", "#9d86ff", "#ff9f43", "#ff5d73", "#3ddc97", "#E9B949"];
  $("#bulbs").innerHTML = bc.map((c, i) => `<span style="background:${c};box-shadow:0 0 14px ${c};animation-delay:${i * 0.27}s"></span>`).join("");
  $$(".sd-tab").forEach((t) => t.addEventListener("click", () => {
    $$(".sd-tab").forEach((x) => { x.classList.toggle("on", x === t); x.setAttribute("aria-selected", x === t); });
    $$(".sd-pane").forEach((p) => p.classList.toggle("on", p.id === "p-" + t.dataset.p));
  }));

  // ------------------------------------------------------------ Pixel Mapper
  const COLORS = ["#E9B949", "#ff9f43", "#3ddc97", "#4cc9f0", "#9d86ff", "#ff5d73", "#f3a6c8", "#7bdff2"];
  const SAMPLE = () => [
    { port: 1, prop: "Roofline Left", pixels: 150, start: 1 },
    { port: 2, prop: "Roofline Right", pixels: 150, start: 451 },
    { port: 3, prop: "Arch 1", pixels: 100, start: 901 },
    { port: 4, prop: "Arch 2", pixels: 100, start: 1101 },
    { port: 5, prop: "Mega Tree", pixels: 300, start: 1401 },
    { port: 6, prop: "Window Matrix", pixels: 200, start: 2601 },
  ];
  let ports = SAMPLE(), lastMap = null;
  const cpp = () => +$("#cpp").value;

  // same maths as analysePorts() in src/doctor.js, so the chart updates as you type
  function localIssues() {
    const rows = ports.map((p, i) => ({ ...p, i, end: p.start + p.pixels * cpp() - 1 })).sort((a, b) => a.start - b.start);
    const bad = new Map(), overlaps = [];
    for (let k = 1; k < rows.length; k++) {
      const a = rows[k - 1], b = rows[k];
      if (b.start <= a.end) { bad.set(a.i, "fix"); bad.set(b.i, "fix"); overlaps.push([b.start, Math.min(a.end, b.end)]); }
      else if (b.start > a.end + 1 && !bad.has(b.i)) bad.set(b.i, "check");
    }
    return { bad, overlaps, total: rows.length ? Math.max(...rows.map((r) => r.end)) : 0 };
  }

  function renderMap() {
    const { bad, overlaps, total } = localIssues();
    const T = Math.max(total, 1);
    $("#axMid").textContent = "ch " + Math.round(T / 2);
    $("#axEnd").textContent = "ch " + T;
    $("#chan").innerHTML = ports.map((p, i) => `<div class="sd-seg" style="left:${(p.start - 1) / T * 100}%;width:${p.pixels * cpp() / T * 100}%;background:${COLORS[i % COLORS.length]}">${esc(p.prop)}</div>`).join("")
      + overlaps.map(([s, e]) => `<div class="sd-overlap" style="left:${(s - 1) / T * 100}%;width:${(e - s + 1) / T * 100}%"></div>`).join("");
    const sugg = lastMap ? new Map(lastMap.ports.map((p) => [p.port + "|" + p.prop, p])) : new Map();
    $("#ports").innerHTML = ports.map((p, i) => {
      const s = bad.get(i), end = p.start + p.pixels * cpp() - 1, g = sugg.get(p.port + "|" + p.prop);
      const tag = s === "fix" ? '<span class="sd-tag fix">Overlap</span>' : s === "check" ? '<span class="sd-tag check">Gap</span>' : '<span class="sd-tag ok">OK</span>';
      return `<tr class="${s === "fix" ? "bad" : p.fixed ? "fixed" : ""}" data-i="${i}">
        <td class="c-port"><input type="number" min="1" data-k="port" value="${p.port}" aria-label="Port"></td>
        <td class="c-prop"><span class="sd-sw" style="background:${COLORS[i % COLORS.length]}"></span><input class="prop" data-k="prop" maxlength="60" value="${esc(p.prop)}" aria-label="Prop name"></td>
        <td class="c-px"><input type="number" min="1" data-k="pixels" value="${p.pixels}" aria-label="Pixels"></td>
        <td class="c-start"><input type="number" min="1" data-k="start" value="${p.start}" aria-label="Start channel">${g && g.moved ? `<span class="sugg">→ ${g.suggestedStart}</span>` : ""}</td>
        <td class="c-end"><span class="lbl">ends </span>${end}</td><td class="c-tag">${tag}</td><td class="c-del"><button class="x" type="button" data-del="${i}" aria-label="Remove port">×</button></td></tr>`;
    }).join("");
    const n = [...bad.values()].filter((v) => v === "fix").length;
    const st = $("#mapStatus");
    st.className = "sd-tag " + (n ? "fix" : bad.size ? "check" : "ok");
    st.textContent = n ? "Overlaps found" : bad.size ? "Gaps to check" : "All clear";
  }
  $("#ports").addEventListener("change", (e) => {
    const tr = e.target.closest("tr"), k = e.target.dataset.k;
    if (!tr || !k) return;
    const p = ports[+tr.dataset.i];
    p[k] = k === "prop" ? e.target.value.trim() || "Prop" : Math.max(1, Math.round(+e.target.value) || 1);
    p.fixed = false; lastMap = null; $("#applyBtn").hidden = true;
    renderMap();
  });
  $("#ports").addEventListener("click", (e) => {
    const d = e.target.dataset.del;
    if (d === undefined) return;
    ports.splice(+d, 1); lastMap = null; renderMap();
  });
  $("#addPort").addEventListener("click", () => {
    const last = ports[ports.length - 1];
    ports.push({ port: last ? last.port + 1 : 1, prop: "New prop", pixels: 50, start: last ? last.start + last.pixels * cpp() : 1 });
    renderMap();
  });
  $("#cpp").addEventListener("change", () => { lastMap = null; renderMap(); });
  $("#resetBtn").addEventListener("click", () => {
    ports = SAMPLE(); lastMap = null; $("#applyBtn").hidden = true;
    $("#mapAi").innerHTML = '<div class="who">Show Doctor</div><span class="sd-muted">Press the button and I\'ll check every port for overlaps and gaps.</span>';
    renderMap();
  });
  $("#fixBtn").addEventListener("click", async () => {
    const box = $("#mapAi"), btn = $("#fixBtn");
    btn.disabled = true;
    box.innerHTML = '<div class="who">Show Doctor</div><span class="sd-muted sd-cursor">Checking every port</span>';
    try {
      lastMap = await postJson("map", { ports: ports.map(({ port, prop, pixels, start }) => ({ port, prop, pixels, start })), channelsPerPixel: cpp() });
      const moved = lastMap.ports.filter((p) => p.moved).length;
      let html = '<div class="who">Show Doctor</div>';
      if (!lastMap.issues.length) html += "<p>No overlaps or gaps. Every port starts right after the one before it.</p>";
      else if (lastMap.explanation) html += `<div class="sd-md">${md(lastMap.explanation)}</div>`;
      else html += `<div class="sd-md"><ol>${lastMap.issues.map((i) => `<li>${esc(i.detail)}</li>`).join("")}</ol></div>`;
      box.innerHTML = html;
      $("#applyBtn").hidden = !moved;
      renderMap();
    } catch (e) {
      box.innerHTML = `<div class="who">Show Doctor</div><p>${esc(e.message)}</p>`;
    } finally { btn.disabled = false; }
  });
  $("#applyBtn").addEventListener("click", () => {
    if (!lastMap) return;
    const sugg = new Map(lastMap.ports.map((p) => [p.port + "|" + p.prop, p]));
    ports.forEach((p) => { const g = sugg.get(p.port + "|" + p.prop); if (g && g.moved) { p.start = g.suggestedStart; p.fixed = true; } });
    lastMap = null; $("#applyBtn").hidden = true;
    renderMap();
  });
  renderMap();

  // ------------------------------------------------------------ show files -> short summary
  let layoutSummary = "", networksSummary = "";
  const base = (v) => String(v || "").split(/[\\/]/).pop();          // a path becomes its bare file name
  const A = (el, n) => el.getAttribute(n) || "";

  function summariseLayout(xmlText) {
    const doc = new DOMParser().parseFromString(xmlText, "application/xml");
    if (doc.querySelector("parsererror")) throw new Error("That file isn't a readable xLights layout.");
    const models = $$("models > model", doc);
    if (!models.length && !doc.querySelector("modelGroups")) throw new Error("No props found. Is this xlights_rgbeffects.xml?");
    const lines = ["PROPS: name | type | size | start channel | controller | port | protocol | layout position x,y"];
    for (const m of models.slice(0, 1500)) {
      const cc = m.querySelector("ControllerConnection");
      lines.push([A(m, "name"), A(m, "DisplayAs"), modelSize(m), A(m, "StartChannel"),
        A(m, "Controller"), cc ? A(cc, "Port") : "", cc ? A(cc, "Protocol") : "",
        [Math.round(+A(m, "WorldPosX") || 0), Math.round(+A(m, "WorldPosY") || 0)].join(",")].join(" | "));
    }
    if (models.length > 1500) lines.push(`(and ${models.length - 1500} more props)`);
    const groups = $$("modelGroups > modelGroup", doc);
    if (groups.length) {
      lines.push("", "GROUPS: name: members");
      for (const g of groups.slice(0, 300)) lines.push(`${A(g, "name")}: ${A(g, "models").split(",").slice(0, 40).join(", ")}`);
    }
    // older layouts keep controllers in this file too
    const ctrls = $$("Controller", doc);
    if (ctrls.length) lines.push("", controllerLines(ctrls));
    return { text: lines.join("\n"), count: models.length };
  }
  // xLights 2026 names the size fields NumStrings / NodesPerString / StrandsPerString; older layouts use parm1 / parm2 / parm3
  function modelSize(m) {
    const type = A(m, "DisplayAs"), out = [];
    if (type === "Custom") out.push(`${A(m, "CustomWidth") || A(m, "parm1")}x${A(m, "CustomHeight") || A(m, "parm2")} grid`);
    else if (/^Dmx/i.test(type)) out.push(`${A(m, "DmxChannelCount") || A(m, "parm1")} DMX channels`);
    else {
      const strings = A(m, "NumStrings") || A(m, "parm1"), nodes = A(m, "NodesPerString") || A(m, "parm2"), strands = A(m, "StrandsPerString") || A(m, "parm3");
      if (strings) out.push(`${strings} strings`);
      if (nodes) out.push(`${nodes} nodes/string`);
      if (strands && strands !== "1") out.push(`${strands} strands/string`);
    }
    if (A(m, "PixelCount")) out.push(`${A(m, "PixelCount")} pixels`);
    const st = A(m, "StringType");
    if (st && st !== "RGB Nodes") out.push(st);
    return out.join(", ");
  }
  function controllerLines(ctrls) {
    const out = ["CONTROLLERS: name | type | ip | protocol | vendor model variant | auto layout | outputs (universe/start:channels)"];
    for (const c of ctrls.slice(0, 200)) {
      const nets = $$("network", c).slice(0, 64).map((n) => `${A(n, "BaudRate") || A(n, "Universe") || "?"}:${A(n, "MaxChannels")}`).join(" ");
      out.push([A(c, "Name"), A(c, "Type"), A(c, "IP"), A(c, "Protocol"), [A(c, "Vendor"), A(c, "Model"), A(c, "Variant")].filter(Boolean).join(" "),
        A(c, "AutoLayout"), nets].join(" | "));
    }
    return out.join("\n");
  }
  function summariseNetworks(xmlText) {
    const doc = new DOMParser().parseFromString(xmlText, "application/xml");
    if (doc.querySelector("parsererror")) throw new Error("That file isn't a readable xlights_networks.xml.");
    const ctrls = $$("Controller", doc);
    if (!ctrls.length) throw new Error("No controllers found in that file.");
    return { text: controllerLines(ctrls), count: ctrls.length };
  }
  async function readShowFile(file) {
    if (file.size > 40 * 1024 * 1024) throw new Error(`${base(file.name)} is too big to read.`);
    const text = await file.text();
    if (/<networks|<Controller\b/.test(text) && !/<models\b/.test(text)) return { kind: "networks", ...summariseNetworks(text) };
    return { kind: "layout", ...summariseLayout(text) };
  }

  // ------------------------------------------------------------ Config Check
  function wireDrop(label, input, onFiles) {
    input.addEventListener("change", () => onFiles([...input.files]));
    label.addEventListener("dragover", (e) => { e.preventDefault(); label.classList.add("over"); });
    label.addEventListener("dragleave", () => label.classList.remove("over"));
    label.addEventListener("drop", (e) => { e.preventDefault(); label.classList.remove("over"); onFiles([...e.dataTransfer.files]); });
  }
  wireDrop($("#drop"), $("#files"), async (files) => {
    const list = $("#fileList");
    for (const f of files) {
      try {
        const r = await readShowFile(f);
        if (r.kind === "layout") layoutSummary = r.text; else networksSummary = r.text;
        list.insertAdjacentHTML("beforeend", `<li>✓ <b>${esc(base(f.name))}</b> <span class="sd-muted">· ${r.count} ${r.kind === "layout" ? "props" : "controllers"} read</span></li>`);
      } catch (e) {
        list.insertAdjacentHTML("beforeend", `<li>✗ ${esc(base(f.name))}: ${esc(e.message)}</li>`);
      }
    }
    $("#checkBtn").disabled = !(layoutSummary || networksSummary);
    if (layoutSummary) $("#chatLayoutNote").innerHTML = "✓ I'll use the layout you added in <b>Config Check</b> to answer.";
  });
  $("#checkBtn").addEventListener("click", async () => {
    const btn = $("#checkBtn"), f = $("#findings");
    btn.disabled = true;
    $("#scoreT").textContent = "Checking…"; $("#scoreS").textContent = "This takes about half a minute.";
    f.innerHTML = "";
    try {
      const files = {};
      if (layoutSummary) files["xlights_rgbeffects.xml (summary)"] = layoutSummary;
      if (networksSummary) files["xlights_networks.xml (summary)"] = networksSummary;
      const r = await postJson("check", { files });
      const score = Math.max(0, Math.min(100, r.score | 0));
      $("#ring").style.setProperty("--p", score);
      $("#scoreN").textContent = score;
      $("#scoreT").textContent = "Show health: " + (score >= 85 ? "good" : score >= 60 ? "fair" : "needs work");
      $("#scoreS").textContent = r.summary || "";
      f.innerHTML = (r.findings || []).map((x) => `<div class="sd-finding"><span class="sd-tag ${esc(x.severity)}">${{ fix: "Fix", check: "Check", ok: "OK" }[x.severity] || "Note"}</span>
        <div><h4>${esc(x.title)}</h4><p>${esc(x.detail)}</p>${x.fix && x.severity !== "ok" ? `<p class="fixline">${esc(x.fix)}</p>` : ""}</div></div>`).join("");
    } catch (e) {
      $("#scoreT").textContent = "Show health"; $("#scoreS").textContent = e.message;
    } finally { btn.disabled = false; }
  });

  // ------------------------------------------------------------ Troubleshooter
  let topic = "xlights";
  const history = [];
  const STARTERS = {
    xlights: [["Layout", "My matrix shows pictures upside down and mirrored"], ["Sequencing", "Effects on my house outline bleed into the arches"], ["Imports", "I bought a sequence but my props stay dark after import"]],
    fpp: [["Playback", "FPP plays the audio but the lights don't move"], ["Remotes", "My remote Pi falls a second behind the player"], ["Schedule", "The show doesn't start on time"]],
    ha: [["Automation", "Turn the porch lights off while the show runs"], ["Status", "Show what's playing on my Home Assistant dashboard"], ["Power", "Turn on the smart plugs 10 minutes before the show"]],
    wled: [["WLED", "My WLED controller ignores xLights over E1.31"], ["Color", "Reds show as green on one string"], ["Network", "My controllers keep changing IP addresses"]],
  };
  function renderStarters() {
    $("#starters").innerHTML = STARTERS[topic].map(([k, q]) => `<button class="sd-starter" type="button" data-q="${esc(q)}"><span>${esc(k)}</span>${esc(q)}</button>`).join("");
  }
  $("#starters").addEventListener("click", (e) => { const b = e.target.closest("[data-q]"); if (b) ask(b.dataset.q); });
  $$("#sys button").forEach((b) => b.addEventListener("click", () => {
    topic = b.dataset.s;
    $$("#sys button").forEach((x) => x.classList.toggle("on", x === b));
    renderStarters();
  }));
  renderStarters();

  let busy = false;
  async function ask(q) {
    q = q.trim();
    if (!q || busy) return;
    busy = true; $("#send").disabled = true;
    const chat = $("#chat");
    chat.insertAdjacentHTML("beforeend", '<div class="sd-bubble me"></div>');
    chat.lastElementChild.textContent = q;
    chat.insertAdjacentHTML("beforeend", '<div class="sd-bubble ai sd-md"><span class="sd-cursor"></span></div>');
    const out = chat.lastElementChild;
    chat.scrollTop = chat.scrollHeight;
    $("#msg").value = "";
    history.push({ role: "user", content: q });
    let text = "";
    try {
      const r = await post("ask", { topic, messages: history.slice(-16), layout: history.length === 1 ? layoutSummary : "" });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Something went wrong. Please try again.");
      const reader = r.body.getReader(), dec = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        text += dec.decode(value, { stream: true });
        out.innerHTML = md(text) + '<span class="sd-cursor"></span>';
        chat.scrollTop = chat.scrollHeight;
      }
      out.innerHTML = md(text);
      history.push({ role: "assistant", content: text });
    } catch (e) {
      history.pop();
      out.classList.add("err");
      out.textContent = e.message;
    } finally {
      busy = false; $("#send").disabled = false;
      chat.scrollTop = chat.scrollHeight;
    }
  }
  $("#chatForm").addEventListener("submit", (e) => { e.preventDefault(); ask($("#msg").value); });
  $("#msg").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask($("#msg").value); } });

  // ------------------------------------------------------------ Pixel Workshop (4 steps)
  let step = 1, wsLayout = "", wsLayoutInfo = "", sent = false;
  const kind = () => ($("input[name=kind]:checked") || {}).value || "question";
  const KIND_LABEL = { question: "Quick question", fix: "Fix my layout", fit: "Fit a sequence to my props", sequence: "Sequence a song" };
  const big = () => kind() === "fit" || kind() === "sequence";

  wireDrop($("#wsDrop"), $("#wsFile"), async (files) => {
    const f = files[0];
    if (!f) return;
    try {
      const r = await readShowFile(f);
      if (r.kind !== "layout") throw new Error("That's the networks file. I need xlights_rgbeffects.xml.");
      wsLayout = r.text; wsLayoutInfo = `${base(f.name)} · ${r.count} props`;
      $("#wsFileName").textContent = "✓ " + base(f.name);
      $("#wsFileInfo").textContent = `${r.count} props read. Only names, sizes and channels will be sent.`;
    } catch (e) {
      wsLayout = ""; $("#wsFileName").textContent = "Couldn't read that file"; $("#wsFileInfo").textContent = e.message;
    }
  });

  function showStep(n) {
    step = n;
    $$(".sd-step").forEach((s) => s.classList.toggle("on", +s.dataset.step === n));
    $$("#wsSteps li").forEach((li, i) => { li.classList.toggle("on", i + 1 === n); li.classList.toggle("done", i + 1 < n); });
    $("#wsBack").hidden = n === 1 || sent;
    $("#songField").hidden = !big();
    $("#wsNext").textContent = n === 4 ? (sent ? "Ask something else" : "Send ✦") : "Next →";
    if (n === 4 && !sent) {
      const rows = [["Help", KIND_LABEL[kind()]], ["Layout", wsLayoutInfo || "None added"]];
      if (big() && $("#wsSong").value.trim()) rows.push(["Song", $("#wsSong").value.trim()]);
      rows.push(["Details", $("#wsDetails").value.trim()]);
      if ($("#wsContact").value.trim()) rows.push(["Updates to", $("#wsContact").value.trim()]);
      $("#wsReview").innerHTML = rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("");
      $("#wsResult").innerHTML = big() ? '<p class="sd-muted sd-small">I\'ll look at it straight away, then finish the job by hand. Keep the link you get, it shows your request\'s progress.</p>' : "";
    }
    $("#workshop").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  $("#wsBack").addEventListener("click", () => showStep(Math.max(1, step - 1)));
  $("#wsNext").addEventListener("click", async () => {
    if (sent) { sent = false; $("#wsDetails").value = ""; $("#wsResult").innerHTML = ""; $("#wsReview").hidden = false; showStep(1); return; }
    if (step === 2 && big() && !wsLayout) { $("#wsFileInfo").textContent = "Fitting and sequencing need your layout file."; return; }
    if (step === 3) {
      if (!$("#wsDetails").value.trim()) { $("#wsDetails").focus(); return; }
      if (big() && !$("#wsSong").value.trim()) { $("#wsSong").focus(); return; }
    }
    if (step < 4) return showStep(step + 1);
    if (!workshopOpen) { $("#wsResult").innerHTML = "<p>The workshop is closed right now. Please try again later.</p>"; return; }
    const btn = $("#wsNext");
    btn.disabled = true; btn.textContent = "Sending…";
    $("#wsResult").innerHTML = '<p class="sd-muted sd-cursor">Reading your request</p>';
    try {
      const r = await postJson("request", {
        kind: kind(), layout: wsLayout, details: $("#wsDetails").value, song: big() ? $("#wsSong").value : "",
        name: $("#wsName").value, contact: $("#wsContact").value,
      });
      sent = true;
      const link = `${location.origin}/xlights/help/request/?id=${r.id}`;
      $("#wsReview").hidden = true;
      $("#wsResult").innerHTML = `
        <div class="sd-ai"><div class="who">Show Doctor</div><div class="sd-md">${md(r.answer || "")}</div></div>
        <p class="sd-private"><b>${r.status === "queued" ? "You're in line." : "Saved."}</b> Your private link: <a href="${esc(link)}">${esc(link)}</a>.
        ${r.status === "queued" ? "Check it for progress and your finished files." : "Come back to it any time."}</p>`;
      showStep(4);
    } catch (e) {
      $("#wsResult").innerHTML = `<p>${esc(e.message)}</p>`;
    } finally { btn.disabled = false; if (!sent) btn.textContent = "Send ✦"; }
  });
  $$("input[name=kind]").forEach((r) => r.addEventListener("change", () => { $("#songField").hidden = !big(); }));
  $("#songField").hidden = true;

  // ------------------------------------------------------------ plugin address copy buttons
  $$("[data-copy]").forEach((b) => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("#" + b.dataset.copy).textContent); b.textContent = "Copied ✓"; }
    catch { b.textContent = "Select and copy"; }
    setTimeout(() => { b.textContent = "Copy"; }, 2000);
  }));
})();
