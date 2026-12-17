## [ADDED]
- **A Description block on every plugin page**: `plugin.json#sections` (at most 12 `{title, text, image}`) is drawn on the plugin's page in the Plugins tab and in the marketplace view: a short text, a numbered list or `**bold**` / `*italic*` / `code` words, and a captioned picture next to it. The text is plain, escaped by the page, and cleaned by the server (`_plugin_sections_clean` ↔ `plugin_sections_clean`, proven by `tests/plugin-sections-vector.json`).
- **A logo for each plugin**: `plugin.json#logo` (a small png / webp, 128 KiB at most) is the plugin's mark in the list, the marketplace cards and the page header; without one the page keeps drawing the lucide icon the plugin declares. A catalog entry carries it as `logo` and serves it through `marketplace_image&n=logo`.
- **Captions and up to twelve pictures**: an entry of `plugin.json#images` can be `{path, caption}` as well as a plain path, and a plugin may ship twelve instead of five. The first picture is still the cover of its marketplace card; the others, with their captions, fill the Description block or its gallery.

## [CHANGED]
- **The plugin page opens with its Description**: the 16:9 cover of the header is replaced by the logo, and the pictures move into the Description block, under the short text, instead of a strip of thumbnails further down.
