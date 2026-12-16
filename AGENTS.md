# Receiver animation rules

- Render the Cast receivers' central Hiro animation as an image sprite stepped by a timer, never a `<video>`; a Chromecast decodes one media stream at a time, so a second video goes blank when audio starts.
- Keep the Hiro sprite element mounted across media loads and synchronize only play/pause with Cast events; this preserves its current frame without changing the audio loading pipeline.
- `docs/receiver.html` is a copy of `public/cast-receiver.html`; update both together.
- The Hiro sprite is a transparent (RGBA) sheet drawn straight on the page background with no opaque box behind it; bump the `?v=` query on its URL whenever the file changes, because Chromecasts cache it aggressively.

- Serve the station fallback artwork as `public/station-sphere.webp` so standalone receivers and the GitHub Pages deployment do not depend on Lovable-only asset routing.
- Keep the sidebar's uploaded logo in `public/` for portability to the project's external GitHub Pages hosting.
- Pass station logo URLs through `sanitizeStationLogo` (`src/utils/stationLogo.ts`) at ingestion and render time so broken-SSL third-party domains (e.g. `rtbfradioplayer.be`) never trigger browser/antivirus security alerts.
