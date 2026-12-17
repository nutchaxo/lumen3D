# Changelog 1.98.1

## [FIXED]
- **No empty band below the footer**: the colour-vision filters were injected at the end of every public page as an `<svg>` without a size, which a browser draws 300 × 150 px; its zero-size container did not clip it, so every page could be scrolled 150 px past its footer into an empty area. The container now clips its content and sits at the top of the page, and the `<svg>` is 0 × 0; the filters work as before.
