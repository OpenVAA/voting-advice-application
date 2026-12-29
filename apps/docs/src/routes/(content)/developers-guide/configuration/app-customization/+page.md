# App customization

App customization is the publisher's own content, as opposed to settings that change how the app works:

- the publisher's name and logo
- the poster images of the Voter App's front page and of the Contestant App's and the Admin App's sign-in pages
- the image a link preview shows, and the partner logos of the Voter App's front page and the two sign-in pages
- the heroes of the Voter App's content pages: About, election information, Privacy, intro and results
- the project's branding: its colour theme, font and favicon
- translation overrides
- the frequently asked questions shown in the Contestant App

## Where it is stored

Each project's customization is one JSON value in the `customization` column of its `app_settings` row (defined in [`106-app-settings.sql`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/schema/106-app-settings.sql)). The column defaults to an empty object, and every field in it is optional.

The stored shape is `StoredCustomizationSchema` in [`storedCustomization.schema.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/data/schemas/storedCustomization.schema.ts):

- `publisherName`: a localized string, an object keyed by locale.
- `publisherLogo`, `poster`, `contestantPoster`, `adminPoster`, `shareImage`: images, stored as paths in the `public-assets` storage bucket. `publisherLogo` is the project's logo, shown in the app's header; without it the OpenVAA logo is shown. Each may have a replacement image for any locale; see [Per-locale images](#per-locale-images). The alt text of the posters and of the link preview image is a localized string; see [Poster alt text](#poster-alt-text).
- `partnerLogos`: the partner logos of the Voter App's front page and of the Contestant App's and the Admin App's sign-in pages, in display order; see [Partner logos](#partner-logos).
- `pages`: the hero of each content page; see [Content pages](#content-pages).
- `translationOverrides`: an object from translation key to localized string.
- `contestantAppFAQ`: a list of `{ question, answer }` entries, each a localized string.
- `theme`, `font`, `favicon`: the project's branding, described in [Branding](#branding).

## How the app reads it

The Supabase data provider reads the column for the configured project, validates it against the schema and keeps only the members that pass. It then picks each localized string in the current locale and turns each image path into a public URL in the `public-assets` bucket. The result has the frontend type `AppCustomization` ([`appCustomization.type.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contexts/app/appCustomization.type.ts)).

An anonymous visitor cannot read the settings row of a project that is closed for voters. For a caller who can read no row, the provider reads the branding members alone, through the database function `get_public_app_settings`, so the Contestant App's sign-in and registration pages carry the project's branding while the project is closed; see [Before the project opens](#before-the-project-opens).

The root layout loads the customization before anything else, because its translation overrides replace the matching built-in translations. [Translations and overrides](/developers-guide/localization/translations-and-overrides) covers the overrides.

Every message is overridable per project through `customization.translationOverrides`: the app looks a message up in the project's overrides first and in the built-in translations second, and the deployment's own message layer only changes the built-in translations. A `dynamic.` text the project has written in only some of its languages is shown in the others too, instead of the built-in one ([Runtime overrides](/developers-guide/localization/translations-and-overrides#runtime-overrides)). The account mails sent for a project read their texts from the same place: the sign-in, recovery and address-confirmation links that `account-access` sends, and the links an administrator sends, the address-change notice and the decision notice that `contestant-admin` sends. They take the app name (`dynamic.appName`) and every override whose key starts with `accountAccess.` from the project's `translationOverrides`, through the database function `account_access_mail_settings`.

## Editing it

### The branding editor

The project's branding, its colours, font and images, is edited in the Admin App at `/admin/branding`, or `/admin/<project id>/branding` on the [central host](/developers-guide/configuration/environmental-variables#project-resolution) of a deployment in `host` mode (Branding in the navigation). Every holder of `project.edit_app_settings` may save it: global, account and project admins, and project editors. The page's actions check the permission, and so do row-level security on `app_settings` and the Storage policies of the branding folder, so a direct write by anyone else is refused too.

- **Groups.** Colours, Font, Images, Partner logos and Content pages save separately. A save replaces only its group's members and keeps every other member of the customization. A saved change is live on the voters' next page load.
- **Contrast.** The Colours group checks every contrast pair of the light and dark schemes each time a colour is changed, and Save is refused while a pair fails.
- **Reset to default.** Each group can be reset, which removes its members, so the defaults apply again (the static colours and font, the OpenVAA logo, the app's own images), and deletes its files.
- **Uploads.** A file's type is decided by its content, never by its name or the type the browser claims.

  | Slot                                               | Types                   | Largest file         |
  | -------------------------------------------------- | ----------------------- | -------------------- |
  | Logo (`publisherLogo`)                             | PNG, JPEG, WebP; SVG    | 2 MiB; SVG 256 KiB   |
  | Favicon                                            | PNG, JPEG, WebP; SVG    | 512 KiB; SVG 64 KiB  |
  | Front page, Contestant App and Admin App poster    | PNG, JPEG, WebP         | 5 MiB                |
  | Link preview image (`shareImage`)                  | PNG, JPEG               | 2 MiB                |
  | Partner logo (each light, dark and language image) | PNG, JPEG, WebP; SVG    | 512 KiB; SVG 128 KiB |
  | Content page hero image                            | PNG, JPEG, WebP         | 5 MiB                |
  | Font                                               | woff2, up to four faces | 2 MiB each           |

  A replacement image for a locale takes the types and the limits of its slot. Save large replacement images a few at a time: one save may not exceed the server's `BODY_SIZE_LIMIT`.

  The link preview image takes no WebP, because several services that draw link previews do not show it. 1200 × 630 pixels is the recommended size.

  An SVG is sanitised before it is stored: scripts and event handlers are stripped, and an SVG that refers to anything outside itself is refused.

- **Replaced files.** A file that a save or a reset leaves unreferenced is deleted from Storage once the write lands.
- **An invalid stored member.** If a member outside the group being saved fails validation, for example a theme written directly that fails contrast, the save is refused and the page names that member. Fix or reset its group first, so that a save never writes an invalid customization.
- **Locales.** The editor's per-locale alt texts and images are those of the locales the project offers. What is stored for any other locale is kept when an alt text or an image is saved.
- **Images per locale.** The logo, the posters, the link preview image and the content pages' hero images each take a light and a dark replacement for any locale, removed one by one; removing the slot's light image removes its replacements with it. The favicon has none. See [Per-locale images](#per-locale-images).
- **Poster alt.** The alt text of each poster and of the link preview image is entered per locale; see [Poster alt text](#poster-alt-text).
- **Partner logos.** Up to 12 entries, each added, edited, moved up or down and removed on its own, with a light image, an optional dark one, a replacement image for any language, alt text per locale and an optional link. Removing an entry or one of its images deletes the files. See [Partner logos](#partner-logos).
- **Content pages.** One hero image slot for each of the About, election information, Privacy, intro and results pages, with a dark image, replacement images per locale and alt text per locale. A page whose hero was set by import to a video, an emoji or no hero says so, and saving an image replaces it. Videos and the page texts are not edited here; see [Content pages](#content-pages).

Two saves of the same project do not overwrite each other: a save made on a stale page is refused, and the page reloads the current values.

### Other routes

The Admin App's [Texts](/developers-guide/admin-app#texts) page edits the translation overrides. The rest of the customization, and branding when the Admin App is not used, is written to the `customization` column of the project's `app_settings` row directly, for example in Supabase Studio, or in an `app_settings` row loaded through [data import](/developers-guide/backend/data-import-and-deletion). Upload the images to the `public-assets` bucket and store their paths. The database refuses a member of another shape, but does not check the rules that are code, such as a theme's contrast; run the value through `validateStoredCustomization` first (see [Validation on write and on read](#validation-on-write-and-on-read)). For test and demo data, a [dev-seed](/developers-guide/development/seed-data) template can declare a `customization` with its branding files, which the writer uploads, validates and writes.

## Branding

A project can carry its own colour theme, font, favicon and logo and poster variants for the dark colour scheme. The theme and the font replace the build-time ones of [Static settings](/developers-guide/configuration/static-settings), and the images the app's own, for that project only, at run time, with no rebuild.

### The stored members

- `theme`: the colour inputs of the `light` and, optionally, the `dark` scheme, in the same shape as `colors` in the static settings. Each scheme gives `primary`, `secondary`, `accent`, `neutral`, `base-100` and `warning` as six-digit hex colours, an optional `tint` and optional `overrides` of any derived colour. Without `dark`, the dark scheme is derived from `light`. `deriveTheme` derives the full palette and checks its contrast, exactly as it does for the build-time palette; see [Styling](/developers-guide/frontend/styling#colors).
- `font`: one of two sources, never both.
  - `source: 'upload'`: woff2 files uploaded to Storage, with the `family` name, a `style` of `sans` or `serif` (which picks the local fallback face), the `faces` and the `metrics` of the regular face. The faces must cover the normal style at weights 400 and 700, either as two static faces or as one variable face whose weight range covers 400-700. Italic faces are optional, and no two faces may serve the same weight and style. The metrics size a local fallback face, so text keeps its width and line height while the font loads.
  - `source: 'stylesheet'`: an `https:` stylesheet URL, with the `family` name the stylesheet declares and its `style`. See [Fonts from a stylesheet](#fonts-from-a-stylesheet) before choosing this.
- `favicon`, `publisherLogo`, `poster`, `contestantPoster`, `adminPoster`, `shareImage`: images, each with an optional `pathDark` variant for the dark scheme. Without a dark variant the light file serves both schemes. The `poster` is the Voter App's front page image, `contestantPoster` the Contestant App's sign-in page image and `adminPoster` the Admin App's sign-in page image; without one, the page shows the app's default image. All but the favicon may have replacement images per locale; see [Per-locale images](#per-locale-images). `shareImage` is the image of a link preview, which uses only its light file; see [Link previews](#link-previews).
- `partnerLogos`: a list of at most 12 partner logos; see [Partner logos](#partner-logos).

The files of a project's branding live in the `public-assets` bucket under `<project id>/project/branding/<file uuid>.<ext>`. A font path must have exactly this shape, because it is written into the page's CSS. Every upload gets a fresh name and is served with `Cache-Control: max-age=31536000, immutable`, so a changed file is a new path, never a changed object. The branding editor deletes the files it replaces; after a direct write, remove the old objects yourself.

### Validation on write and on read

A writer, the branding editor among them, refuses a customization that is invalid with `validateStoredCustomization` from `@openvaa/app-shared`. It checks the schema and also derives the theme, so a palette that fails a contrast pair is refused up front, with an error that names each refused path and, for a palette, the scheme, the pair and the ratio. The dev-seed writer validates every template's customization this way before it writes anything.

The database holds every write, `bulk_import` and a direct write to the column (Supabase Studio, the REST API) among them, to the schema: a member that is added or changed to another shape is refused by name (see [Editing the stored settings](/developers-guide/configuration/app-settings#editing-the-stored-settings)). The rules that are code are not part of that check: a theme's contrast, a font's set of faces, the uniqueness of partner logo ids, and a video's rules on captions and `noSpeech`. The read side covers what is left, and what was stored before: the data provider keeps each member that passes the schema and ignores each one that does not, member by member, and a theme that parses but fails contrast is dropped alone. A dropped theme leaves the static theme in place and is logged once as an error, naming the failing pairs but no colour value. The page never breaks on a stored brand.

### How it reaches the page

The data provider derives the theme, resolves the font's and the images' storage paths to public URLs and computes the fallback face. The root layout puts the result into the page head, so the first server-rendered paint is branded in both colour schemes, with no JavaScript:

- an inline `<style id="project-theme">` that sets the palette's CSS variables for both schemes through the same variable map the build uses (`THEME_VARIABLES`), on the page and on any element with a `data-theme` of its own, and `--font-base`; for an uploaded font, one `@font-face` per face, the fallback face and a preload of the regular face;
- the `theme-color` meta tags, one per scheme, which follow the colour of the header bar (`header.background` in the app settings);
- the favicon links, the dark one with `media="(prefers-color-scheme: dark)"`.

The logo and the posters are `<picture>` elements with a `<source>` for the dark scheme, so the browser, not JavaScript, chooses the light or dark file. Safari ignores `media` on favicon links and shows the light favicon in both schemes.

### Per-locale images

`publisherLogo`, `poster`, `contestantPoster`, `adminPoster` and `shareImage`, each entry of `partnerLogos` and the image hero of a [content page](#content-pages) take an optional `byLocale` record of replacement images keyed by locale, for an image whose lettering differs by language. The favicon has none. Each entry is `StoredLocaleImageSchema` from [`storedImage.schema.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/data/schemas/storedImage.schema.ts): `{ path, pathDark?, width?, height?, focalPoint? }`, strict, with no `alt`.

`pickLocaleImage(image, locale)` from `@openvaa/app-shared` picks the files a locale shows: the locale's `byLocale` entry, when there is one, replaces the light and dark files, the size and the focal point together; otherwise the default image's own are used. An entry without `pathDark` therefore shows its light file in both schemes. The alt text is resolved separately, from the image's own `alt`, in the current locale with the default locale as fallback, exactly as for a [poster](#poster-alt-text).

### Poster alt text

The `alt` of `poster`, `contestantPoster`, `adminPoster` and `shareImage` is a localized string, an object keyed by locale, such as `{ "en": "Candidates at the debate", "fi": "Ehdokkaat vaalitentissä" }`. The page shows the text of the current locale, falling back to the default locale and then to any locale that has a text. A poster with no `alt`, or with no text in any locale, is decorative: its image gets an empty `alt` and screen readers skip it. Give a poster an `alt` when it carries content a reader needs, such as text in the image.

A plain string is refused as a poster's `alt`. `validateStoredCustomization` names `poster.alt` (or the `alt` of the other poster-shaped member) in its error, and the read side drops that poster alone and keeps the rest of the customization.

### Partner logos

`partnerLogos` is a list of at most 12 entries, shown in their stored order at the bottom of the Voter App's front page, of the Contestant App's sign-in page and of the Admin App's. The Admin App's sign-in page on the central host names no project and shows none. The shape is `StoredPartnerLogosSchema` in [`storedPartnerLogo.schema.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/data/schemas/storedPartnerLogo.schema.ts). Each entry has:

- `id`: a UUID, unique in the list.
- `path` and an optional `pathDark`: the light and dark image.
- `byLocale`: optional replacement images keyed by locale, each with its own `path` and optional `pathDark`; see [Per-locale images](#per-locale-images).
- `alt`: a localized string, shown in the current locale with the default locale as fallback. A logo with no alt text is decorative.
- `href`: an optional link, which must be an `http:` or `https:` address. A linked logo opens the page in a new tab with `rel="noopener noreferrer"`; when it has no alt text, the link is named `Partner: <host>`.

An entry that does not pass the schema, for example one whose link is a `javascript:` address, drops the whole `partnerLogos` member on the read side; the rest of the customization still applies.

### Link previews

Every Voter App page puts link-preview tags into its server-rendered head, so a link shared in a messaging app or on social media shows the project's title, description and image without running any JavaScript:

- `og:title` and `twitter:title`: the translation `dynamic.share.title`.
- `og:description`, `twitter:description` and `meta name="description"`: the translation `dynamic.share.description`.
- `og:site_name`: `dynamic.appName`; `og:type` `website`; `og:locale`: the current locale.
- `og:url`: the Voter App's front page in the current locale, never the current page, so a shared link carries no answers or selections.
- `og:image` with `og:image:alt`: the first of these that exists: the project's `shareImage`, its Voter App `poster` unless that is a WebP file, and the shipped `/images/share-default.png`. Only the shipped image, which is 1200 × 630 pixels, also gets `og:image:width` and `og:image:height`.
- `twitter:card`: `summary_large_image`.

A project changes the title and the description per locale with [translation overrides](/developers-guide/localization/translations-and-overrides) of `dynamic.share.title` and `dynamic.share.description`. The share button in the Voter App's top bar (`header.showShare` in the [app settings](/publishers-guide/app-settings#header)) shares the same texts and front-page address.

`og:url` and `og:image` are absolute addresses. Their origin is the request's. In `single` mode the production server (adapter-node) takes it from the `ORIGIN` environment variable, so set `ORIGIN` to the public address of the deployment, or previews link to the wrong host. In `host` mode it is the project's own host the page was asked on, so each project's previews link to that project.

### Branded account mail

The sign-in and recovery mails, both those of the `account-access` Edge Function and those an administrator sends through `contestant-admin`, carry the project's branding: the light logo of the mail's locale, else the default light logo, at the top and the link as a button in the light scheme's `primary`, with the text colour the theme derives for it. Only a raster logo (PNG, JPEG or WebP) is shown, because several mail clients do not render a linked SVG; a mail for which neither is a raster image gets the app name in bold text instead. When the button's text would fall below 4.5:1 on its colour, the mail shows the link as a plain text link instead of a button. The logo is linked by its public Storage URL on `ASSETS_URL`, a function secret described in [Deployment](/developers-guide/deployment#branding-uploads-and-the-mailed-logo).

### Fonts from a stylesheet

A stylesheet font is a request to a third-party host. Every visitor's browser fetches the stylesheet, and usually the font files it names, from that host, which sees the visitor's IP address and the page that asked. Under the GDPR that is a transfer of personal data to a third party, which the publisher must be able to justify and disclose. Uploaded fonts are served by the project's own Supabase Storage and send nothing to anyone else, so they are the recommended, privacy-preserving default. Choose `stylesheet` only as an explicit opt-in.

### Before the project opens

While a project is closed to voters, an anonymous visitor (on the Contestant App's and the Admin App's sign-in pages, and on the maintenance page) reads no settings row. The `get_public_app_settings` function answers the branding subset instead: `theme`, `font`, `favicon`, `publisherLogo` and `publisherName`, the four images `poster`, `contestantPoster`, `adminPoster` and `shareImage`, and `partnerLogos`, so the sign-in pages show their posters and the partner logos, and a link to the closed project still previews with its image. Translation overrides, the FAQ and every other member reach visitors only once the project opens.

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

## Content pages

The About, election information (`/info`), Privacy, intro and results pages of the Voter App each have two fixed parts a project sets: a hero at the top and the page's texts. The hero is stored in `customization.pages`; the texts stay on their translation keys (see [Page texts](#page-texts)). There is no block list: a page cannot gain, lose or reorder parts beyond these.

### The `pages` member

The shape is `StoredContentPagesSchema` in [`storedContentPages.schema.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/data/schemas/storedContentPages.schema.ts). Every level is strict, so an unknown key anywhere is refused.

| Member               | Value                                |
| -------------------- | ------------------------------------ |
| `pages.about.hero`   | The About page's hero                |
| `pages.info.hero`    | The election information page's hero |
| `pages.privacy.hero` | The Privacy page's hero              |
| `pages.intro.hero`   | The intro page's hero                |
| `pages.results.hero` | The results page's hero              |

Each hero is exactly one of four types, chosen by its `type`, the same on every page:

| `type`  | Other members                                                         | Shows                                                                                                                                        |
| ------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `emoji` | none                                                                  | The page's emoji from its translation key (`dynamic.<page>.heroEmoji`), as an absent hero does                                               |
| `image` | `image`: a poster with per-locale images and a localized `alt`        | The image, with its dark variant in the dark scheme; see [Per-locale images](#per-locale-images)                                             |
| `video` | `video`: a video in its stored form, as in a question's `custom_data` | The video in the layout's video player, with its captions and transcript; see [Video content](/developers-guide/configuration/video-content) |
| `none`  | none                                                                  | No hero                                                                                                                                      |

A page without a stored hero shows its emoji. On the results page a video hero keeps playing while the voter switches between the results' election and entity tabs, pauses when an entity's details open, and stops when the voter leaves the results.

An example with an image hero on the About page and a portrait video on the intro page:

```json
{
  "pages": {
    "about": {
      "hero": {
        "type": "image",
        "image": {
          "path": "<project id>/project/branding/about.webp",
          "pathDark": "<project id>/project/branding/about-dark.webp",
          "alt": { "en": "Our volunteers at the launch", "fi": "Vapaaehtoisemme julkistuksessa" },
          "byLocale": {
            "fi": { "path": "<project id>/project/branding/about-fi.webp" }
          }
        }
      }
    },
    "intro": {
      "hero": {
        "type": "video",
        "video": {
          "title": { "en": "How the app works", "fi": "Näin sovellus toimii" },
          "sources": ["https://example.org/videos/intro.mp4"],
          "poster": "https://example.org/videos/intro.jpg",
          "aspectRatio": 0.8,
          "captions": {
            "en": "https://example.org/videos/intro.en.vtt",
            "fi": "https://example.org/videos/intro.fi.vtt"
          },
          "transcript": { "en": "In this app you answer statements…", "fi": "Tässä sovelluksessa vastaat väittämiin…" }
        }
      }
    },
    "privacy": { "hero": { "type": "none" } }
  }
}
```

A stored hero that fails the schema drops the whole `pages` member on the read side, and the pages show their emojis; the rest of the customization still applies. The hero image files live in the `public-assets` bucket like the other branding images.

### Page texts

The texts of the content pages are translations, changed per locale with [translation overrides](/developers-guide/localization/translations-and-overrides), not members of `pages`:

| Page                 | Keys                                                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------------------------------- |
| About                | `about.content`, `about.organizationMatching.content`                                                               |
| Election information | `dynamic.info.content`                                                                                              |
| Privacy              | `dynamic.privacy.content` (the analytics, cookie and consent sections below it are generated by the app)            |
| Intro                | `dynamic.intro.ingress`                                                                                             |
| Results              | `dynamic.results.ingress.results`, and `dynamic.results.ingress.browse`, whose `{questionsLink}` is a Markdown link |

Each of these is **Markdown**. It is rendered to HTML and then sanitised to a short list of elements:

- headings, paragraphs, bulleted and numbered lists, block quotes, line breaks, bold and italic text, and links;
- a heading renders one level down, because every page has its own `h1`: `#` becomes `h2`, `##` becomes `h3`, and deeper headings stay `h4`;
- a link may point to an `http:`, `https:`, `mailto:` or `tel:` address, a path starting with `/` or a fragment; every link gets `rel="noopener noreferrer"`, and an `http(s)` link opens in a new tab;
- an image shows only its alt text, and tables are not supported.

Raw HTML in a text is allowed, but limited to the same elements: any other element is removed and its text kept, and every attribute except a link's `href` is removed. Markdown inside an HTML block is not parsed, so write a block either in Markdown or in HTML. The shipped texts are Markdown.

The hero emojis (`dynamic.<page>.heroEmoji`) and the page titles are plain translations too. The hero images are set in the Admin App's branding editor, in its Content pages group; see [The branding editor](#the-branding-editor).

## Adding a customization option

1. Add the field to `StoredCustomizationSchema` in `@openvaa/app-shared`.
2. Run `yarn workspace @openvaa/app-shared generate:stored-shape`, which writes the schema into `311-stored-shape-schemas.sql` for the database, and append a migration that replaces the function it changed. A unit test fails until the file is regenerated, and `yarn check:schema-equivalence` until the migration is there. Without them the database refuses the new field.
3. Add the field to `AppCustomization` in the frontend.
4. Derive the application value from the stored one in the Supabase data provider's `_getAppCustomization` (for example, localize a string or turn a path into a URL).
