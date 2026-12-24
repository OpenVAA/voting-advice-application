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


## Decisions after research (planning assumptions, 2026-12-19)

Taken by the plan-phase session on default paths (no interactive operator). A1-A4 and A7 are put to Kalle at plan 01's single checkpoint; the plans hold for these defaults and each says what changes if Kalle overrules.

- **A1 Model (a) recommended (D-01, plan 01):** **confirmed by Kalle 2026-12-19.** translation overrides plus typed slots. Model (b) would move the texts off the catalogue keys D-03 keeps and needs a block list D-02 rules out. Plan 01 measures and records it; Kalle confirms or overrules at its checkpoint.
- **A2 Markdown library (D-03, plans 01/03):** **confirmed by Kalle 2026-12-19** ("Yes, marked@18.4.1"). `marked@18.4.1`, exact pin (`"marked": "18.4.1"`), in `apps/frontend` `dependencies`: ESM (`type: module`), no runtime dependencies, MIT, Node >= 20, maintained (releases every one to two weeks). 18.4.2 (2026-12-15) is younger than `.yarnrc.yml`'s `npmMinimalAgeGate: 7d` until 2026-12-22. Alternatives recorded: `markdown-it@15.1.1` (six dependencies), `micromark@4.0.3` (about twenty packages). Confirmed at the same checkpoint as A1.
- **A3 Raw HTML and the shipped defaults (D-03, plan 03):** **overruled by Kalle 2026-12-19: sanitize.** Raw HTML in a text is passed to the tight sanitiser (allow-listed tags survive, everything else is stripped); the renderer keeps only its image-to-alt override; an existing HTML override keeps rendering. The About defaults are still rewritten as Markdown in plan 05; the 28 shipped HTML values render identically either way (224-SPIKE.md § Verdict). The original reading follows, superseded where it says escaped: the renderer escapes raw HTML (it shows as text) and drops images to their alt text; the tight sanitiser runs after it regardless. The only shipped HTML values among the rendered keys, `about.content` and the three variants of `about.organizationMatching.content`, are rewritten as Markdown with the same visible text in all 7 catalogues; every body key of the five pages renders through one `renderMarkdown`, with no HTML-or-Markdown detection. An override holding HTML shows its tags as text after this phase, which the docs say. `sanitizeHtml` keeps its profile for its other 26 call sites; this path gets `sanitizeContentHtml` on its own DOMPurify instance.
- **A4 Hero storage (D-02/D-08, plan 02):** **video inside the hero variant confirmed by Kalle 2026-12-19; no video on results overruled by Kalle 2026-12-19: "enable for results as well".** All five pages share one hero union `emoji | image | video | none`; the results video survives in-results navigation through `video.load(content, { retainWithin })` and `videoNavigationAction` (keep on tab switches, pause without clearing when the drawer opens, clear on leaving results), designed in 224-SPIKE.md § Verdict and built in plans 04 and 06. The original reading follows, superseded where it excludes the results video: `pages.{about,info,privacy,intro}.hero` is a strict discriminated union on `type`: `emoji`, `image` (`image`: the localized poster), `video` (`video`: `StoredVideoFieldSchema`) or `none`; `pages.results.hero` the same without `video`. The video lives inside its hero variant rather than as a sibling `video` member, so a page cannot carry an image hero and a video at once. No video on the results page, because every in-results navigation pauses and hides the layout player. An absent hero (or `emoji`) shows the page's emoji from its translation key.
- **A5 Shared image shape (D-07, plan 02):** `StoredLocalizedImageSchema` is the strict per-locale entry `{ path, pathDark?, width?, height?, focalPoint? }` in `storedImage.schema.ts`; `StoredPartnerLogoImageSchema` becomes an alias of it; the hero image is `StoredLocalizedPosterSchema = StoredPosterSchema.extend({ byLocale })` (alt stays localized on the image, not per entry). `pickLocaleImage(image, locale)` in `packages/app-shared/src/data/utils/pickLocaleImage.ts` returns the locale's entry or the default `{ path, pathDark, width, height, focalPoint }`; `parseStoredPartnerLogos` switches to it. Kalle is told when it lands (plan 02 SUMMARY and the phase close).
- **A6 Setting names (D-06, plan 02):** `about.showOrganizationMatching`, `about.showSource`, `info.showElectionDate`, each default `true`, under two new strict top-level settings objects `about` and `info`.
- **A7 Intro steps with a video (D-05, plans 01/06):** **overruled by Kalle 2026-12-19: add setting.** New strict settings object `intro: { showSteps?: boolean }`, `DynamicSettings.intro.showSteps` default `true` (plan 02); the intro renders `IntroSteps` when it is true, with or without a video (plan 06). The original reading follows, superseded: no setting hides the intro's own steps list (`frontPage.showSteps` and `frontPage.skipIntro` are the only steps settings, both about the front page). The intro therefore always keeps its steps list, video or not, and no setting is added; a project that wants no intro steps uses `frontPage.skipIntro`. If Kalle names a different setting at the checkpoint, plan 06 gates the list on it.
- **A8 Editor (D-04, plans 07/08):** five page hero slots (`aboutHero`, `infoHero`, `privacyHero`, `introHero`, `resultsHero`) in a new "Content pages" group `pages`, saved by their own actions (`savePageHero`, `removePageHero` in `pageHeroActions.ts`) on the shared save path, poster file rules, light/dark and alt per locale through the widened `ImageSlot`. Per-locale replacement uploads stay import-only until Kalle's branch adds them to `ImageSlot` for every slot. A slot whose page hero is `video`, `emoji` or `none` shows that as a note; saving an image replaces it.
- **A9 No schema change (D-08):** `customization` is free JSONB without database validation, and a closed project shows no content pages, so `get_public_app_settings` needs no member: no migration, pgTAP or `db:types`. No dev-seed change: the throwaway test writes the row with the service client and reuses the perm-front-page dataset's stored branding objects.
- **A10 Testing (standing rule 2026-12-18, plan 10):** no full suite and no canonical-suite additions. Plan 10 runs the existing targeted projects `perm-branding-editor`, `perm-org-matching`, `perm-front-page`, `cold-entry-dataroot`, `voter-results-redraw`, `voter-journey` and `a11y-smoke`, and one throwaway spec on the `perm-front-page` dataset (run once through an uncommitted widening of that project's `specMatch`, then reverted and parked under this phase directory for Phase 229). No CI evidence push.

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

---

**Plan check (plan-phase session, 2026-12-19; no checker subagent available):** PASS after one revision pass. Fixed in that pass: the checkpoint task lacked `<files>`; A9 was cited by no plan; the hero figure's role was specified two ways (now `PageHero` owns the `<figure>`); a verify step used a fragile `HEAD~3` diff; the About catalogue rewrite would have shipped a window of Markdown shown through `sanitizeHtml` (moved into plan 05 beside the About page). `verify.plan-structure` valid for all 10 plans; PAGES-01..05 and D-01..D-08 each covered by at least one plan.
