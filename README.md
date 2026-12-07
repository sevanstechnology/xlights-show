# xlights-show

The Christmas light show page at **https://sevans.io/xlights/**, with **Hepta Sync** built in: visitors tap
*Listen on this phone* and hear the show's music in step with the lights, in the browser, no app.

| Address | What |
|---|---|
| `/xlights/` | The show page (yard sign: `sevans.io/lights` → here; old `/xlights/show/` links redirect) |
| `/xlights/dashboard/` | Show dashboard: listeners, nightly audience, FPP status, tracks (edit titles/artists), usage. Sign in with the show key. |
| `/xlights/sync/` | Hepta Sync product pages: how it works, hear the sync (two-phone demo), pricing, docs, downloads |
| `/xlights/api/*` | Hepta Sync API (`src/hepta-sync.js`): clock, live timeline, songs, stats |
| `/xlights/sdk/hepta-sync.js` | The player (`<hepta-sync-player show="blossom-time">`) and `HeptaSync` engine |
| `/xlights/show/api/*` | Show info from `fpp/sevans-show-sync.sh` (schedule, playlist) |

## Hepta Sync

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

### FPP plugin (`fpp/fpp-plugin-hepta-sync/`)
1. Copy the folder to `/home/fpp/media/plugins/` on FPP (or download the zip from `/xlights/sync/downloads/`),
   then run `scripts/fpp_install.sh` once.
2. FPP › Content Setup › **Hepta Sync**: server `https://sevans.io/xlights`, show `blossom-time`, and paste the key
   from your copy of `sevans-show-sync.sh`. Save, then **Start / restart Hepta Sync**.
3. For the tightest timing turn on MultiSync (Multicast). Set **Timing nudge** if every phone is early or late.

After changing the plugin, rebuild the download: `cd fpp && zip -qr ../public/xlights/sync/downloads/fpp-plugin-hepta-sync.zip fpp-plugin-hepta-sync`.
Product pages are generated: edit `tools/build-sync-pages.py`, then `python3 tools/build-sync-pages.py`.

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
- `listen.show`: the Hepta Sync show code.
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
