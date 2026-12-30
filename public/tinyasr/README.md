# TinyASR runtime

Vendored from [dkaraush/tinyasr](https://github.com/dkaraush/tinyasr) (TinyASR version 10), licensed
under the Apache License 2.0 / Apache-2.0 (see [LICENSE](./LICENSE)).

- `tinyasr.wasm` — plain single-thread build (`tinyasr.wasm` from the upstream web build).
- `silero_vad.onnx.gz` — gzip-compressed Silero VAD model required by `tinyasr_load`.
- `worker.js` — single-thread adaptation of the upstream demo worker (`worker-src` in
  `web/index.html`), reduced to `init`, `load`, `start`, `audio` and `stop`.

Language packs (`*.tzf.gz`) are not vendored. The app downloads the active pack on demand from
[TelegramMessenger/TinyASR on Hugging Face](https://huggingface.co/TelegramMessenger/TinyASR).
