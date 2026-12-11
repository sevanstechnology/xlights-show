# xlights-show

The Christmas light show page at **https://sevans.io/xlights/**, with **Hepta Show Sync** built in: visitors tap
*Listen on this phone* and hear the show's music in step with the lights, in the browser, no app.

| Address | What |
|---|---|
| `/xlights/` | The show page (yard sign: `sevans.io/lights` → here; old `/xlights/show/` links redirect) |
| `/xlights/dashboard/` | Show dashboard (sign in with the show key) |
| `/xlights/listen/` | Find a show: 4-character display code or shows near me |
| `/xlights/sync/` | Hepta Show Sync product pages: how it works, hear the sync (two-phone demo), pricing, docs, downloads |
| `/xlights/api/*` | Hepta Show Sync API (`src/hepta-sync.js`): clock, live timeline, songs, stats |
| `/xlights/sdk/hepta-sync.js` | The player (`<hepta-sync-player show="blossom-time">`) and `HeptaSync` engine |
| `/xlights/show/api/*` | Show info from `fpp/sevans-show-sync.sh` (schedule, playlist) |
| `/xlights/help/` | **Show Doctor + Pixel Workshop**: AI help for other people's shows (`src/doctor.js`, API at `/xlights/doctor/api/*`) |

## Hepta Show Sync

- **How it syncs:** every Cloudflare edge shares one clock. The FPP plugin and each phone measure their offset to it
  (`/xlights/api/time`). The plugin reports "at clock time T the song was at P"; phones play `P + (now − T)`,
  scheduled against their speaker's real output time, and correct drift with inaudible speed changes. Songs over
  7 minutes stream with seeking instead of being decoded whole (phones run out of memory on 25-minute mixes).
- **Show:** code `blossom-time` (`SYNC_SHOW` in `wrangler.jsonc`). The show key is the same key FPP already uses
  for `sevans-show-sync.sh`; only its SHA-256 is stored (`UPDATE_KEY_SHA256`).
- **Storage:** live timeline, stats and listener sockets in a Durable Object (`Show`, SQLite-backed, created by the
  `hepta-sync-v1` migration on deploy). Songs in the existing `SHOW_KV` namespace in 20 MB pieces (95 MB per song).
  KV's free tier allows 1,000 writes a day and 1 GB, so upload the show's playlists rather than a whole music library.
- **Demo:** `/xlights/api/show/demo` is a 32-second beat looping on the shared clock since 1 Jan 2026 (for *Hear the sync*).

### FPP plugin
Lives in its own repo, **sevanstechnology/fpp-plugin-hepta-sync**, so FPP's Plugin Manager can install and update it:
paste `https://raw.githubusercontent.com/sevanstechnology/fpp-plugin-hepta-sync/main/pluginInfo.json` into
Content Setup › Plugin Manager, install, then paste the show key in Content Setup › Hepta Show Sync.
The zip at `/xlights/sync/downloads/` is a copy for FPPs without the Plugin Manager: refresh it with
`git -C ../fpp-plugin-hepta-sync archive --format=zip --prefix=fpp-plugin-hepta-sync/ -o $PWD/public/xlights/sync/downloads/fpp-plugin-hepta-sync.zip HEAD`.

### Dashboard (`/xlights/dashboard/`)
Display (photo, details, location/radius, public, display code), Track info (titles, artists, album art,
MusicBrainz matches), Devices, Viewer stats, Usage & limits, Billing, Yard signs, Settings; light and dark.
Find-a-show page with the display code and "shows near me": `/xlights/listen/`.

Product pages are generated: edit `tools/build-sync-pages.py`, then `python3 tools/build-sync-pages.py`.

## Show Doctor (`/xlights/help/`)

Free AI help for other hobbyists, on Claude Opus 5.5 (`src/doctor.js`):
- **Pixel Mapper:** port table -> exact overlap/gap maths in the Worker, Claude explains the fix.
- **Troubleshooter:** streamed chat about xLights, FPP, WLED/controllers or Home Assistant.
- **Config Check:** `xlights_rgbeffects.xml` / `xlights_networks.xml` are summarised *in the browser* (names, sizes,
  channels, controllers; no paths or passwords) and Claude returns graded findings.
- **Pixel Workshop:** 4-step request. Quick questions are answered at once; "fit a sequence to my props" and
  "sequence a song" go in a queue. Work it with `python tools/workshop.py list | show <id> | reply <id> "..." --link <url>`
  (signs in with the show key in `XLIGHTS_SHOW_KEY`). Visitors follow their request at `/xlights/help/request/?id=...`.

Setup: `npx wrangler secret put ANTHROPIC_API_KEY`. Limits in `wrangler.jsonc`: `DOCTOR_DAILY_USD` (daily spend cap,
default $5), `DOCTOR_IP_DAILY` (AI requests per visitor per day), the `DOCTOR_RL` rate limit (8 a minute per visitor),
and `WORKSHOP_OPEN`. Optional `TURNSTILE_SECRET` turns on the "Am I human?" check. The `DoctorDesk` Durable Object
(migration `show-doctor-v1`) keeps the spend ledger and the workshop queue.

## Edit the show page

Everything lives in the `show-config` block near the top of `public/xlights/index.html`:

```json
{
  "name": "Christmas Light Show",
  "schedule": [
    { "name": "For the Kids", "start": "17:30", "end": "18:00" },
    { "name": "Christmas Songs", "start": "18:00", "end": "21:30" },
    { "name": "Lights only", "start": "21:30", "end": "22:00", "music": false }
  ],
  "season": { "first": "2026-11-28", "last": "2027-01-01" },
  "listen": { "show": "blossom-time", "fm": "" },
  "songs": [ { "title": "Last Christmas", "artist": "Wham!" } ]
}
```

- `schedule`: each block of the night, 24-hour Pacific times. `"music": false` marks a lights-only block. The top of the page shows whether the show is on, lights only, or off, and when the next show starts.
- `listen.show`: the Hepta Show Sync show code.
- `listen.fm`: an FM frequency such as `"88.3"` if you also broadcast on a radio transmitter.

## How it is hosted

This is a Cloudflare Worker named `xlights-show`. The `sevans.io` custom domain belongs
to the `sevans-io` Worker, so that Worker forwards `/xlights/show/*` here through a service binding
(`XLIGHTS_SHOW`) and passes `/xlights/*` here. Deploy this Worker **before** the matching sevans-io change.

1. Cloudflare dashboard → Workers & Pages → Create → Import a repository → `sevanstechnology/xlights-show`.
   Build command: *(empty)*. Deploy command: `npx wrangler deploy`.
2. Then merge the sevans-io change that adds the `XLIGHTS_SHOW` service binding.

Local preview: `npm install && npm run dev`, then open http://localhost:8787/xlights/. For FPP-style tests put a
test `UPDATE_KEY_SHA256=` in `.dev.vars`.

## Live show info from FPP

FPP sends the page its schedule, the songs in the scheduled playlists, and what is playing now, every minute.
FPP only calls **out** to `https://sevans.io/xlights/show/api/update`; nothing on the internet can reach FPP.
The page reads it from `/xlights/show/api/show` and falls back to the settings block when FPP has been quiet
for 6 minutes (the playlist and schedule stay; "on now" goes back to the times).

- Script: `fpp/sevans-show-sync.sh` (reads FPP's local API only; PHP, which FPP already has).
- The key: FPP sends `Authorization: Bearer <key>`; the Worker keeps only its SHA-256 (`UPDATE_KEY_SHA256`
  in `wrangler.jsonc`). The key itself is never in this repo.
- Storage: KV namespace `xlights-show` (binding `SHOW_KV`), one key `state`. Unchanged info is re-saved at
  most every 3 minutes.

Install on FPP:
1. Content Setup → File Manager → **Scripts** tab → upload `sevans-show-sync.sh` (the copy with your key in it).
2. Content Setup → **Scripts** → pick it → **Run**. It should print `200 OK` and how many songs and schedule
   blocks it sent.
3. Run it every minute: `ssh fpp@<FPP address>` (password `falcon` unless you changed it), `crontab -e`, add
   `* * * * * /home/fpp/media/scripts/sevans-show-sync.sh >/dev/null 2>&1`

Schedule names come from your FPP playlist names, and a playlist with no audio shows as "lights only".
Song titles and artists come from the MP3 tags (else the file name).

Copyright Sevans Technology. Songs belong to their artists and labels.


## Many shows

Hepta Show Sync runs any number of shows. Blossom Time (`SYNC_SHOW`) keeps its key in `UPDATE_KEY_SHA256`; every other
show is created by Sevans Account (my.sevans.io, repo sevanstechnology/sevans-io) through `/xlights/api/internal/*` and
keeps the SHA-256 of its own key, its plan and its limits in its Durable Object. Each show's listener page is
`/xlights/sync/play/?show=<show code>`; display codes and "Find shows near me" search every show (registry in SHOW_KV,
`sync-reg:*`). This Worker has no public route (`workers_dev` is off): sevans.io's Worker is the only way in.
