# xlights-show

The Christmas light show page at **https://sevans.io/xlights/show/**: a big "Listen on your phone" button
(PulseMesh), show times with an "on now" badge, the playlist, a Buy Me a Coffee link and a printable
yard sign with a QR code (`/xlights/show/sign.html`).

## Edit the show

Everything lives in the `show-config` block near the top of `public/xlights/show/index.html`:

```json
{
  "name": "Christmas Light Show",
  "schedule": [
    { "name": "For the Kids", "start": "17:30", "end": "18:00" },
    { "name": "Christmas Songs", "start": "18:00", "end": "21:30" },
    { "name": "Lights only", "start": "21:30", "end": "22:00", "music": false }
  ],
  "season": { "first": "2026-11-28", "last": "2027-01-01" },
  "listen": { "web": "https://player.pulsemesh.io", "fm": "" },
  "songs": [ { "title": "Last Christmas", "artist": "Wham!" } ]
}
```

- `schedule`: each block of the night, 24-hour Pacific times. `"music": false` marks a lights-only block. The top of the page shows whether the show is on, lights only, or off, and when the next show starts.
- `listen.web`: your display's link from the PulseMesh dashboard (plain `https://player.pulsemesh.io` works too).
- `listen.fm`: an FM frequency such as `"88.3"` if you also broadcast on a radio transmitter.

## How it is hosted

This is a static-assets-only Cloudflare Worker named `xlights-show`. The `sevans.io` custom domain belongs
to the `sevans-io` Worker, so that Worker forwards `/xlights/show/*` here through a service binding
(`XLIGHTS_SHOW`). Deploy this Worker **before** the sevans-io change that adds the binding.

1. Cloudflare dashboard → Workers & Pages → Create → Import a repository → `sevanstechnology/xlights-show`.
   Build command: *(empty)*. Deploy command: `npx wrangler deploy`.
2. Then merge the sevans-io change that adds the `XLIGHTS_SHOW` service binding.

Local preview: `npm install && npm run dev`, then open http://localhost:8787/xlights/show/.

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

## PulseMesh setup (on the show player)

1. FPP 7+: Status/Control → MultiSync → tick **Send MultiSync Packets**; Content Setup → Plugin Manager →
   install **PulseMesh Connector**, restart fppd.
2. pulsemesh.io: register, add the display, Devices → **Local player** → Configure → **Mint a token**.
3. FPP: Content Setup → PulseMesh → paste the token → Save (status shows Connected). The first connection
   uploads your audio (allow ~20 minutes).

The free Starter plan allows 5 phones at once. Running xSchedule instead of FPP:
https://pulsemesh.io/guides/stream-xlights-audio-to-phones

Copyright Sevans Technology. Songs belong to their artists and labels.
