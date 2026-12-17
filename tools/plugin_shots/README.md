# Pictures of the plugins

The pictures a plugin shows in the admin (Plugins tab, marketplace) are **real captures of
the viewer on real datasets**, annotated, plus a logo. Nothing here draws an imitation of the
interface.

- `lib.js` — Playwright helpers: `launch()` (real GPU, English UI), `openViewer(page, dataset)`.
  Point it at a running instance with `LUMEN_SHOTS_BASE` (default `http://localhost:8095`) and
  edit `DS` for the datasets you have. Use an instance that serves your own data; never commit a
  capture of a dataset that is not meant to be public.
- `annotate.py` — numbered callouts, arrows, rings and labels (one look: amber on dark).
  `Canvas(img).callout(1, target, "text", label_xy)`, `save_webp(img, path)` (≤ 500 KiB).
- `logos.js` — `node tools/plugin_shots/logos.js [id …]` writes `assets/logo.png` of each plugin:
  its lucide icon, white, on a tile coloured by placement (tools blue, channels green, shaders
  violet, studio orange).

Declare the result in `plugin.json`: `logo`, `images` (`{path, caption}`), `sections`
(`{title, text, image}`), then publish the plugin (`tools/publish_plugin.py`).
