---
phase: 224
slug: content-pages
status: draft
created: 2026-12-19
source: written by the plan-phase session from 224-CONTEXT.md and the shipped components (no separate ui-phase run; the plan-phase UI gate's default path was to have a UI contract, and this file is it)
---

# Phase 224 — UI Design Contract

Everything reuses the shipped design system: Tailwind + DaisyUI tokens, `MainContent`, `HeroEmoji`, `PosterImage`, `HeadingGroup`, `Button`, `Input`, `ImageSlot`. No new colours, fonts or spacing tokens.

## Page hero (`PageHero`, about / info / privacy / intro / results)

Rendered inside `MainContent`'s `hero` snippet; `PageHero` is itself the `<figure>` (it replaces the pages' own `<figure role="presentation">` wrapper).

| `hero` (resolved) | Renders |
|-------------------|---------|
| absent or `{ type: 'emoji' }` | `HeroEmoji emoji={t(<page emoji key>)}` (unchanged look) |
| `{ type: 'image', image }` | `PosterImage src={image.url} srcDark={image.urlDark} alt={image.alt}`; empty alt makes it decorative |
| `{ type: 'video', video }` | nothing in the figure; the page calls `video.load(video)` so the layout player above `MainContent` shows it with captions and the transcript toggle |
| `{ type: 'none' }` | nothing; the `hero` snippet is not passed, so `MainContent` keeps no empty hero space |

Emoji keys: `dynamic.about.heroEmoji`, `dynamic.info.heroEmoji`, `dynamic.privacy.heroEmoji`, `dynamic.intro.heroEmoji`, `dynamic.results.heroEmoji`. Test ids: `voter-<page>-hero` on the `PageHero` figure (`voter-about-hero`, `voter-info-hero`, `voter-privacy-hero`, `voter-intro-hero`, `voter-results-hero`), with `data-hero-type="emoji|image|video|none"`.

## Body text (Markdown)

- Rendered by a base `Markdown` component (`lib/components/markdown/`): `<div>{@html renderMarkdown(text)}</div>` with no class of its own, so each page keeps its current look (the global `a` styles of `app.css` apply). `class` and `data-testid` pass through; a caller may pass the existing `.prose` class (`app.css:362`) but the five pages do not, so nothing shifts.
- Allowed output: `h2`-`h4`, `p`, `ul`, `ol`, `li`, `a` (every one `rel="noopener noreferrer"`; absolute http(s) links also `target="_blank"`), `strong`, `em`, `b`, `i`, `br`, `blockquote`. Raw HTML in a text is allowed and limited to the same elements (Kalle's verdict, 2026-12-19); a Markdown `#` heading renders as `h2` (levels shift down one, clamped at `h4`); an image in Markdown shows its alt text.
- Existing test ids keep their elements: `voter-about-content`, `voter-about-organization-matching`, `voter-info-content`, `voter-privacy-content`, `voter-results-ingress`.
- Results ingress stays centred (`mb-xl text-center`); its Markdown paragraphs inherit the centring. The browse ingress's `questionsLink` becomes a Markdown link to the Questions route.
- Intro ingress keeps `text-center` and stays above the steps list; the steps list renders when `intro.showSteps` is true (default).

## About page

Order: hero → heading group → `voter-about-content` (Markdown) → organization-matching section (only when `matching.organizationMatching !== 'none'` and `about.showOrganizationMatching`) → source link (only when `appVersion.source` and `about.showSource`) → Return home.

## Info page

Hero → `voter-info-content` (Markdown) → election list (unchanged), each election's date line only when it has a date and `info.showElectionDate`.

## Privacy page

Hero → `voter-privacy-content`: the project's `dynamic.privacy.content` (Markdown) first, then the generated sections unchanged (analytics, cookies, `DataConsent`). `privacy.cookies.content` keeps `sanitizeHtml` (app text, not project content).

## Intro page

Hero (a video hero plays in the layout player) → ingress (Markdown) → `IntroSteps` always shown → Continue.

## Results (election-tab layout)

Hero (`emoji`, `image`, `video` or `none`; a video plays in the layout player above the content, keeps playing on election and entity tab switches, pauses but stays shown when the entity drawer opens, and is hidden on leaving results) → ingress (Markdown) → multiple-elections line → election picker → list. Nothing in any `(located)` `load` changes.

## Branding editor: Content pages group

- New `<section aria-labelledby={headingId('pages')} data-testid="branding-pages">` after Images and before Partner logos, same group head as the other groups (title, default/custom status, Reset behind a dialog).
- Keys under the `adminApp.branding.pages` object of `adminApp.branding.json`, mirroring `images`: `title` (en "Content pages"), `current.default` / `current.custom` (en "The pages use their default heroes." / "Some pages use custom heroes."), `reset` (en "Reset page heroes to default"), `resetConfirm` (en "Reset every page's hero to its default? Uploaded hero images are deleted, and heroes set by import are removed too."), `resetConfirmLabel` (en "Reset page heroes"), `slots.<slot>` and `slots.<slot>Info` for the five slots (en names "About page hero", "Election information page hero", "Privacy page hero", "Introduction page hero", "Results page hero"; info "Shown at the top of the … page. PNG, JPEG or WebP."); intro line `pages.intro` (en "Hero images of the About, Election information, Privacy, Introduction and Results pages. Texts are set with translation overrides.").
- Five `ImageSlot`s, in this order: About (`aboutHero`), Election information (`infoHero`), Privacy (`privacyHero`), Introduction (`introHero`), Results (`resultsHero`). Each is a poster-type slot: light and dark `Input type="image"`, multilingual alt (`text-multilingual`), Save, Remove light / Remove dark with confirmation, the size line from the poster rule.
- When the page's stored hero is not an image, the slot shows a `text-secondary text-sm` note above its inputs: `adminApp.branding.pages.heroType` (en "This page's hero is currently set to {type} by import. Saving an image replaces it."), `{type}` one of `adminApp.branding.pages.heroTypes.emoji|video|none` (en "the emoji", "a video", "no hero").
- Status notices under `adminApp.branding.notices`: `pageHeroSaved` (en "{slot} saved."), `pageHeroRemoved` (en "{slot} removed."), `resetPages` (en "Content page hero images reset to default.").
- All new strings in the 7 catalogues (en, fi, sv, da, et, fr, lb).

## Accessibility

- Hero image alt is the localized alt or empty (decorative); the figure keeps `role="presentation"` only for emoji and empty-alt images, and drops it for an image with alt text so the alt is exposed.
- Markdown links get the app's default focus style; no new interactive pattern.
- Editor slots inherit `ImageSlot`'s labelled inputs, described Save and confirmation dialogs; the new note is plain text before the inputs.
