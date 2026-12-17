# App customization

App customization is the publisher's own content, as opposed to settings that change how the app works:

- the publisher's name and logo
- the front-page poster images of the voter app and the Contestant app
- the project's branding: its colour theme, font and favicon
- translation overrides
- the frequently asked questions shown in the Contestant app

## Where it is stored

Each project's customization is one JSON value in the `customization` column of its `app_settings` row (defined in [`106-app-settings.sql`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/schema/106-app-settings.sql)). The column defaults to an empty object, and every field in it is optional.

The stored shape is `StoredCustomizationSchema` in [`storedCustomization.schema.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/data/schemas/storedCustomization.schema.ts):

- `publisherName`: a localized string, an object keyed by locale.
- `publisherLogo`, `poster`, `contestantPoster`: images, stored as paths in the `public-assets` storage bucket. The posters' alt text is a localized string; see [Poster alt text](#poster-alt-text).
- `translationOverrides`: an object from translation key to localized string.
- `contestantAppFAQ`: a list of `{ question, answer }` entries, each a localized string.
- `theme`, `font`, `favicon`: the project's branding, described in [Branding](#branding).

## How the app reads it

The Supabase data provider reads the column for the configured project, validates it against the schema and keeps only the members that pass. It then picks each localized string in the current locale and turns each image path into a public URL in the `public-assets` bucket. The result has the frontend type `AppCustomization` ([`appCustomization.type.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contexts/app/appCustomization.type.ts)).

The root layout loads the customization before anything else, because its translation overrides replace the matching built-in translations. [Translations and overrides](/developers-guide/localization/translations-and-overrides) covers the overrides.

## Editing it

### The branding editor

The project's branding, its colours, font and images, is edited in the Admin App at `/admin/branding` (Branding in the navigation). Every holder of `project.edit_app_settings` may save it: global, account and project admins, and project editors. The page's actions check the permission, and so do row-level security on `app_settings` and the Storage policies of the branding folder, so a direct write by anyone else is refused too.

- **Groups.** Colours, Font and Images save separately. A save replaces only its group's members and keeps every other member of the customization. A saved change is live on the voters' next page load.
- **Contrast.** The Colours group checks every contrast pair of the light and dark schemes as you type, and Save is refused while a pair fails.
- **Reset to default.** Each group can be reset, which removes its members, so the static branding applies again, and deletes its files.
- **Uploads.** A file's type is decided by its content, never by its name or the type the browser claims.

  | Slot                                | Types                           | Largest file                     |
  | ----------------------------------- | ------------------------------- | -------------------------------- |
  | Logo (`publisherLogo`)              | PNG, JPEG, WebP; SVG            | 2 MiB; SVG 256 KiB               |
  | Favicon                             | PNG, JPEG, WebP; SVG            | 512 KiB; SVG 64 KiB              |
  | Front page and Contestant App poster | PNG, JPEG, WebP                | 5 MiB                            |
  | Font                                | woff2, up to four faces         | 2 MiB each                       |

  An SVG is sanitised before it is stored: scripts and event handlers are stripped, and an SVG that refers to anything outside itself is refused.
- **Replaced files.** A file that a save or a reset leaves unreferenced is deleted from Storage once the write lands.
- **An invalid stored member.** If a member outside the group being saved fails validation, for example a theme written directly that fails contrast, the save is refused and the page names that member. Fix or reset its group first, so that a save never writes an invalid customization.
- **Poster alt.** Each poster's alt text is entered per locale; see [Poster alt text](#poster-alt-text).

Two saves of the same project do not overwrite each other: a save made on a stale page is refused, and the page reloads the current values.

### Other routes

The rest of the customization, and branding when the Admin App is not used, is written to the `customization` column of the project's `app_settings` row directly, for example in Supabase Studio, or in an `app_settings` row loaded through [data import](/developers-guide/backend/data-import-and-deletion). Upload the images to the `public-assets` bucket and store their paths. Such a write is not validated on the way in; run the value through `validateStoredCustomization` first (see [Validation on write and on read](#validation-on-write-and-on-read)). For test and demo data, a [dev-seed](/developers-guide/development/seed-data) template can declare a `customization` with its branding files, which the writer uploads, validates and writes.

## Branding

A project can carry its own colour theme, font, favicon and logo and poster variants for the dark colour scheme. They replace the build-time branding of [Static settings](/developers-guide/configuration/static-settings) for that project only, at run time, with no rebuild.

### The stored members

- `theme`: the colour inputs of the `light` and, optionally, the `dark` scheme, in the same shape as `colors` in the static settings. Each scheme gives `primary`, `secondary`, `accent`, `neutral`, `base-100` and `warning` as six-digit hex colours, an optional `tint` and optional `overrides` of any derived colour. Without `dark`, the dark scheme is derived from `light`. `deriveTheme` derives the full palette and checks its contrast, exactly as it does for the build-time palette; see [Styling](/developers-guide/frontend/styling#colors).
- `font`: one of two sources, never both.
  - `source: 'upload'`: woff2 files uploaded to Storage, with the `family` name, a `style` of `sans` or `serif` (which picks the local fallback face), the `faces` and the `metrics` of the regular face. The faces must cover the normal style at weights 400 and 700, either as two static faces or as one variable face whose weight range covers 400-700. Italic faces are optional, and no two faces may serve the same weight and style. The metrics size a local fallback face, so text keeps its width and line height while the font loads.
  - `source: 'stylesheet'`: an `https:` stylesheet URL, with the `family` name the stylesheet declares and its `style`. See [Fonts from a stylesheet](#fonts-from-a-stylesheet) before choosing this.
- `favicon`, `publisherLogo`, `poster`, `contestantPoster`: images, each with an optional `pathDark` variant for the dark scheme. Without a dark variant the light file serves both schemes.

The files of a project's branding live in the `public-assets` bucket under `<project id>/project/branding/<file uuid>.<ext>`. A font path must have exactly this shape, because it is written into the page's CSS. Every upload gets a fresh name and is served with `Cache-Control: max-age=31536000, immutable`, so a changed file is a new path, never a changed object. The branding editor deletes the files it replaces; after a direct write, remove the old objects yourself.

### Validation on write and on read

A writer, the branding editor among them, refuses a customization that is invalid with `validateStoredCustomization` from `@openvaa/app-shared`. It checks the schema and also derives the theme, so a palette that fails a contrast pair is refused up front, with an error that names each refused path and, for a palette, the scheme, the pair and the ratio. The dev-seed writer validates every template's customization this way before it writes anything.

`bulk_import` and a direct write to the column (Supabase Studio, the REST API) do not run this check. The read side covers them: the data provider keeps each member that passes the schema and ignores each one that does not, member by member, and a theme that parses but fails contrast is dropped alone. A dropped theme leaves the static theme in place and is logged once as an error, naming the failing pairs but no colour value. The page never breaks on a stored brand.

### How it reaches the page

The data provider derives the theme, resolves the font's and the images' storage paths to public URLs and computes the fallback face. The root layout puts the result into the page head, so the first server-rendered paint is branded in both colour schemes, with no JavaScript:

- an inline `<style id="project-theme">` that sets the palette's CSS variables for both schemes through the same variable map the build uses (`THEME_VARIABLES`), and `--font-base`; for an uploaded font, one `@font-face` per face, the fallback face and a preload of the regular face;
- the `theme-color` meta tags, one per scheme, which follow the colour of the header bar (`header.background` in the app settings);
- the favicon links, the dark one with `media="(prefers-color-scheme: dark)"`.

The logo and the posters are `<picture>` elements with a `<source>` for the dark scheme, so the browser, not JavaScript, chooses the light or dark file. Safari ignores `media` on favicon links and shows the light favicon in both schemes.

### Poster alt text

The `alt` of `poster` and `contestantPoster` is a localized string, an object keyed by locale, such as `{ "en": "Candidates at the debate", "fi": "Ehdokkaat vaalitentissä" }`. The page shows the text of the current locale, falling back to the default locale and then to any locale that has a text. A poster with no `alt`, or with no text in any locale, is decorative: its image gets an empty `alt` and screen readers skip it. Give a poster an `alt` when it carries content a reader needs, such as text in the image.

A plain string is refused as a poster's `alt`. `validateStoredCustomization` names `poster.alt` (or `contestantPoster.alt`) in its error, and the read side drops that poster alone and keeps the rest of the customization. The other images, the logo and the favicon, keep a plain string `alt`.

### Branded account mail

The sign-in and recovery mails of the `account-access` Edge Function carry the project's branding: the light logo at the top and the link as a button in the light scheme's `primary`, with the text colour the theme derives for it. Only a raster logo (PNG, JPEG or WebP) is shown, because several mail clients do not render a linked SVG; a project whose light logo is an SVG, or that has none, gets its app name in bold text instead. A button colour whose text would fall below 4.5:1 is dropped, and the mail keeps its default button. The logo is linked by its public Storage URL on `PUBLIC_ASSETS_URL`, a function secret described in [Deployment](/developers-guide/deployment#branding-uploads-and-the-mailed-logo).

### Fonts from a stylesheet

A stylesheet font is a request to a third-party host. Every visitor's browser fetches the stylesheet, and usually the font files it names, from that host, which sees the visitor's IP address and the page that asked. Under the GDPR that is a transfer of personal data to a third party, which the publisher must be able to justify and disclose. Uploaded fonts are served by the project's own Supabase Storage and send nothing to anyone else, so they are the recommended, privacy-preserving default. Choose `stylesheet` only as an explicit opt-in.

### Before the project opens

While a project is closed to voters, an anonymous visitor (on the Contestant app's and the Admin app's sign-in pages, and on the maintenance page) reads no settings row. The `get_public_app_settings` function answers the branding subset instead: `theme`, `font`, `favicon`, `publisherLogo` and `publisherName`. The posters and every other member reach visitors only once the project opens.

### Hosting checks

- **Storage CORS.** An uploaded font is a cross-origin request from the app to Supabase Storage, and browsers refuse a font without CORS headers. Local Supabase answers with `Access-Control-Allow-Origin: *`. After deploying, upload a font and check that the hosted Storage does too:

  ```bash
  # Replace <ref>, <project> and <file>.
  curl -sI -H 'Origin: https://example.org' \
    'https://<ref>.supabase.co/storage/v1/object/public/public-assets/<project>/project/branding/<file>.woff2' \
    | grep -iE '^(HTTP|access-control-allow-origin|content-type|cache-control)'
  # Expect: 200, access-control-allow-origin: * (or the requesting origin), content-type: font/woff2,
  # cache-control: max-age=31536000, immutable
  ```

  If the header is missing, the fallback face renders instead of the font.

- **Content-Security-Policy.** The app sends no Content-Security-Policy today. A policy added later must allow the inline `#project-theme` style with a hash or a nonce, must allow fonts and images from the Storage origin, and, for a stylesheet font, must allow its host in `style-src` and `font-src`.

## Adding a customization option

1. Add the field to `StoredCustomizationSchema` in `@openvaa/app-shared`.
2. Add the field to `AppCustomization` in the frontend.
3. Derive the application value from the stored one in the Supabase data provider's `_getAppCustomization` (for example, localize a string or turn a path into a URL).
