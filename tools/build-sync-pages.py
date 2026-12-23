#!/usr/bin/env python3
"""Builds the Hepta Show Sync product pages in public/xlights/sync/ from one header/footer template.
Edit the page bodies below, then run:  python3 tools/build-sync-pages.py
(The generated HTML is committed, so the site itself has no build step.)"""
import os, html

ROOT = os.path.join(os.path.dirname(__file__), "..", "public", "xlights", "sync")
B = "/xlights/sync"

NAV = [("how-it-works/", "How it works"), ("hear-the-sync/", "Hear the sync"), ("pricing/", "Pricing"), ("signs/", "Yard signs"), ("docs/", "Docs"), ("downloads/", "Downloads")]


def page(path, title, desc, body, scripts=""):
    nav = "".join(
        f'<a class="l" href="{B}/{href}"{" aria-current=page" if href == path else ""}>{label}</a>' for href, label in NAV)
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0B0D17">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(desc)}">
<meta property="og:title" content="{html.escape(title)}">
<meta property="og:description" content="{html.escape(desc)}">
<link rel="icon" href="{B}/hepta-sync-mark.svg" type="image/svg+xml">
<link rel="stylesheet" href="{B}/sync.css">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<a class="showbar" href="/xlights/" id="liveBar"><span class="dot" id="liveDot"></span><span><b id="liveWord">Hear it for real:</b> Blossom Time Show, a Christmas light show running on Hepta Show Sync</span><span class="go">Listen →</span></a>
<header class="hs"><div class="wrap"><nav aria-label="Hepta Show Sync">
  <a class="brand" href="{B}/"><img src="{B}/hepta-sync-mark.svg" alt="">Hepta Show Sync <small>by Sevans Technology</small></a>
  {nav}
  <a class="btn s sm" href="https://my.sevans.io/#/showsync">Sign in</a>
  <button class="menu" type="button" aria-expanded="false" onclick="var h=this.closest('header');h.classList.toggle('open');this.setAttribute('aria-expanded',h.classList.contains('open'))">Menu</button>
</nav></div></header>
<main id="main">
{body}
</main>
<footer class="hs"><div class="wrap">
  <div class="cols">
    <div><b style="color:var(--text)">Hepta Show Sync</b><p style="margin:8px 0 0;max-width:34ch">Your show's soundtrack on the phones your audience already has, locked to the lights.</p></div>
    <div><h4>Product</h4><ul><li><a href="{B}/how-it-works/">How it works</a></li><li><a href="{B}/hear-the-sync/">Hear the sync</a></li><li><a href="{B}/pricing/">Pricing</a></li><li><a href="{B}/signs/">Yard signs</a></li></ul></div>
    <div><h4>Resources</h4><ul><li><a href="{B}/docs/">Docs</a></li><li><a href="{B}/downloads/">Downloads</a></li><li><a href="https://my.sevans.io/#/showsync">Your shows (my.sevans.io)</a></li><li><a href="/xlights/dashboard/">Show dashboard</a></li></ul></div>
    <div><h4>See it live</h4><ul><li><a href="/xlights/">Blossom Time Show</a></li><li><a href="https://sevans.io/">Sevans Technology</a></li><li><a href="https://sevans.io/privacy">Privacy</a></li></ul></div>
  </div>
  <div class="legal">© 2026 Sevans Technology. Hepta Show Sync is a Sevans Technology product.</div>
</div></footer>
<script>
  // the bar at the top says "Live now" while Blossom Time is playing
  fetch("/xlights/api/show/blossom-time", {{ cache: "no-store" }}).then(function (r) {{ return r.ok ? r.json() : null; }}).then(function (j) {{
    if (!j || !j.live) return;
    document.getElementById("liveBar").classList.add("on");
    document.getElementById("liveWord").textContent = "Live now:";
  }}).catch(function () {{}});
</script>
{scripts}
</body>
</html>
"""


def write(path, content):
    out = os.path.join(ROOT, path, "index.html") if path else os.path.join(ROOT, "index.html")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w") as f:
        f.write(content)
    print("wrote", os.path.relpath(out))


ICON = lambda d: f'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{d}</svg>'

# ---------------------------------------------------------------------------------------------- home
HOME = f"""
<style>
  .hero{{padding:84px 0 64px;background:radial-gradient(70% 70% at 80% 10%,rgba(124,92,255,.25),transparent 60%),radial-gradient(50% 50% at 0% 100%,rgba(233,185,73,.08),transparent 60%)}}
  .hero .wrap{{display:grid;grid-template-columns:1.05fr .95fr;gap:48px;align-items:center}}
  .lede{{font-size:1.15rem;color:var(--muted);max-width:38ch;margin:0 0 28px}}
  .cta{{display:flex;gap:12px;flex-wrap:wrap}}
  .facts{{display:flex;gap:28px;margin-top:36px;flex-wrap:wrap}}
  .facts b{{display:block;font-size:1.6rem;line-height:1}}
  .facts span{{color:var(--muted);font-size:.85rem}}
  .diagram{{background:var(--panel);border:1px solid var(--line);border-radius:24px;padding:22px;display:grid;gap:12px}}
  .node{{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:14px;background:var(--panel2);border:1px solid var(--line)}}
  .node .ic{{width:36px;height:36px;border-radius:10px;display:grid;place-items:center;background:rgba(124,92,255,.16);color:var(--accent2);flex:none}}
  .node small{{display:block;color:var(--muted);font-size:.8rem}}
  .node .t{{margin-left:auto;font-size:.7rem;font-weight:700;letter-spacing:.08em;color:var(--gold)}}
  .down{{text-align:center;color:var(--line2);font-size:20px;line-height:1}}
  .phones{{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}}
  .ph{{border:1px solid var(--line);border-radius:14px;padding:10px 6px;text-align:center;background:var(--panel2);font-size:.78rem;color:var(--muted)}}
  .wave{{display:flex;gap:3px;justify-content:center;height:22px;align-items:flex-end;margin:4px 0}}
  .wave i{{width:3px;background:var(--accent2);border-radius:2px;animation:w 1s ease-in-out infinite}}
  .wave i:nth-child(2){{animation-delay:.12s}}.wave i:nth-child(3){{animation-delay:.24s}}.wave i:nth-child(4){{animation-delay:.36s}}.wave i:nth-child(5){{animation-delay:.48s}}
  @keyframes w{{0%,100%{{height:5px}}50%{{height:20px}}}}
  @media (prefers-reduced-motion:reduce){{.wave i{{animation:none;height:12px}}}}
  .steps{{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;margin-top:36px}}
  .n{{font-weight:700;color:var(--accent);font-size:.8rem;letter-spacing:.1em}}
  .feat{{display:grid;grid-template-columns:repeat(4,1fr);gap:28px 22px;margin-top:36px}}
  .feat .ic{{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:rgba(124,92,255,.14);color:var(--accent2);margin-bottom:10px}}
  .feat p{{margin:0;color:var(--muted);font-size:.93rem}}
  .end{{text-align:center;background:radial-gradient(60% 80% at 50% 100%,rgba(124,92,255,.25),transparent 70%)}}
  @media (max-width:900px){{.hero .wrap,.steps{{grid-template-columns:1fr}}.feat{{grid-template-columns:1fr 1fr}}}}
  @media (max-width:520px){{.feat{{grid-template-columns:1fr}}.phones{{grid-template-columns:1fr 1fr}}}}
</style>
<section class="hero"><div class="wrap">
  <div>
    <div class="eyebrow">Synchronized show audio</div>
    <h1>One show clock. Every phone.</h1>
    <p class="lede">Hepta Show Sync plays your soundtrack on your audience's own phones, locked to the lights. No FM transmitter, no speakers to haul, no app to install.</p>
    <div class="cta"><a class="btn p" href="/xlights/">Listen to a live show</a><a class="btn s" href="{B}/hear-the-sync/">Hear the sync</a><a class="btn s" href="{B}/how-it-works/">How it works</a></div>
    <div class="facts">
      <div><b>±10–20 ms</b><span>typical match to your show</span></div>
      <div><b>0</b><span>extra hardware</span></div>
      <div><b>Browser</b><span>nothing to download</span></div>
    </div>
  </div>
  <div class="diagram" aria-label="Your show player feeds the Hepta Show Sync clock, which every phone follows">
    <div class="node"><span class="ic">{ICON('<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>')}</span><div><b>Your show player</b><small>Falcon Player (FPP) + the Hepta Show Sync plugin</small></div><span class="t">SOURCE</span></div>
    <div class="down">↓</div>
    <div class="node"><span class="ic">{ICON('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>')}</span><div><b>Hepta Show Sync clock</b><small>One shared timeline, at the edge nearest each listener</small></div><span class="t">CLOUD</span></div>
    <div class="down">↓</div>
    <div class="phones">
      <div class="ph">Phones<div class="wave"><i></i><i></i><i></i><i></i><i></i></div></div>
      <div class="ph">Car stereo<div class="wave"><i></i><i></i><i></i><i></i><i></i></div></div>
      <div class="ph">Bluetooth<div class="wave"><i></i><i></i><i></i><i></i><i></i></div></div>
      <div class="ph">Speakers<div class="wave"><i></i><i></i><i></i><i></i><i></i></div></div>
    </div>
    <p class="muted" style="margin:4px 0 0;font-size:.82rem;text-align:center">Every device keeps measuring its distance from the show clock and corrects itself while it plays.</p>
  </div>
</div></section>

<section class="paper"><div class="wrap">
  <div class="eyebrow">How it works</div>
  <h2>Three steps from your yard to every phone</h2>
  <div class="steps">
    <div class="card"><div class="n">STEP 1</div><h3>Connect your player</h3><p>Install the Hepta Show Sync plugin in FPP and paste your show key. It uploads your songs and reports exactly where the soundtrack is. FPP only connects out, so nothing on your network is exposed.</p></div>
    <div class="card"><div class="n">STEP 2</div><h3>Visitors open your link</h3><p>Your yard sign's QR code or short link opens your show page. They tap Listen. It runs in the browser, with no app and no account.</p></div>
    <div class="card"><div class="n">STEP 3</div><h3>Everyone hears it together</h3><p>Every phone plays in step with the lights and keeps correcting itself. Listening through a car or Bluetooth? One tap adds the right delay.</p></div>
  </div>
  <p style="margin-top:28px"><a class="btn s" href="{B}/how-it-works/">The full story: how the clock works →</a></p>
</div></section>

<section><div class="wrap">
  <div class="eyebrow">Platform</div>
  <h2>Built for people standing in the cold</h2>
  <div class="feat">
    <div><div class="ic">{ICON('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>')}</div><h3>Latency-proof</h3><p>Phones measure their clock offset, not the network delay, so a slow connection never makes the music late.</p></div>
    <div><div class="ic">{ICON('<path d="M3 12h4l3-8 4 16 3-8h4"/>')}</div><h3>Drift correction</h3><p>Tiny, inaudible speed changes keep each phone in step; a big jump snaps back in a blink.</p></div>
    <div><div class="ic">{ICON('<path d="M5 17h14l-2-6H7zM7 11l2-5h6l2 5"/>')}</div><h3>Car &amp; Bluetooth</h3><p>Delay presets plus a fine-tune slider, remembered on each phone.</p></div>
    <div><div class="ic">{ICON('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>')}</div><h3>Nothing exposed</h3><p>Your show player only makes outbound HTTPS calls. No port forwarding, no public address.</p></div>
    <div><div class="ic">{ICON('<path d="M4 6h16M4 12h10M4 18h7"/>')}</div><h3>Playlist &amp; show times</h3><p>Now playing, up next and your next start time, straight from your FPP schedule.</p></div>
    <div><div class="ic">{ICON('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>')}</div><h3>Audience numbers</h3><p>Listeners now, nightly peaks and how many phones tuned in, on your dashboard.</p></div>
    <div><div class="ic">{ICON('<path d="M16 18l6-6-6-6M8 6l-6 6 6 6"/>')}</div><h3>Your own page</h3><p>Drop <code>&lt;hepta-sync-player&gt;</code> into your site and the full player appears in your colors.</p></div>
    <div><div class="ic">{ICON('<path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>')}</div><h3>Light on data</h3><p>Each song downloads once; the clock check that keeps phones in sync is a few bytes.</p></div>
  </div>
</div></section>

<section class="end"><div class="wrap">
  <h2>Hear it for yourself</h2>
  <p class="intro" style="margin:0 auto 26px">Grab two phones and play the demo on both. Then flip the switch and hear what "off" sounds like.</p>
  <div class="cta" style="justify-content:center"><a class="btn p" href="{B}/hear-the-sync/">Try the two-phone demo</a><a class="btn s" href="/xlights/">See a live show page</a></div>
</div></section>
"""

# ---------------------------------------------------------------------------------------------- how it works
HOW = f"""
<style>
  .split{{display:grid;grid-template-columns:1fr 1fr;gap:40px;align-items:center}}
  .math{{background:var(--panel);border:1px solid var(--line);border-radius:20px;padding:22px;font:14px/1.8 var(--mono)}}
  .math b{{color:var(--gold);font-weight:600}}
  .tl{{display:grid;gap:14px;margin-top:30px}}
  .tl .row{{display:grid;grid-template-columns:56px 1fr;gap:16px;align-items:start}}
  .tl .k{{width:44px;height:44px;border-radius:12px;display:grid;place-items:center;background:var(--accent);color:#fff;font-weight:700}}
  .tl p{{margin:4px 0 0;color:var(--paper-muted)}}
  .compare{{width:100%;border-collapse:collapse;margin-top:26px;font-size:.95rem}}
  .compare th,.compare td{{padding:12px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}}
  .compare th{{color:var(--muted);font-weight:500;font-size:.82rem}}
  @media (max-width:860px){{.split{{grid-template-columns:1fr}}}}
</style>
<section class="page-hero"><div class="wrap">
  <div class="eyebrow">How it works</div>
  <h1>Clock-locked, not streamed</h1>
  <p class="intro">A live audio stream always arrives late, and a different amount late on every phone. Hepta Show Sync doesn't stream. It gives every device the same clock and the same song, and tells each one where on that clock the song should be.</p>
</div></section>

<section style="padding-top:20px"><div class="wrap split">
  <div>
    <h2>One sentence of maths</h2>
    <p class="intro">Your show player reports "at show-clock time <b>T</b>, the song was at <b>P</b>". A phone that knows the show clock plays position <b>P + (now − T)</b>. Network delay doesn't appear anywhere in that sum. Only the clock does, and clocks can be measured.</p>
  </div>
  <div class="math" aria-label="Example calculation">
    show player: at <b>T</b> = 20:31:07.250 → song at <b>P</b> = 42.180 s<br>
    phone clock offset (measured) = −3.412 s<br>
    phone, at 20:31:09.900 show time:<br>
    &nbsp;&nbsp;play 42.180 + (09.900 − 07.250) = <b>44.830 s</b><br>
    <span class="muted">…whether the message took 40 ms or 900 ms to arrive.</span>
  </div>
</div></section>

<section class="paper"><div class="wrap">
  <div class="eyebrow">Step by step</div>
  <h2>What happens when someone taps Listen</h2>
  <div class="tl">
    <div class="row"><div class="k">1</div><div><h3>The phone measures the show clock</h3><p>It asks the nearest Hepta Show Sync edge for the time several times, keeps the fastest round trips, and works out the difference to within a few milliseconds. It keeps re-checking every few seconds, so a network that changes mid-song doesn't matter.</p></div></div>
    <div class="row"><div class="k">2</div><div><h3>It downloads the song once</h3><p>The current song (and the next one) download in the background and decode on the phone. Weak signal only affects how quickly the first song starts, never whether it's in time.</p></div></div>
    <div class="row"><div class="k">3</div><div><h3>It schedules the audio against the speaker</h3><p>Phones report when audio actually leaves the speaker. Hepta Show Sync schedules the song so the right sample comes out at the right moment, including the phone's own output delay.</p></div></div>
    <div class="row"><div class="k">4</div><div><h3>It keeps checking itself</h3><p>Twice a second the phone compares where it is with where the show is. Small drift is pulled back with speed changes of a fraction of a percent, too small to hear. Anything bigger re-lines up with a quick fade.</p></div></div>
    <div class="row"><div class="k">5</div><div><h3>Your player keeps talking</h3><p>The FPP plugin reports every song change, pause and stop at once, and a heartbeat every few seconds. It reads FPP's MultiSync packets for the tightest timing, or FPP's status when MultiSync is off.</p></div></div>
  </div>
</div></section>

<section><div class="wrap">
  <div class="eyebrow">Compared</div>
  <h2>Why not FM or a live stream?</h2>
  <table class="compare">
    <thead><tr><th></th><th>FM transmitter</th><th>Live audio stream</th><th>Hepta Show Sync</th></tr></thead>
    <tbody>
      <tr><td>Timing</td><td>In sync</td><td>Seconds behind, different on every phone</td><td>In sync on every phone</td></tr>
      <tr><td>Hardware</td><td>Transmitter, antenna</td><td>Encoder or server</td><td>None</td></tr>
      <tr><td>Who can listen</td><td>Cars with radios</td><td>Phones</td><td>Phones, cars via Bluetooth/CarPlay, speakers</td></tr>
      <tr><td>Sound</td><td>Static, interference</td><td>Compressed, buffering</td><td>The original song file</td></tr>
      <tr><td>Rules</td><td>Low-power limits apply</td><td>—</td><td>—</td></tr>
    </tbody>
  </table>
</div></section>

<section class="paper"><div class="wrap">
  <h2>What the plugin sends, and doesn't</h2>
  <div class="cards" style="margin-top:24px">
    <div class="card"><h3>Sends</h3><p>The song that's playing, its position on the show clock, your playlist, your next scheduled show time, and the song files themselves (once each).</p></div>
    <div class="card"><h3>Never sends</h3><p>Your sequences, your network details, or anything from outside FPP's music folder. FPP isn't reachable from the internet at all.</p></div>
    <div class="card"><h3>Phones send</h3><p>A random device code (so we can count phones, not people) and clock checks. No accounts, names, location or ads.</p></div>
  </div>
</div></section>
"""

# ---------------------------------------------------------------------------------------------- hear the sync
HEAR = f"""
<style>
  .demo{{display:grid;grid-template-columns:1.1fr .9fr;gap:28px;align-items:start}}
  .stepsx{{display:grid;gap:14px}}
  .stepsx .card{{display:grid;grid-template-columns:44px 1fr;gap:14px}}
  .k{{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:var(--accent);color:#fff;font-weight:700}}
  .qr{{display:flex;gap:16px;align-items:center;margin-top:10px}}
  .qr img{{width:110px;height:110px;background:#fff;border-radius:10px;padding:6px}}
  .switch{{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:14px}}
  .switch button{{appearance:none;border:1px solid var(--line2);background:transparent;color:var(--text);border-radius:14px;padding:14px 8px;font:600 .95rem var(--head);cursor:pointer;min-height:64px}}
  .switch button small{{display:block;color:var(--muted);font-weight:500;font-size:.78rem}}
  .switch button[aria-pressed=true]{{border-color:var(--accent);background:rgba(124,92,255,.18)}}
  .beats{{display:grid;gap:10px;margin-top:16px}}
  .lane{{display:grid;grid-template-columns:80px 1fr;gap:10px;align-items:center;font-size:.8rem;color:var(--muted)}}
  .lane .track{{position:relative;height:26px;border-radius:8px;background:var(--panel2);overflow:hidden}}
  .lane .track i{{position:absolute;top:4px;bottom:4px;width:4px;border-radius:2px;background:var(--accent2)}}
  .lane.me .track i{{background:var(--gold);transition:transform .25s}}
  .big{{width:100%;margin-top:10px}}
  .st{{margin-top:12px;font-size:.9rem;color:var(--muted);min-height:1.5em}}
  @media (max-width:900px){{.demo{{grid-template-columns:1fr}}}}
</style>
<section class="page-hero"><div class="wrap">
  <div class="eyebrow">Hear the sync</div>
  <h1>Two phones. One beat.</h1>
  <p class="intro">Play the demo on two devices, side by side, on their speakers (not headphones) at about half volume. They'll play as one. Then put this device slightly off and hear the difference.</p>
</div></section>

<section style="padding-top:10px"><div class="wrap demo">
  <div class="stepsx">
    <div class="card"><div class="k">1</div><div><h3>This device</h3><p>Tap <b>Start listening</b>. A drum loop starts, already in step with everyone else playing the demo.</p>
      <button class="btn p big" id="go" type="button">Start listening</button><div class="st" id="st" role="status"></div></div></div>
    <div class="card"><div class="k">2</div><div><h3>A second device</h3><p>Scan the code, or open <b>sevans.io/xlights/sync/hear-the-sync</b>, and tap Start listening there too.</p>
      <div class="qr"><img src="{B}/hear-the-sync/qr.svg" alt="QR code for this demo page"><p class="muted" style="font-size:.9rem">Phone, tablet or laptop. Any mix works, on any network.</p></div></div></div>
    <div class="card"><div class="k">3</div><div><h3>Flip the switch</h3><p>This moves only <b>this</b> device. The other one stays locked to the show clock.</p>
      <div class="switch" role="group" aria-label="How far off this device plays">
        <button type="button" data-ms="0" aria-pressed="true">In sync<small>0 ms</small></button>
        <button type="button" data-ms="80" aria-pressed="false">Slightly off<small>+80 ms</small></button>
        <button type="button" data-ms="250" aria-pressed="false">Way off<small>+250 ms</small></button>
      </div></div></div>
  </div>
  <div class="card">
    <h3>The same hits, two speakers</h3>
    <p>Each mark is a drum hit. Locked, they land together and sound like one bigger speaker. At 80 ms you hear a flam: every hit doubles. At 250 ms it's an echo, the way a live stream sounds next to the lights.</p>
    <div class="beats" aria-hidden="true">
      <div class="lane"><span>Other device</span><div class="track" id="laneA"></div></div>
      <div class="lane me"><span>This device</span><div class="track" id="laneB"></div></div>
    </div>
    <p class="muted" style="font-size:.85rem;margin-top:14px">There's no limit on devices: put the link on a screen and let a whole room join.</p>
  </div>
</div></section>

<section class="paper"><div class="wrap">
  <h2>What you're hearing</h2>
  <div class="cards" style="margin-top:24px">
    <div class="card"><h3>One timeline</h3><p>The loop has been playing on the Hepta Show Sync clock since New Year's Day. Every device joins it at the same point, wherever and whenever it opens the page.</p></div>
    <div class="card"><h3>Any network</h3><p>Wi-Fi and cellular devices line up the same, because each one measures its own clock offset and keeps correcting.</p></div>
    <div class="card"><h3>No app</h3><p>It's the same player your show's visitors get, in the browser. Car and Bluetooth delay settings live on the show page.</p></div>
  </div>
  <p style="margin-top:28px;display:flex;gap:12px;flex-wrap:wrap"><a class="btn p" href="{B}/how-it-works/">How it works</a><a class="btn s" href="{B}/pricing/">Pricing</a></p>
</div></section>
"""
HEAR_JS = """<script src="/xlights/sdk/hepta-sync.js"></script>
<script>
(() => {
  const hs = new HeptaSync({ show: "demo", remember: false });
  const $ = (id) => document.getElementById(id);
  const go = $("go"), st = $("st");
  let off = 0;
  // drum-hit marks: a hit every half second; this device's lane shifts by its offset
  const marks = (el) => { for (let i = 0; i < 9; i++) { const m = document.createElement("i"); m.style.left = (6 + i * 11) + "%"; el.appendChild(m); } };
  marks($("laneA")); marks($("laneB"));
  const paint = () => { const px = off / 500 * 11; $("laneB").querySelectorAll("i").forEach((m) => m.style.transform = `translateX(${px}vw)`); };
  hs.addEventListener("state", (e) => {
    const s = e.detail;
    st.textContent = { syncing: "Syncing this device's clock…", loading: "Loading the beat…", playing: off ? `Playing ${off} ms late on purpose` : "Playing, locked to the show clock", off: "" }[s.mode] || "";
  });
  go.onclick = async () => {
    if (hs.listening) { hs.stop(); go.textContent = "Start listening"; go.classList.add("p"); return; }
    go.textContent = "Stop"; go.classList.remove("p");
    await hs.start();
  };
  document.querySelectorAll(".switch button").forEach((b) => b.onclick = () => {
    off = +b.dataset.ms;
    document.querySelectorAll(".switch button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    hs.setDelay(-off); // a negative delay plays this device later than the show
    paint();
  });
})();
</script>"""

# ---------------------------------------------------------------------------------------------- pricing
PRICING = f"""
<style>
  .plans{{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-top:10px}}
  .plan{{border:1px solid var(--line);border-radius:22px;padding:24px;background:var(--panel);display:flex;flex-direction:column;gap:12px}}
  .plan.hl{{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent),0 20px 60px -30px rgba(124,92,255,.6)}}
  .price{{font-size:2.2rem;font-weight:700;line-height:1}}
  .price small{{font-size:.9rem;color:var(--muted);font-weight:500}}
  .plan ul{{margin:0;padding:0;list-style:none;display:grid;gap:8px;color:var(--muted);font-size:.93rem}}
  .plan li::before{{content:"";display:inline-block;width:7px;height:7px;border-radius:2px;background:var(--accent2);margin-right:10px;transform:rotate(45deg) translateY(-2px)}}
  .plan .btn{{margin-top:auto}}
  .lim{{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:.88rem;padding:12px 0;border-block:1px solid var(--line)}}
  .lim dt{{color:var(--muted)}} .lim dd{{margin:0;font-weight:600;text-align:right}}
  .addons{{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:24px}}
  .faq{{max-width:780px;margin-top:20px}}
  .faq details{{border-bottom:1px solid var(--paper-line);padding:18px 0}}
  .faq summary{{cursor:pointer;font-weight:700;list-style:none;display:flex;justify-content:space-between;gap:16px}}
  .faq summary::after{{content:"+";color:var(--accent)}} .faq details[open] summary::after{{content:"\\2212"}}
  .faq p{{margin:10px 0 0;color:var(--paper-muted)}}
  .note{{margin-top:18px;font-size:.88rem;color:var(--muted)}}
  @media (max-width:1000px){{.plans{{grid-template-columns:1fr 1fr}}.addons{{grid-template-columns:1fr}}}}
  @media (max-width:600px){{.plans{{grid-template-columns:1fr}}}}
</style>
<section class="page-hero"><div class="wrap">
  <div class="eyebrow">Pricing</div>
  <h1>The software is free. You pay for hosting.</h1>
  <p class="intro">The FPP plugin, the listener player, car and Bluetooth delay and drift correction are free and license-free on every plan. Our servers stream your show to every phone, so plans are sized by how many phones listen. Billed yearly, because shows are seasonal.</p>
</div></section>
<section style="padding-top:10px"><div class="wrap">
  <div class="plans">
    <div class="plan"><h3>Home</h3><div class="price">$0<small>/year</small></div>
      <dl class="lim"><dt>Displays</dt><dd>1</dd><dt>Phones at once</dt><dd>15</dd><dt>Listens a year</dt><dd>500</dd></dl>
      <ul><li>Listener page and QR code</li><li>Playlist and show times</li><li>Community help</li></ul>
      <a class="btn s" href="https://my.sevans.io/#/showsync">Start free</a></div>
    <div class="plan hl"><h3>Home Plus</h3><div class="price">$29<small>/year</small></div>
      <dl class="lim"><dt>Displays</dt><dd>2</dd><dt>Phones at once</dt><dd>75</dd><dt>Listens a year</dt><dd>5,000</dd></dl>
      <ul><li>Player on your own website</li><li>Show dashboard and nightly stats</li><li>Your colors on the player</li></ul>
      <a class="btn p" href="https://my.sevans.io/#/showsync">Choose Home Plus</a></div>
    <div class="plan"><h3>Business</h3><div class="price">$249<small>/year</small></div>
      <dl class="lim"><dt>Locations</dt><dd>1</dd><dt>Phones at once</dt><dd>250</dd><dt>Listens a year</dt><dd>15,000</dd></dl>
      <ul><li>Exportable audience reports</li><li>Extra listens when you need them</li><li>Priority email help</li></ul>
      <a class="btn s" href="https://my.sevans.io/#/showsync">Choose Business</a></div>
    <div class="plan"><h3>Business Pro</h3><div class="price">$795<small>/year</small></div>
      <dl class="lim"><dt>Locations</dt><dd>3</dd><dt>Phones at once</dt><dd>2,000</dd><dt>Listens a year</dt><dd>75,000</dd></dl>
      <ul><li>Your logo, colors and domain</li><li>Calibration help on site</li><li>Phone support</li></ul>
      <a class="btn s" href="https://my.sevans.io/#/showsync">Choose Business Pro</a></div>
  </div>
  <p class="note">Sign up with a free Sevans Account at <a href="https://my.sevans.io/#/showsync">my.sevans.io</a>: make your show, copy its key into the FPP plugin, and upgrade any time. Every show starts on Home.</p>

  <h2 style="margin-top:56px">Add-ons</h2>
  <div class="addons">
    <div class="card"><h3>Extra listens</h3><p>Business plans keep playing past their yearly listens: $20 for each extra 1,000, billed automatically.</p></div>
    <div class="card"><h3>Yard signs</h3><p>Weatherproof signs with your QR code, printed by Sevans Technology. Ask for a quote; paid plans save 10%.</p></div>
    <div class="card"><h3>Churches &amp; events</h3><p>Drive-in services, walk-throughs, fireworks and touring shows priced per event or season, with a Sevans tech on site if you want one. <a href="/contact/?topic=question&amp;about=Hepta%20Show%20Sync&amp;note=Hepta%20Show%20Sync%20event">Talk to us</a>.</p></div>
  </div>
</div></section>
<section class="paper"><div class="wrap">
  <h2>Questions</h2>
  <div class="faq">
    <details><summary>What counts as a listen?</summary><p>One phone pressing Listen and hearing music, until it closes the page or drops off. Opening the page without pressing Listen doesn't count. Listens reset each billing year.</p></details>
    <details><summary>What happens if my show gets more phones than my plan?</summary><p>Phones already listening keep playing. New phones see a "the show is full right now" message until someone leaves. Business plans can go over with extra listens instead.</p></details>
    <details><summary>Which hosting plan do I need?</summary><p>Pick by audience size, not by who you are. Any show, at a home, a church, a business or a paid event, can use any plan. Choose the one with enough phones at once and listens a year for your crowd, and move up mid-season if you outgrow it.</p></details>
    <details><summary>Do I need a license?</summary><p>No. Hepta Show Sync is license-free. What you pay for is hosting: the servers that keep every phone in step with your lights. Want a Sevans tech to set it up or calibrate it on site? Ask about event help.</p></details>
    <details><summary>Can I change plans mid-season?</summary><p>Yes. Upgrades apply straight away; we'll credit what's left of your old plan.</p></details>
    <details><summary>What about music licensing?</summary><p>Playing music to the public can need performance licensing. Hepta Show Sync doesn't include it; show owners are responsible for the music they play. Ask us if you're unsure what applies.</p></details>
  </div>
</div></section>
"""

# ---------------------------------------------------------------------------------------------- docs
DOCS_SECTIONS = [
    ("Getting started", [
        ("intro", "Introduction", f"""<p>Hepta Show Sync plays your show's music on your audience's phones, locked to your lights. Your show player is the clock: the Hepta Show Sync plugin reports where the soundtrack is, and every phone plays from that exact spot, correcting itself as it goes.</p>
<p>You need: a show run by <b>Falcon Player (FPP) 6 or newer</b> with an internet connection (outbound only), your songs as audio files in FPP's music folder, and a free Sevans Account at <a href="https://my.sevans.io/#/showsync">my.sevans.io</a>, where you make your show and get its show code and key.</p>
<p>Visitors need a phone with a modern browser. There's nothing to install.</p>"""),
        ("setup", "Setup guide", """<ol>
<li><b>Make your show.</b> Sign in at <a href="https://my.sevans.io/#/showsync">my.sevans.io › Light shows</a> and choose <b>Create show</b>. Copy the show code and show key it gives you (the key is shown once; you can always make a new one there).</li>
<li><b>Install the plugin.</b> In FPP open <b>Content Setup › Plugin Manager</b>, paste <code>https://raw.githubusercontent.com/sevanstechnology/fpp-plugin-hepta-sync/main/pluginInfo.json</code> into the box at the top, load it and press <b>Install</b>. Restart FPPD when asked.</li>
<li><b>Connect your show.</b> FPP › Content Setup › <b>Hepta Show Sync</b>: enter server <code>https://sevans.io/xlights</code>, your show code and show key, then Save.</li>
<li><b>Fill in what visitors see:</b> show name, show times, a message (headlights, parking) and links such as a donation page.</li>
<li><b>Check it:</b> the plugin page's header should say <b>Connected</b>. If not, use <b>Status › Start / restart Hepta Show Sync</b>.</li>
<li><b>Turn on MultiSync</b> for the tightest timing (FPP › Status/Control › MultiSync › Send MultiSync, Multicast).</li>
<li><b>Upload your songs.</b> Songs in your playlists upload by themselves, with their album art; <b>Songs › Upload every song</b> sends the whole music folder.</li>
<li><b>Test with two phones</b> side by side on the show page.</li>
</ol>"""),
        ("checklist", "Opening night checklist", """<ul>
<li>Dashboard shows <b>FPP connected</b> and every song in tonight's playlist <b>✓ Uploaded</b>.</li>
<li>Your yard sign's QR code opens your show page (your listener page link is on your show at my.sevans.io) (test it with a phone camera).</li>
<li>Two phones side by side sound like one. If every phone is early or late against the lights, adjust <b>Timing nudge</b> in the plugin.</li>
<li>Walk to the street: is your signal OK there? Each song is a few megabytes the first time.</li>
</ul>"""),
    ]),
    ("Show sources", [
        ("fpp", "FPP plugin", """<p>The plugin is a small Python service that starts with FPP. It only makes outbound HTTPS calls.</p>
<ul>
<li><b>Timing:</b> it listens for FPP's own MultiSync media packets (multicast 239.70.80.80, port 32320). Without MultiSync it reads <code>/api/fppd/status</code> four times a second; if FPP only reports whole seconds it polls faster and times the moment each second ticks over.</li>
<li><b>Clock:</b> it measures its offset to the Hepta Show Sync clock every 30 seconds (best of six round trips).</li>
<li><b>Songs:</b> songs in the current and next scheduled playlists upload once, checked by SHA-256, and re-upload when the file changes. Up to 95 MB per song. Tracks longer than 7 minutes (ride-throughs, DJ mixes) stream to phones instead of downloading whole, so they're a little less tight (typically within 30–50 ms).</li>
<li><b>Show info:</b> playlist, up next and the next scheduled start time from FPP's scheduler.</li>
</ul>
<p>The plugin page (Content Setup › Hepta Show Sync) has Status, Connection, Show page, Songs and Log tabs, in the same look as Smart Home Tools.</p>
<p>Files on FPP: settings <code>media/config/plugin.fpp-plugin-hepta-sync.json</code>, log <code>media/logs/hepta-sync.log</code>.</p>"""),
        ("timing", "Timing nudge", """<p>If <b>every</b> phone is ahead of or behind the lights by the same amount, it's the show side: raise <b>Timing nudge</b> (ms) in the plugin to make phones play later, lower it to make them earlier. If only some phones are off, it's those phones' speakers: they should use the car/Bluetooth setting on the player.</p>"""),
        ("other", "Other players", """<p>xSchedule, Light-O-Rama, timecode (MTC/LTC) and a cloud player for drone and fireworks shows are in development. See <a href="/xlights/sync/downloads/">Downloads</a>.</p>"""),
    ]),
    ("Your audience", [
        ("player", "The listener player", """<p>Visitors tap <b>Listen on this phone</b>. The player syncs its clock, loads the song and starts at the right spot. It shows now playing, up next, your message and links, tonight's playlist and show times, and keeps the screen awake while listening (iPhones pause web audio when the screen locks).</p>"""),
        ("delay", "Car & Bluetooth delay", """<p>Bluetooth speakers and car stereos add their own delay. Visitors pick <b>Bluetooth</b> (+180 ms) or <b>Car stereo</b> (+250 ms), then fine-tune with the slider until the music matches the lights. The phone remembers it next time.</p>"""),
        ("qr", "QR codes & yard signs", """<p>Point your QR code at your show page's short link (ours is <code>sevans.io/lights</code>). Use a short link you control, so you can move the page without reprinting signs. Print large: a 6-inch code scans from about 20 feet.</p>"""),
        ("embed", "Player on your own website", """<p>Add two lines anywhere on your page:</p>
<pre><code>&lt;script src="https://sevans.io/xlights/sdk/hepta-sync.js"&gt;&lt;/script&gt;
&lt;hepta-sync-player show="your-show"&gt;&lt;/hepta-sync-player&gt;</code></pre>
<p>Add <code>compact</code> to hide the name, playlist and show times when your page shows its own. Restyle with CSS variables: <code>--hs-accent</code>, <code>--hs-panel</code>, <code>--hs-ink</code>, <code>--hs-muted</code>, <code>--hs-line</code>, <code>--hs-font</code>.</p>
<p>For a fully custom design, use the engine directly:</p>
<pre><code>const hs = new HeptaSync({ show: "your-show" });
hs.addEventListener("show", e =&gt; render(e.detail));     // name, playlist, upNext, showTimes, listeners
hs.addEventListener("state", e =&gt; status(e.detail));    // mode, errorMs, delayMs
button.onclick = () =&gt; hs.start();                       // must run from a tap
hs.setDelay(180);                                        // ms, for car/Bluetooth</code></pre>"""),
        ("stats", "Dashboard & statistics", """<p>The <a href="/xlights/dashboard/">show dashboard</a> (open it from your shows at <a href="https://my.sevans.io/#/showsync">my.sevans.io</a>, or sign in with your show code and key) has:</p>
<ul><li><b>Display</b>: photo, live listeners, connection, car &amp; Bluetooth settings, location and coverage radius, public/private, and a 4-character display code visitors can type at <a href="/xlights/listen/">sevans.io/xlights/listen</a>.</li>
<li><b>Track info</b>: the title, artist and album art listeners see, with matches from the MusicBrainz music database filling in what your files are missing.</li>
<li><b>Devices</b>: the show player's version, timing, clock and last report.</li>
<li><b>Viewer stats</b>: listens (counted once a phone has heard 60 seconds), listening time, songs played, busiest hours and device types, with CSV export.</li>
<li><b>Usage &amp; limits</b>, <b>Yard signs</b> and <b>Settings</b> (light or dark).</li></ul>
<p>Phones are counted by a random code stored on the phone, never by name or location.</p>"""),
    ]),
    ("Reference", [
        ("api", "API", """<p>All paths are under your Hepta Show Sync server (here <code>https://sevans.io/xlights</code>). Owner calls send <code>Authorization: Bearer &lt;show key&gt;</code>.</p>
<table class="api"><thead><tr><th>Call</th><th>What</th></tr></thead><tbody>
<tr><td><code>GET /api/time</code></td><td>The show clock: <code>{"t": ms}</code></td></tr>
<tr><td><code>GET /api/show/&lt;show&gt;</code></td><td>Name, timeline, playlist, up next, show times, listeners</td></tr>
<tr><td><code>WS /api/show/&lt;show&gt;/ws</code></td><td>Live <code>timeline</code> and <code>info</code> messages</td></tr>
<tr><td><code>GET /api/show/&lt;show&gt;/media/&lt;file&gt;</code></td><td>A song</td></tr>
<tr><td><code>POST /api/show/&lt;show&gt;/state</code> 🔑</td><td><code>{status, file, posMs, atMs, title, artist, duration}</code></td></tr>
<tr><td><code>POST /api/show/&lt;show&gt;/info</code> 🔑</td><td>Playlist, upNext, nextShow, showTimes, message, links</td></tr>
<tr><td><code>PUT /api/show/&lt;show&gt;/media/&lt;file&gt;</code> 🔑</td><td>Upload a song (≤ 95 MB, header <code>X-Hepta-Sha256</code>)</td></tr>
<tr><td><code>GET /api/show/&lt;show&gt;/media</code> 🔑</td><td>Uploaded songs</td></tr>
<tr><td><code>GET /api/show/&lt;show&gt;/stats</code> 🔑</td><td>Listeners now, peaks, phones per night</td></tr>
</tbody></table>"""),
        ("trouble", "Troubleshooting", """<dl class="tr">
<dt>Plugin says "Not running"</dt><dd>Click Start / restart Hepta Show Sync, or restart FPPD. Check the log at the bottom of the plugin page.</dd>
<dt>Cloud: unreachable</dt><dd>FPP can't reach the internet or the server address is wrong. Check FPP's network settings and DNS.</dd>
<dt>"This song isn't available to stream"</dt><dd>The song hasn't uploaded yet, or is over 95 MB. Check the dashboard's Songs list; export big files as 192 kbps MP3.</dd>
<dt>Phones play nothing between songs</dt><dd>That's expected: phones follow FPP exactly, including gaps and lights-only sequences.</dd>
<dt>Music stops when the phone locks</dt><dd>Leave the page open; the player keeps the screen on by default.</dd>
<dt>Silent on iPhone</dt><dd>Turn the volume up; on older iOS versions also turn the ringer switch off.</dd>
</dl>"""),
        ("plans", "Plans & limits", """<p>See <a href="/xlights/sync/pricing/">Pricing</a>. A <b>listen</b> is one phone pressing Listen and hearing music. When a show reaches its phones-at-once limit, new phones see a "show is full" message; phones already listening are never cut off.</p>"""),
    ]),
]


def docs():
    side = "".join(f'<h4>{g}</h4><ul>' + "".join(f'<li><a href="#{a}">{t}</a></li>' for a, t, _ in items) + "</ul>" for g, items in DOCS_SECTIONS)
    body = "".join(f'<article id="{a}"><div class="eyebrow">{g}</div><h2>{t}</h2>{c}</article>' for g, items in DOCS_SECTIONS for a, t, c in items)
    return f"""
<style>
  .docs{{display:grid;grid-template-columns:240px minmax(0,1fr);gap:40px;padding:40px 0 80px}}.docs>div{{min-width:0}}
  .docs aside{{position:sticky;top:84px;align-self:start;max-height:calc(100vh - 100px);overflow:auto;font-size:.92rem}}
  .docs aside h4{{margin:18px 0 6px;color:var(--muted);font-size:.75rem;letter-spacing:.08em;text-transform:uppercase}}
  .docs aside ul{{list-style:none;margin:0;padding:0;display:grid;gap:2px}}
  .docs aside a{{display:block;padding:5px 10px;border-radius:8px;text-decoration:none;color:var(--muted)}}
  .docs aside a:hover{{background:var(--panel);color:var(--text)}}
  .docs article{{padding:8px 0 36px;border-bottom:1px solid var(--line);margin-bottom:28px;max-width:760px;scroll-margin-top:84px}}
  .docs article h2{{font-size:1.7rem}}
  .docs article p,.docs article li,.docs dd{{color:#cdd2df}}
  .docs article li{{margin-bottom:6px}}
  .docs a{{color:var(--accent2)}}
  .api{{width:100%;border-collapse:collapse;font-size:.88rem}}.docs article{{overflow-wrap:anywhere}}
  .api td,.api th{{border-bottom:1px solid var(--line);padding:9px 8px;text-align:left;vertical-align:top}}
  .api th{{color:var(--muted);font-weight:500}}
  .tr dt{{font-weight:700;margin-top:14px}} .tr dd{{margin:4px 0 0}}
  @media (max-width:860px){{.docs{{grid-template-columns:minmax(0,1fr)}}.docs aside{{position:static;max-height:none}}}}
</style>
<div class="wrap docs">
  <aside aria-label="Docs contents">{side}</aside>
  <div><h1 style="font-size:2.4rem;margin-top:0">Hepta Show Sync docs</h1>{body}</div>
</div>
"""


# ---------------------------------------------------------------------------------------------- downloads
DOWNLOADS = f"""
<style>
  .dl{{display:grid;gap:16px;margin-top:10px}}
  .dl .card{{display:grid;grid-template-columns:1fr auto;gap:18px;align-items:start}}
  .dl h3{{display:flex;gap:10px;align-items:center;flex-wrap:wrap}}
  .dl .meta{{font-size:.85rem;color:var(--muted);margin-top:8px}}
  .dl ol{{margin:10px 0 0;padding-left:20px;color:var(--muted);font-size:.93rem}}
  @media (max-width:700px){{.dl .card{{grid-template-columns:1fr}}}}
</style>
<section class="page-hero"><div class="wrap">
  <div class="eyebrow">Downloads</div>
  <h1>Show-side software</h1>
  <p class="intro">What runs next to your show player. Your audience never downloads anything: they use the player in their browser.</p>
</div></section>
<section style="padding-top:10px"><div class="wrap dl">
  <div class="card"><div>
    <h3>FPP plugin <span class="badge ok">Available</span></h3>
    <p>Connects Falcon Player to Hepta Show Sync: timing, song uploads, playlist and show times. Python 3 standard library only; nothing to compile.</p>
    <ol><li>FPP › <b>Content Setup › Plugin Manager</b>: paste the address below into the box at the top, load it, and press <b>Install</b>.</li><li>Open <b>Content Setup › Hepta Show Sync</b> and paste your show key.</li></ol>
    <pre style="margin-top:12px"><code>https://raw.githubusercontent.com/sevanstechnology/fpp-plugin-hepta-sync/main/pluginInfo.json</code></pre>
    <div class="meta">FPP 6 and newer (Raspberry Pi, BeagleBone, Docker) · updates arrive in the Plugin Manager · <a href="https://github.com/sevanstechnology/fpp-plugin-hepta-sync">Source on GitHub</a> · <a href="{B}/docs/#fpp">Docs</a> · no Plugin Manager? <a href="{B}/downloads/fpp-plugin-hepta-sync.zip" download>download the .zip</a></div>
  </div><a class="btn p" href="https://github.com/sevanstechnology/fpp-plugin-hepta-sync">View on GitHub</a></div>

  <div class="card"><div>
    <h3>Player for your website <span class="badge ok">Available</span></h3>
    <p>One script that adds the full listener player, or the <code>HeptaSync</code> engine for your own design, to any web page.</p>
    <div class="meta">No install: link to <code>https://sevans.io/xlights/sdk/hepta-sync.js</code> · <a href="{B}/docs/#embed">Docs</a></div>
  </div><a class="btn s" href="/xlights/sdk/hepta-sync.js">View script</a></div>

  <div class="card"><div>
    <h3>xSchedule connector <span class="badge dev">In development</span></h3>
    <p>For shows run by xSchedule or xLights on Windows. Follows the show through FPP-style MultiSync, so xSchedule stays in charge.</p>
  </div><a class="btn s" href="/contact/?topic=question&amp;about=Hepta%20Show%20Sync&amp;note=Hepta%20Show%20Sync%20xSchedule%20connector">Get notified</a></div>

  <div class="card"><div>
    <h3>Light-O-Rama connector <span class="badge dev">In development</span></h3>
    <p>A small Windows app that follows LOR's show and sends the right song to phones.</p>
  </div><a class="btn s" href="/contact/?topic=question&amp;about=Hepta%20Show%20Sync&amp;note=Hepta%20Show%20Sync%20Light-O-Rama%20connector">Get notified</a></div>

  <div class="card"><div>
    <h3>Timecode bridge <span class="badge dev">In development</span></h3>
    <p>Make MTC or LTC timecode locked to the Hepta Show Sync clock, or follow your house timecode, for theaters, drones, fireworks and Bitfocus Companion setups.</p>
  </div><a class="btn s" href="/contact/?topic=question&amp;about=Hepta%20Show%20Sync&amp;note=Hepta%20Show%20Sync%20timecode">Get notified</a></div>

  <div class="card"><div>
    <h3>Screen player <span class="badge dev">Planned</span></h3>
    <p>Turns a signage box or LED wall controller into a screen that plays video in step with the show and the phones.</p>
  </div><a class="btn s" href="/contact/?topic=question&amp;about=Hepta%20Show%20Sync&amp;note=Hepta%20Show%20Sync%20screen%20player">Get notified</a></div>
</div></section>
"""

if __name__ == "__main__":
    write("", page("", "Hepta Show Sync – One show clock. Every phone.", "Your show's soundtrack on your audience's phones, locked to the lights. No FM transmitter, no speakers, no app.", HOME))
    write("how-it-works", page("how-it-works/", "How it works – Hepta Show Sync", "Clock-locked audio: how Hepta Show Sync keeps every phone in step with your show.", HOW))
    write("hear-the-sync", page("hear-the-sync/", "Hear the sync – Hepta Show Sync", "Play the demo on two devices and hear them lock together, then hear what off sounds like.", HEAR, HEAR_JS))
    write("pricing", page("pricing/", "Pricing – Hepta Show Sync", "Free for your home display. Simple yearly plans for bigger shows and businesses.", PRICING))
    write("docs", page("docs/", "Docs – Hepta Show Sync", "Set up Hepta Show Sync with Falcon Player, put the player on your site and read your audience numbers.", docs()))
    write("downloads", page("downloads/", "Downloads – Hepta Show Sync", "The FPP plugin and other show-side software for Hepta Show Sync.", DOWNLOADS))
