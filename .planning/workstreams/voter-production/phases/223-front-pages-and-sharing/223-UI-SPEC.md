---
phase: 223
slug: front-pages-and-sharing
status: draft
created: 2026-12-18
source: written by the plan-phase session from 223-CONTEXT.md and the shipped components (no separate ui-phase run; the plan-phase UI gate's recommended path was to have a UI contract, and this file is it)
---

# Phase 223 — UI Design Contract

Everything here reuses the shipped design system: Tailwind + DaisyUI tokens, `MainContent`, `PosterImage`, `Button`, `Input`, `HeadingGroup`, the project theme from `ProjectTheme`. No new colours, fonts or spacing tokens.

## Voter front page (`(voters)/+page.svelte`)

Order inside `MainContent` (unchanged parts in italics):

1. *Hero: `PosterImage` poster pair (`poster`, fallback `/images/hero.png`), alt per locale.*
2. *Title: `dynamic.appName`.*
3. *Start button `voter-home-start` (`variant="main"`). Its href: `Intro`, or with `frontPage.skipIntro` the route `/intro`'s Continue would take.*
4. *Ingress paragraph `dynamic.frontPage.ingress`.*
5. **Steps list** (only with `frontPage.showSteps`, only after hydration): the same `IntroSteps` as `/intro`, `ol.list-circled w-fit mx-auto mt-lg`, `data-testid="voter-home-steps"`; wording `dynamic.intro.list.*`.
6. *Info and About ghost links (`voter-home-info-link`, `voter-home-about-link`).*
7. *Survey banner (setting).*
8. **Partner logo strip** (only when `partnerLogos` has entries): `PartnerLogoStrip`, `data-testid="voter-home-partner-logos"`.
9. *Footer.*

### Partner logo strip
- `<ul>` with `aria-label={t('dynamic.frontPage.partnerLogos')}` (en "Partners"), `flex flex-wrap items-center justify-center gap-lg mt-xl w-full max-w-xl`, `list-none p-0`.
- Each `<li>`: image box `h-12 sm:h-16 max-w-[10rem]`, image `h-full w-auto object-contain`. Light and dark files by `<picture><source media="(prefers-color-scheme: dark)" srcset=dark><img src=light alt=alt></picture>`.
- Linked entry: `<a href target="_blank" rel="noopener noreferrer">` wrapping the image; focus ring = the app's default focus style; the accessible name is the alt; when the alt is empty the link gets `aria-label={t('dynamic.frontPage.partnerLink', { host })}` (en "Partner: {host}"), the image `alt=""`.
- Unlinked entry with empty alt: decorative (`alt=""`).
- `data-testid="voter-home-partner-logo"` on each `<li>`.
- 320 px: wraps, never overflows horizontally.

## Top bar share action (voter app only)
- `Button variant="icon" icon="share" text={t('components.share.button')}` (en "Share"), `data-testid="header-share"`, placed before Help in `VoterTopBarActions`.
- Copy fallback status: a `role="status"` (`aria-live="polite"`) element inside the action, absolutely positioned under the icon as a small toast (`bg-base-100 text-base-content rounded-md px-sm py-xs shadow text-sm`), visible while it has text, cleared after 4 s. Texts: `components.share.linkCopied` (en "Link copied"), `components.share.copyFailed` (en "The link could not be copied"). `data-testid="header-share-status"`.
- Reduced motion: no animation.

## Login pages
- Contestant: unchanged (`contestantPoster` pair, fallback `/images/hero-contestant.png`).
- Admin: `adminPoster` pair, fallback `/images/hero-admin.png`, alt per locale.
- Logo: the header `AppLogo` (all apps), no second copy in the body.

## Admin branding editor (`/admin/branding`)

### Images group
Six `ImageSlot`s in this order: logo, favicon, voter poster, contestant poster, **admin poster**, **link preview image**. Admin poster and link preview carry the multilingual alt input like the posters.
- Admin poster info (en): "Shown on the Admin App's sign-in page."
- Link preview info (en): "Shown when a link to the Voter App is shared. Recommended size 1200 × 630 pixels. PNG or JPEG only; other formats are not shown by link previews."

### Partner logos group (new `<section data-testid="branding-partner-logos">` after Images)
- h2 "Partner logos"; info line; the group-head pattern of the other groups (default/custom state, Reset behind a dialog).
- An ordered list (`<ol>`) of entries; each entry is a `<fieldset>` (`data-testid="branding-partner-logo"`) with legend "Partner logo {n}":
  - `Input type="image"` light, `Input type="image"` dark (disabled until a light image exists), the slot's size line.
  - `Input type="text-multilingual"` alt (label "Alt text"; info "Describe the logo, e.g. the partner's name. Leave empty only for a purely decorative logo.").
  - `Input type="url"` link (label "Link (optional)").
  - `<details>` "Language versions": per supported locale, `Input type="image"` light and dark replacement, each with Remove.
  - Buttons: Save (`variant="main"`), Move up, Move down (disabled at the ends, stay focusable with a reason), Remove (with confirmation).
- "Add a partner logo" opens a blank entry form at the end; disabled at 12 entries with the reason given.
- After a move, focus stays on the moved entry's same button; the status line announces "Partner logo moved".

## Copy (en, all new keys; translated in fi, sv, da, et, fr, lb)
Voter: `dynamic.share.title` ("Find your candidates"), `dynamic.share.description` ("Compare your opinions with the candidates and parties standing in the election."), `dynamic.frontPage.partnerLogos` ("Partners"), `dynamic.frontPage.partnerLink` ("Partner: {host}"), `components.share.button`, `components.share.linkCopied`, `components.share.copyFailed`.
Admin: under `adminApp.branding`: `images.slots.adminPoster(Info)`, `images.slots.shareImage(Info)`, `partnerLogos.*` (title, info, entry legend, alt, altInfo, link, languageVersions, add, addLimit, moveUp, moveDown, remove, removeConfirm, save, saved, moved, removed, reset texts).

## Accessibility
WCAG 2.1 AA: axe clean in light and dark (mount tests and E2E scans); every control keyboard-operable; status messages polite; link purpose from alt or host; no information by colour alone.
