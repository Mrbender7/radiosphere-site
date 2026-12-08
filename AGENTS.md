# Receiver animation rules

- Render the Cast receivers' central Hiro animation as an image sprite stepped by a timer, never a `<video>`; a Chromecast decodes one media stream at a time, so a second video goes blank when audio starts.
- Keep the Hiro sprite element mounted across media loads and synchronize only play/pause with Cast events; this preserves its current frame without changing the audio loading pipeline.
- `docs/receiver.html` is a copy of `public/cast-receiver.html`; update both together.
