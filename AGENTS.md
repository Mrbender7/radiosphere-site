# Receiver animation rules

- Render the Cast receivers' central Hiro animation as an image sprite stepped by a timer, never a `<video>`; a Chromecast decodes one media stream at a time, so a second video goes blank when audio starts.
- Keep the Hiro sprite element mounted across media loads and synchronize only play/pause with Cast events; this preserves its current frame without changing the audio loading pipeline.
- `docs/receiver.html` is a copy of `public/cast-receiver.html`; update both together.
- The Hiro sprite is a transparent (RGBA) sheet drawn straight on the page background with no opaque box behind it; bump the `?v=` query on its URL whenever the file changes, because Chromecasts cache it aggressively.

- Serve the station fallback artwork as `public/station-sphere.webp` so standalone receivers and the GitHub Pages deployment do not depend on Lovable-only asset routing.
- Keep the sidebar's uploaded logo in `public/` for portability to the project's external GitHub Pages hosting.
- Pass station logo URLs through `sanitizeStationLogo` (`src/utils/stationLogo.ts`) at ingestion and render time so broken-SSL third-party domains (e.g. `rtbfradioplayer.be`) never trigger browser/antivirus security alerts.
- Never set `ssgOptions.script` to `async` in `vite.config.ts`: an async module script runs before the pre-rendered markup is parsed once it is cached, which breaks hydration (#418/#423) and triggers reload loops.
- Never precache HTML or set a Workbox `navigateFallback`: each route has its own pre-rendered page, so navigations use NetworkFirst and only hashed code and fonts are precached.
- Call `audio.play()` inside the click handler, not from a `canplay` listener, and keep a single connection per station until playback has started (start the TimeBack Machine fetch after play).
- Never preload a station stream before the click (no hover prefetch): live streams are endless, so each preload holds a connection and Chromium then stalls the real playback request.

- Never tear down a stream that is still loading during startup (decision lives in `src/utils/streamStartup.ts`): Edge needs 10 s+ of MP3 data before `canplay`, so an early retry restarts its buffering forever; when giving up, call `audio.load()` after removing `src` to really close the connection.

- The Radio Sphere audio message (`src/components/PromoSpot.tsx`, rules in `src/utils/promoSpot.ts`) plays on the shared `globalAudio` element from a `blob:` URL, which the player's recovery logic already ignores; a second audio element would lose the media session on a locked Android screen.
- Resume after the message uses continuous delayed playback (Media Source Extensions in `StreamBufferContext`), never a finite replay blob: a replay ends with a jump to live that loses the same seconds anyway. Every failure path falls back to the live stream.
- Message recordings live in `public/audio/radiosphere-<lang>.mp3`; keep file names, test ids and class names free of ad-like words (`ad`, `promo`, `banner`, `sponsor`) so content blockers do not hide them.
- Read the current song title (`src/utils/icyTitle.ts`, `NowPlayingContext`) over a short separate connection opened after playback started and closed at the first title, never on the playback or recording connection: asking for titles there would mix title blocks into the audio the TimeBack Machine replays.
