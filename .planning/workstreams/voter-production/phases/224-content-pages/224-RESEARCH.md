# Phase 224: Content Pages - Research

**Researched:** 2026-12-19
**Domain:** Voter App content pages (About, Info, Privacy, results, intro), stored customization, Markdown rendering and sanitisation, the branding editor
**Confidence:** HIGH for the code facts (read at 7a53bd313); MEDIUM for the library choice (registry data read 2026-12-19)
**Source:** written by the plan-phase session (no researcher subagent was available), from 224-CONTEXT.md and the tree at 7a53bd313

## Summary

Every content page today is a hard-coded `.svelte` file whose hero is a `HeroEmoji` on a translation key and whose body is one translation key rendered with `{@html sanitizeHtml(t(...))}`. The texts can already be changed per project and locale through `customization.translationOverrides` (223 D-01). What is missing is (1) a hero that can be an image, a video or nothing, (2) a tight sanitiser and a text format that is not raw HTML, and (3) booleans to trim the About page and the Info page's date.

Within CONTEXT D-02..D-08 the spike's two models are not equally open: D-02 fixes slots per page (no block list), D-03 keeps texts on translation keys, and D-08 asks for one strict `customization.pages` member. Model (a), translation overrides plus typed slots, satisfies all of them with no migration of today's content; model (b), a structured block model, would move the texts off the catalogue keys that D-03 keeps. The spike (plan 01) still makes the comparison and the measurements the requirement asks for, and recommends (a) unless a measurement says otherwise.

**Primary recommendation:** model (a). `customization.pages.{about,info,privacy,intro}.hero` is a strict discriminated union `emoji | image | video | none`, `pages.results.hero` the same without `video`; the hero image is the poster shape plus Kalle's per-locale `byLocale` (`StoredLocalizedImageSchema`), resolved by `pickLocaleImage`; texts stay on their keys and render through one `renderMarkdown` (marked 18.4.1, raw HTML escaped) and a tight DOMPurify profile; three booleans `about.showOrganizationMatching`, `about.showSource`, `info.showElectionDate` default `true`. No migration: `customization` is free JSONB and closed projects never show content pages.

## User Constraints (from CONTEXT.md)

### Locked Decisions
- D-01 Spike first; operator checkpoint before any content-page code.
- D-02 Fixed slots per page: hero (emoji, image, video or none) plus body text; no block list.
- D-03 Markdown, rendered then sanitised through a tight allow-list (headings, paragraphs, lists, links with forced `rel="noopener noreferrer"`, bold/italic; no raw HTML, img, iframe, style). One small maintained ESM library, exact pin; package and version are an operator checkpoint. Texts stay on translation keys with per-locale overrides; the shipped HTML defaults move to Markdown or are told apart (planner decides). Tighten `sanitizeHtml` for this path.
- D-04 Per-page hero image slots in the branding editor (shared `Input type="image"`, multilingual alt), reusing `ImageSlot`. Texts, settings and videos by import, dev-seed or overrides.
- D-05 Video uses the 222 `StoredVideoFieldSchema`, played by the layout's single mount via `video.load()`; intro keeps its steps list when it has a video; use the existing setting, add none if one exists.
- D-06 Explicit booleans in `app_settings.settings`, default on; hero hidden by hero "none".
- D-07 Define the shared `StoredLocalizedImageSchema` and `pickLocaleImage` exactly in Kalle's shape; flag listed files in every SUMMARY.
- D-08 One new strict `customization.pages` member, `pages.{about,info,privacy,results,intro}.{hero,video}` (inner names may be refined by the spike).

### Claude's Discretion
Setting names, component boundaries, fixture shape, how the results hero respects the "(located) load must not read the URL tracked" invariant.

### Deferred Ideas (OUT OF SCOPE)
Ordered block list / page builder; translation-override text editor in the Admin App; video uploads or a video editor; changing the generated parts of Privacy.

## Phase Requirements

| ID | Description | Research support |
|----|-------------|------------------|
| PAGES-01 | Spike comparing (a) and (b), recorded before content code | Finding 1; plan 01 |
| PAGES-02 | Text and hero image of About, Info, Privacy per locale; no unsanitised HTML | Findings 2-5, 7 |
| PAGES-03 | Trim About, hide Info's date by setting (L11, F8) | Finding 6 |
| PAGES-04 | Results hero image and intro text (D8) | Findings 2, 4, 8 |
| PAGES-05 | Per-locale video on a content or intro page with captions and transcript (D7) | Finding 9 |

## Architectural Responsibility Map

| Capability | Tier | Owner |
|------------|------|-------|
| Stored shapes, `pickLocaleImage`, settings defaults | `@openvaa/app-shared` | `data/schemas/storedImage.schema.ts`, new `storedContentPages.schema.ts`, `data/utils/pickLocaleImage.ts`, `storedSettings.schema.ts`, `dynamicSettings*.ts` |
| Resolve per request locale (paths to URLs, alt) | frontend Supabase adapter | `supabaseDataProvider.resolveCustomization`, new `utils/parseContentPages.ts` |
| Markdown to safe HTML | frontend utils | `lib/utils/sanitize.ts` (`sanitizeContentHtml`), new `lib/utils/markdown.ts` (`renderMarkdown`) |
| Hero rendering, video load | frontend dynamic component | new `lib/dynamic-components/pageHero/PageHero.svelte` |
| Page wiring | routes | `(voters)/{about,info,privacy,intro}/+page.svelte`, `(located)/results/[[electionTab]]/+layout.svelte` |
| Editor slots and actions | Admin App | `brandingGroups.ts`, new `pageHeroActions.ts`, `brandingUpload.ts`, `ImageSlot.svelte`, `imageSlotInfo.ts`, branding `+page.svelte`/`+page.server.ts` |

## Findings

### 1. The two models against D-02..D-08 (PAGES-01)

| Criterion | (a) overrides + typed slots | (b) structured block model |
|-----------|----------------------------|----------------------------|
| Sanitisation risk | One render path (`renderMarkdown` then the tight profile) for every key the pages render; the stored JSON holds no text | The same render path for block texts; more JSON surface (block arrays) to validate strictly |
| Migration from today's catalogue content | None for projects: keys and overrides keep working; only two shipped English-and-six-locale HTML defaults (`about.content`, `about.organizationMatching.content`) are rewritten as Markdown | Every page's text moves from catalogue keys and overrides into block JSON; existing overrides of `about.content`, `dynamic.info.content`, `dynamic.privacy.content`, `dynamic.results.ingress.*`, `dynamic.intro.ingress` stop applying unless copied |
| Editor effort | Hero image slots only (D-04); texts by overrides as today | A block editor or import tooling for texts, which D-04 leaves out |
| Fit with image and video shapes | Hero holds the localized poster (D-07) or a `StoredVideoFieldSchema` (D-05) directly | Same shapes, inside blocks |
| Conflict with locked decisions | None | Contradicts D-03 ("texts stay on translation keys") and D-02 (no block list) |

Measured for the spike to confirm: the keys each page renders, which catalogue values hold HTML (at 7a53bd313 only `about.content` and the three variants of `about.organizationMatching.content` contain tags; `dynamic.info.content`, `dynamic.privacy.content`, `dynamic.results.ingress.*`, `dynamic.intro.ingress` are plain text and therefore already valid Markdown), and which dev-seed templates and E2E fixtures override those keys.

### 2. Storage: `customization.pages` (D-08)

- `customization` is `jsonb DEFAULT '{}'` (`apps/supabase/supabase/schema/106-app-settings.sql:13`) with no database validation of members; `get_public_app_settings` answers only nine branding members for a closed project, and a closed project shows no content pages. **No migration, pgTAP change or `db:types` run is needed.** The highest migration on the branch is `00035_public_posters.sql`.
- Recommended shape (spike may confirm): `pages: z.strictObject({ about, info, privacy, intro: StoredContentPageSchema.optional(), results: StoredResultsPageSchema.optional() }).optional()`, with `StoredContentPageSchema = z.strictObject({ hero: StoredPageHeroSchema.optional() })` and `StoredPageHeroSchema = z.discriminatedUnion('type', [ {type:'emoji'}, {type:'image', image: StoredLocalizedPosterSchema}, {type:'video', video: StoredVideoFieldSchema}, {type:'none'} ])`, each variant a `z.strictObject`; results uses `StoredResultsHeroSchema` without the video variant (Finding 8).
- Refinement of D-08's `{hero, video}`: the video lives inside the hero variant (`hero: { type: 'video', video }`), so "hero is one of emoji, image, video or none" (D-02) holds by construction and a page cannot carry an image hero and a video at once. If Kalle prefers the literal `{hero, video}` siblings, plans 02, 04 and 05 change mechanically (a sibling `video` member and a refine that `hero.type === 'video'` requires it).
- `StoredCustomizationWriteSchema` extends the read schema (`settings/theme/validateCustomization.ts`), so the editor and import paths validate `pages` automatically. The read side's partial preserve drops a malformed `pages` member alone.
- `z.discriminatedUnion` over `z.strictObject` variants works at zod 4.3.6+; `StoredVideoFieldSchema` is a `z.ZodType` produced by `z.unknown().transform`, usable as a field.

### 3. Per-locale hero image (D-07)

- Kalle's shape (thread note on `feat/localized-branding-images`): `byLocale: { [locale]: { path, pathDark?, width?, height?, focalPoint? } }`, "one shared `StoredLocalizedImageSchema`; `StoredPartnerLogoImageSchema` becomes it". Read here as: `StoredLocalizedImageSchema` is the strict per-locale entry `{ path, pathDark?, width?, height?, focalPoint? }` (focalPoint strict), exported from `storedImage.schema.ts`; `StoredPartnerLogoImageSchema` becomes an alias of it (widening the partner logo's locale entry with three optional fields, harmless).
- Hero image = `StoredLocalizedPosterSchema = StoredPosterSchema.extend({ byLocale: z.record(z.string(), StoredLocalizedImageSchema).optional() })`: light/dark, localized alt, per-locale replacements. When Kalle's branch gives `StoredPosterSchema` its own `byLocale`, `StoredLocalizedPosterSchema` becomes an alias.
- `pickLocaleImage(image, locale)` in `packages/app-shared/src/data/utils/pickLocaleImage.ts`: returns `image.byLocale?.[locale]` when present, otherwise `{ path, pathDark, width, height, focalPoint }` of the default (absent keys left out). This is exactly the rule `parseStoredPartnerLogos` uses (`byLocale?.[locale] ?? { path, pathDark }`, `apps/frontend/src/lib/api/adapters/supabase/utils/parsePartnerLogos.ts:24`), which switches to it. The alt stays the image's localized alt (not per-locale entry).

### 4. Resolution in the provider

`SupabaseDataProvider.resolveCustomization` (`supabaseDataProvider.ts:376`) localizes and converts every member with small parsers in `adapters/supabase/utils/`. A new `parseStoredContentPages(stored.pages, supabaseUrl, locale, defaultLocale)` returns `AppCustomization['pages']`: image heroes through `pickLocaleImage` then `parseStoredPoster`-like conversion (`toPublicAssetUrl`, localized alt), `emoji`/`none` copied, `video` passed through as stored (`VideoController.load` resolves it with `resolveVideoContent` per locale; its URLs are root-relative or http(s), not storage paths). The customization is loaded per request locale in `routes/+layout.ts` and read in components as `appCtx.appCustomization.current` (front page precedent: `(voters)/+page.svelte:56`).

### 5. Markdown and the tight sanitiser (D-03)

- `sanitizeHtml` is DOMPurify (3.5.1 through `isomorphic-dompurify` ^4.4.0) with `USE_PROFILES: { html: true }`: allows `img`, `style`, links without `rel`. It has 26 call sites; this phase leaves it for the others and adds `sanitizeContentHtml(html)` with `ALLOWED_TAGS: ['h2','h3','h4','p','ul','ol','li','a','strong','em','b','i','br','blockquote']`, `ALLOWED_ATTR: ['href']`, `ALLOW_DATA_ATTR: false`, `ALLOWED_URI_REGEXP` limited to `http:`, `https:`, `mailto:`, `tel:` and relative `/…`/`#…`, and an `afterSanitizeAttributes` hook on a dedicated DOMPurify instance that sets `rel="noopener noreferrer"` on every `a` and `target="_blank"` on absolute http(s) links (hook on an instance, not the global, so the other 26 call sites keep their behaviour). `h1` is excluded because each page has its own `h1`.
- Library candidates (npm registry, 2026-12-19):

| Package | Version | Module | Runtime deps | Raw HTML | Notes |
|---------|---------|--------|--------------|----------|-------|
| `marked` | 18.4.1 (2026-12-08); 18.4.2 published 2026-12-15 | `type: module`, `exports` ESM + types | none | passed through by default; an instance-level `renderer.html` override escapes it | most used, frequent releases, MIT, Node >= 20 |
| `markdown-it` | 15.1.1 | ESM + CJS | 6 (`entities`, `linkify-it`, `mdurl`, `uc.micro`, `argparse`, `punycode.js`) | off by default (`html: false`) | larger dependency tree |
| `micromark` | 4.0.3 | ESM only | ~20 tiny `micromark-*` packages | off by default | many packages, lower-level API |

  Recommendation: **`marked@18.4.1`, exact pin, in `apps/frontend` dependencies**. 18.4.2 is younger than the repository's `npmMinimalAgeGate: 7d` (`.yarnrc.yml`) until 2026-12-22, so 18.4.1 is the newest version the install accepts today. Use `new Marked({ gfm: true, breaks: false, async: false })` with a renderer whose `html` returns the escaped token text, so raw HTML in a text shows as text (D-03 "no raw HTML"), and whose `image` returns the escaped alt text (images are excluded). The tight sanitiser runs after, whatever the renderer emits.
- `mdsvex` in `apps/docs` is a docs-only dev dependency; it is not a runtime Markdown renderer for the frontend.

### 6. Trim and hide (D-06, PAGES-03)

- New strict top-level settings objects (no existing `about` or `info` member in `StoredSettingsSchema`): `about: { showOrganizationMatching?: boolean, showSource?: boolean }`, `info: { showElectionDate?: boolean }`; `DynamicSettings.about.showOrganizationMatching = true`, `.showSource = true`, `DynamicSettings.info.showElectionDate = true`. About renders the organization-matching section only when `matching.organizationMatching !== 'none'` AND `about.showOrganizationMatching`; the source link only when `appVersion.source` AND `about.showSource`; Info renders `dynamic.info.dateInfo` only when `date` AND `info.showElectionDate`. L11's hidden hero is `pages.about.hero: { type: 'none' }`.
- D-05's "existing setting": the only steps settings are `frontPage.showSteps` (the front page shows the steps of `/intro`) and `frontPage.skipIntro` (Start goes past `/intro`). There is no setting that hides the intro's own steps list. So the intro keeps its steps list in every case (with or without a video) and no setting is added; a project that wants no intro step list uses `frontPage.skipIntro` (and `frontPage.showSteps` to move the steps to the front page). Recorded as an assumption for the checkpoint.

### 7. Shipped defaults move to Markdown (D-03)

Only `about.content` and `about.organizationMatching.content` (three variants) hold HTML in the 7 catalogues (en, fi, sv, da, et, fr, lb). They are rewritten as Markdown with identical visible text (paragraphs separated by a blank line, list items as `- `). The other rendered keys are plain text and need no change. Every body key of the five pages then renders through `renderMarkdown`; there is no "tell HTML from Markdown" heuristic. An existing override holding HTML renders its tags as text after this phase; the docs and the phase SUMMARY say so. `tests/tests/fixtures/voter/aboutPage.fixture.ts` reads the org-matching sentence from the catalogue and strips tags; plain Markdown sentences pass through it unchanged (the impute variant's two paragraphs join with whitespace in `toContainText`).

The results ingress for browsing injects `questionsLink` as an HTML `<a>` (`results/[[electionTab]]/+layout.svelte:131`); no shipped catalogue uses `{questionsLink}`, but an override may. It becomes a Markdown link `[text](href)` with the text escaped for `[`/`]`.

### 8. Results page (D8, PAGES-04)

- Hero and ingress sit in `(located)/results/[[electionTab]]/+layout.svelte`, the outermost results level that survives every in-results navigation. Reading `appCtx.appCustomization.current.pages?.results?.hero` in the component reads no URL and no `load`; the "(located) load must not read the URL tracked" invariant (`(located)/+layout.ts`, guarded by `layout.tracking.test.ts`) is untouched as long as nothing is added to a `load`. The plan forbids touching any `+layout.ts`/`+page.ts` under `(located)`.
- No video on the results page: the layout's player is paused on every `beforeNavigate` and hidden 300 ms after `afterNavigate` unless the next page loads content (`layoutContext.svelte.ts:98-108`); every tab switch and drawer open in results is a navigation, so a results video would stop and vanish on the first one. Hence `StoredResultsHeroSchema` has no `video` variant.
- The image hero uses `PosterImage` (`lib/components/posterImage/`) like the front page.

### 9. Video (D-05, D7, PAGES-05)

`VideoController.load(stored)` (`lib/contexts/layout/VideoController.svelte.ts:29`) resolves the stored `custom_data.video` value per locale (`resolveVideoContent`) and shows the layout player (`lib/layouts/main/Layout.svelte:81-90`) with captions and transcript (222). The question and category pages call it from an `$effect` (`questions/category/[categoryId]/+page.svelte:62-64`). A content page does the same from `PageHero` when `hero.type === 'video'`; leaving the page hides the player through the existing navigation hooks. `aspectRatio: 0.8` (D7's portrait) is an existing optional field. The hero area itself stays empty for a video hero (the player is the hero, above `MainContent`).

### 10. Branding editor (D-04)

- `BRANDING_GROUPS` (`lib/admin/branding/brandingGroups.ts`) maps groups to top-level members; `IMAGE_SLOTS` are top-level members. Page heroes are nested (`pages.<page>.hero`), so they get their own slot list `PAGE_HERO_SLOTS = ['aboutHero','infoHero','privacyHero','introHero','resultsHero']` (each mapped to its page), a new group `pages: ['pages']`, and their own actions file `lib/server/branding/pageHeroActions.ts` (`savePageHero`, `removePageHero`) on the shared `readForSave` / `uploadAndCommit` / `commit` path, mirroring `partnerLogoActions.ts`. Saving writes `pages[page].hero = { type: 'image', image }` and keeps every other page and member; removing the light image deletes `pages[page].hero` (the page falls back to its emoji). A page whose hero is `video`, `emoji` or `none` (set by import) shows an empty slot with a one-line note of the current hero type; saving an image replaces it.
- File rule: the poster rule (PNG/JPEG/WebP, `POSTER_MAX_BYTES`).
- `referencedBrandingPaths` (`brandingUpload.ts:235`) must collect `pages.*.hero.image.{path,pathDark,byLocale.*.path,byLocale.*.pathDark}`, otherwise the cleanup after any later save deletes the hero files. This is the one correctness trap of the editor.
- `ImageSlot.svelte` takes `imageSlot: ImageSlot` and posts to `?/saveImage`/`?/removeImage`. It is widened to `ImageSlot | PageHeroSlot`, posting to `?/savePageHero`/`?/removePageHero` for a page slot; poster behaviour (alt per locale) applies. Per-locale replacement uploads in the editor are left to Kalle's branch, which adds them to `ImageSlot` for every slot; until then `byLocale` is set by import.

### 11. Testing under the standing rule (2026-12-18)

No full suite (Phase 229), no new tests in the canonical suite. Existing specs that drive the changed surfaces: `perm-branding-editor` (the editor page and image slots), `perm-org-matching` (the About disclosure through `aboutPage.fixture.ts`), `perm-front-page` (dataset with stored branding objects whose paths a throwaway test can reuse for a hero image), `cold-entry-dataroot` (Info's election list), `a11y-smoke` (Privacy route axe). A throwaway spec cannot join a perm project without a config change (`dataTriad` matches `<name>.spec.ts` exactly), so the final plan widens `perm-front-page`'s `specMatch` in an uncommitted edit, runs once, reverts, and parks the spec under the phase directory for Phase 229.

## Common Pitfalls

1. **Cleanup deletes hero files**: forgetting `pages` in `referencedBrandingPaths`.
2. **Global DOMPurify hook**: adding the `rel` hook to the shared instance changes the 26 other `sanitizeHtml` call sites; use `DOMPurify(window)` instance or `isomorphic-dompurify`'s factory for a dedicated instance.
3. **marked global options**: `marked.use()` mutates the module singleton; use `new Marked(...)`.
4. **Raw HTML in Markdown**: marked passes it through unless the `html` renderer escapes it; the sanitiser would still strip unsafe tags but allow-listed tags would survive, contradicting D-03.
5. **Context destructuring**: read `appCtx.appCustomization.current` and `appCtx.appSettings` in place; never destructure.
6. **Results invariant**: no new read in any `(located)` `load`.
7. **Strictness does not descend**: every union variant and the `pages` object are `z.strictObject` with a rejection test each.
8. **SSR**: `renderMarkdown` runs on the server too; marked and isomorphic-dompurify both run in Node.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (app-shared: node; frontend: jsdom), Playwright 1.63 for targeted runs |
| Quick run | `yarn workspace <ws> vitest run <path>` |
| Gates | `yarn build`, `yarn lint:check`, `yarn format:check`, `yarn workspace @openvaa/frontend check`, `yarn test:unit` |

### Phase Requirements → Test Map
| Req | Behaviour | Type | Command |
|-----|-----------|------|---------|
| PAGES-01 | Spike recorded and confirmed | doc + checkpoint | `test -f 224-SPIKE.md` |
| PAGES-02 | Shapes strict; Markdown safe; pages render hero and Markdown | unit + mount | app-shared schema tests; `sanitize.test.ts`, `markdown.test.ts`; page mount tests |
| PAGES-03 | Settings hide sections | unit + mount | settings schema tests; about/info mount tests |
| PAGES-04 | Results hero and ingress | mount | results layout mount test |
| PAGES-05 | Video hero loads the layout player; intro keeps steps | mount | `PageHero` test with a stubbed `video.load`; intro mount test |
| all | Browser proof | targeted E2E + throwaway | plan 10 |

### Sampling Rate
Each task's vitest file after each commit; the touched workspace's suite and scoped lint per plan; targeted E2E only in plan 10 (and a throwaway run inside a plan only if the executor needs it).

### Wave 0 Gaps
None; every new test file is created red-first by the task that adds its code.

## Security Domain

| Threat | Mitigation |
|--------|------------|
| XSS through an override (script, `javascript:` link, event handler, `img onerror`, `style`) | Raw HTML escaped by the renderer; tight DOMPurify allow-list; URI regexp; unit table of payloads |
| Reverse tabnabbing via content links | Forced `rel="noopener noreferrer"` on every link |
| Unknown keys smuggled into stored JSON | `z.strictObject` at every level, one rejection test per level |
| Hero upload abuse | Same gate, magic-byte check and size rule as posters; whole-row validation before upload |
| Hero files deleted by cleanup | `referencedBrandingPaths` collects page hero paths; unit test |

## Assumptions Log

See 224-CONTEXT.md § Decisions after research (A1-A10).

## Sources
- Code at 7a53bd313 (paths cited inline).
- npm registry: `npm view marked`, `markdown-it`, `micromark` (2026-12-19).
- `.planning/workstreams/voter-production/research/FEATURES.md` rows L11, F8, D7, D8.
- Kalle's localized-images design note (thread message, branch `feat/localized-branding-images`).
