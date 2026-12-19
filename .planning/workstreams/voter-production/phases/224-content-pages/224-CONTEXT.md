# Phase 224: Content Pages - Context

**Gathered:** 2026-12-19
**Status:** Ready for planning
**Source:** discussion with Kalle in the project thread (2026-12-19); questions prepared from the code at 7e03a2b43

<domain>
## Phase Boundary

A project tells its own story on the About, Info, Privacy, results and intro pages in every locale (PAGES-01..05, L11, F8, D7, D8), through a content model chosen by a spike, without unsanitised HTML reaching the page. Out of scope: an ordered block list / page builder, a translation-override text editor in the Admin App, video uploads or a video editor, changing the generated parts of Privacy (analytics, cookies, consent).

</domain>

<decisions>
## Implementation Decisions

### D-01 Spike first, operator confirms (PAGES-01)
Plan 1 is the spike comparing (a) translation overrides plus typed blocks with (b) a structured block model, judged on sanitisation risk, migration cost from today's catalogue content, editor effort and fit with the image and video shapes. It records a recommendation, then an **operator checkpoint**: Kalle confirms or overrules before any content-page code (plan 2 onwards). The spike must work within D-02..D-08.

### D-02 Fixed slots per page
Each of About, Info, Privacy, results and intro gets fixed slots: a hero (one of emoji, image, video or none; todo #723) plus body text. No ordered block list in this phase.

### D-03 Text format: Markdown (Kalle overrode the HTML recommendation)
Content text is **Markdown**, rendered to HTML by a Markdown library and then sanitised through a tight allow-list (headings, paragraphs, lists, links with forced `rel="noopener noreferrer"`, bold/italic/emphasis; no raw HTML, img, iframe or style). Adding one Markdown library is approved in principle by this choice; the planner picks a small, maintained, ESM library and pins it exactly, and the exact package and version is an operator checkpoint before install. Texts stay on translation keys with per-locale `translationOverrides` (223 D-01); the spike/planner decides how the shipped HTML catalogue defaults for these pages move to Markdown (or how both are told apart) and records it. Tighten `sanitizeHtml` (currently DOMPurify's default profile) for this content path.

### D-04 Admin editing in this phase
Per-page hero image slots in the branding editor (shared `Input type="image"`, `text-multilingual` alt), reusing `ImageSlot`. Texts, settings and videos are set by import, dev-seed or translation overrides.

### D-05 Video
A page's video slot uses the 222 `StoredVideoFieldSchema` (URLs only), played by the layout's single player mount via `video.load()`, with captions and transcript as in 222. **Kalle: when the intro page has a video, do not hide its steps list by default; the existing setting controls that** (`frontPage.showSteps`-style setting from 223 or the intro's own; planner finds and uses the existing one, adding none if one exists).

### D-06 Trim and hide (L11, F8)
Explicit booleans in `app_settings.settings`, default on, e.g. `about.showOrganizationMatching`, `about.showSource`, `info.showElectionDate` (names at the planner's discretion). The hero is hidden by choosing hero "none".

### D-07 Per-locale hero images
224 defines the shared `StoredLocalizedImageSchema` first, exactly in Kalle's agreed shape: `byLocale: { [locale]: { path, pathDark?, width?, height?, focalPoint? } }` on top of light/dark and per-locale alt, plus a minimal `pickLocaleImage` resolver (the rule `parseStoredPartnerLogos` uses). Kalle's branch `feat/localized-branding-images` adopts it; tell Kalle when it lands. Every SUMMARY flags changes to storedImage/storedCustomization/staticSettings schemas, ImageSlot.svelte, brandingActions.ts, brandingUpload.ts, the provider's customization resolution or the account mail settings function.

### D-08 Storage
One new strict `customization.pages` member: `pages.{about,info,privacy,results,intro}.{hero,video}` (the spike may refine inner names).

### Testing
Standing rule 2026-12-18: no full suite (that is Phase 229); new feature tests are throwaway, tightly scoped E2E tests on existing fixtures and join the canonical suite only at milestone close; phase completion uses a targeted spec or such a throwaway test. Unit tests as usual.

### Claude's Discretion
Setting names, component boundaries, fixture shape, how the results hero respects the "(located) load must not read the URL tracked" invariant.

</decisions>

<code_context>
## Code facts (from the discussion prep at 7e03a2b43)

1. About/Info/Privacy are hard-coded pages: `apps/frontend/src/routes/(voters)/{about,info,privacy}/+page.svelte`. Each has a `HeroEmoji` hero (`dynamic.<page>.heroEmoji`) and renders body text with `{@html sanitizeHtml(t('about.content'))}` / `t('dynamic.info.content')` / `t('dynamic.privacy.content')`.
2. The shipped default texts are HTML strings in Paraglide catalogues (`apps/frontend/messages/<locale>/about.json`, `dynamic.json`). An override replaces the same HTML string (`lib/i18n/wrapper.ts:23`, set SSR in `routes/+layout.ts:35`).
3. The About page also shows an organization-matching section (`about.organizationMatching.content`) and a source link (`appSettings.appVersion.source`); Info lists every election's name, info and `dynamic.info.dateInfo` with the date. Today nothing can hide them (L11, F8).
4. Privacy mixes the project's text with app-generated sections (analytics policy, cookies, `DataConsent`), so only part of it is project content.
5. Results hero and ingress: `(located)/results/[[electionTab]]/+layout.svelte:124-146`, a `HeroEmoji` plus `dynamic.results.ingress.results` / `.browse` (the latter through `sanitizeHtml` with an injected link). This layout falls under the "(located) load must not read the URL tracked" invariant.
6. `sanitizeHtml` (`apps/frontend/src/lib/utils/sanitize.ts`) is DOMPurify with the default `html` profile: it allows `<img>`, `style` attributes, and links without `rel`, so it is not a tight allow-list. No Markdown library is a dependency.
7. Video has one mount, in `lib/layouts/main/Layout.svelte:81-90` above the page, driven by `VideoController` (`video.load(customData.video)` in questions and category pages). There is no inline-in-page player use today; the banner transcript toggle assumes the layout mount (218 D-02).
8. Images today: `StoredImageSchema` / `StoredPosterSchema` (`packages/app-shared/src/data/schemas/storedImage.schema.ts`) have no `byLocale`; only `StoredPartnerLogoSchema` has `byLocale` of `{ path, pathDark }`, resolved by `byLocale?.[locale] ?? { path, pathDark }` in `api/adapters/supabase/utils/parsePartnerLogos.ts:24`. `StoredLocalizedImageSchema` does not exist at this head.
9. The branding editor is `routes/admin/(protected)/branding/` with `lib/admin/branding/components/ImageSlot.svelte`, `PartnerLogoForm.svelte`, server actions in `lib/server/branding/brandingActions.ts`, `brandingUpload.ts`. There is no translation-override editor anywhere in the Admin App. `Input` supports `textarea-multilingual` too.
10. `/intro` (`routes/(voters)/intro/+page.svelte`) has a `HeroEmoji`, ingress and the shared steps list (223 D-02); D7 put a 0.8-ratio portrait video there and hid the steps list.

</code_context>
