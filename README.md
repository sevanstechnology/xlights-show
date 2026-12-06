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

## PulseMesh setup (on the show player)

1. FPP 7+: Status/Control → MultiSync → tick **Send MultiSync Packets**; Content Setup → Plugin Manager →
   install **PulseMesh Connector**, restart fppd.
2. pulsemesh.io: register, add the display, Devices → **Local player** → Configure → **Mint a token**.
3. FPP: Content Setup → PulseMesh → paste the token → Save (status shows Connected). The first connection
   uploads your audio (allow ~20 minutes).

The free Starter plan allows 5 phones at once. Running xSchedule instead of FPP:
https://pulsemesh.io/guides/stream-xlights-audio-to-phones

Copyright Sevans Technology. Songs belong to their artists and labels.
