# Branding Assets — Licensing Disclosure

**Purpose:** the assets of the branded dev-seed dataset: a project font, logos, favicons and front-page posters that a template uploads to the project's `public-assets/<project>/project/branding/` storage path. Local development and E2E testing only.

## Fonts

- `brand-400.woff2`, `brand-700.woff2` — byte copies of Inter Latin 400 and 700 (`apps/frontend/static/fonts/inter-latin-400-normal.woff2` and `inter-latin-700-normal.woff2`). Inter is © The Inter Project Authors, licensed under the SIL Open Font License 1.1; the licence text is in `OFL.txt` beside this file. The template that uploads them gives them its own family name; the font bytes are unmodified.

## Logos and favicons

- `logo.svg`, `logo-dark.svg`, `favicon.svg`, `favicon-dark.svg` — authored for this repository and covered by the repository's licence. Each carries a `data-brand-variant` attribute (`light` or `dark`) so a test can tell the variants apart.
- `logo.png` — a rendering of `logo.svg` at 48 px height, on a transparent background, for the mails that show only a raster logo. Covered by the same licence as `logo.svg`.

## Posters

- `poster.png` — a copy of `apps/frontend/static/images/hero-origins.png`.
- `poster-dark.png` — a copy of `apps/frontend/static/images/hero.png`.

Both are the frontend's own images, covered by the repository's licence. They are stored again under the project's storage path so that their URLs differ from the static `/images/hero.png` fallback.

## Front-page images

- `admin-poster.png`, `admin-poster-dark.png` — the Admin App sign-in posters, light and dark, each a flat colour with a text label.
- `contestant-poster.png` — the Contestant App sign-in poster, a flat colour with a text label, unlike `poster.png` so a wrong image is caught.
- `share.png` — the link preview image, 1200 x 630, a flat brand colour with the text "E2E Brand".
- `partner-a.svg`, `partner-a-dark.svg` — a partner logo and its dark variant, plain shapes and text with no script and no external reference; each carries its `data-brand-variant`.
- `partner-b.png`, `partner-b-fi.png` — a raster partner logo and its Finnish replacement, labelled "EN" and "FI" so the two differ.

All eight were generated for this repository (the PNGs with ImageMagick in DejaVu Sans Bold) and are covered by the repository's licence.
