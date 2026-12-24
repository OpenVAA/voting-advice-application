---
phase: 224-content-pages
verified: 2026-12-19T23:10:00Z
status: human_needed
score: 5/5 roadmap success criteria verified (plus D-07, Kalle's four verdicts and both results-navigation invariants)
overrides_applied: 0
human_verification:
  - test: "Open About, Info, Privacy, intro and results with an image hero set (light and dark files, a byLocale replacement for fi), on a phone width and a desktop width, in light and dark scheme, under en and fi"
    expected: "Each hero image is cropped and sized like the existing posters, the dark file shows in dark scheme, the fi replacement and fi alt under /fi; pages with hero none have no empty gap above the title"
    why_human: "Visual layout and cropping; the throwaway asserts src/alt only, and only on About and results"
  - test: "Set a video hero with captions and a transcript on intro and on results, play it, turn captions on and open the transcript from the player's banner toggle; on results switch tabs, open and close an entity drawer"
    expected: "Captions show, the transcript opens, the clip keeps playing across tab switches, pauses (not hidden) while the drawer is open and is still operable after it closes; no page content is painted over the drawer during the tab transition"
    why_human: "The throwaway proves a <track> element and play/pause state, not the transcript toggle, caption display or the perceived View Transition; screen-reader feel of a paused player under a modal"
  - test: "In the Admin App branding page, open the Content pages group; upload a light and dark image and alt per locale for one page hero, then remove it; view a slot whose page hero is a video"
    expected: "The five slots save and remove like the other image slots; a video/emoji/none hero shows its note; the voter page reflects the change"
    why_human: "Editor usability; unit and component tests cover the actions and markup, no browser test drives the new group"
---

# Phase 224: Content Pages Verification Report

**Phase Goal:** A project tells its own story on the About, Info, Privacy and results pages in every locale, through a content model chosen by a spike, without arbitrary HTML reaching the page
**Verified:** 2026-12-19T23:10:00Z (head 53f3d3285)
**Status:** human_needed
**Re-verification:** No, initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
| - | ----- | ------ | -------- |
| 1 | SC1 / PAGES-01: a spike comparing (a) and (b) is recorded with its chosen model before any content-page code lands | VERIFIED | `224-SPIKE.md` holds the comparison, recommendation and § Verdict (Kalle 2026-12-19: 1a, marked@18.4.1, sanitize, results video, add setting). Commit order: spike 6b0fa759f (15:56Z), verdict bb198583f (18:04:31Z); first code commit 5a230340e (18:05:57Z). No `apps/` or `packages/` file changed before it |
| 2 | SC2 / PAGES-02: text and hero image of About, Info, Privacy per locale through the chosen model; HTML sanitised before reaching the page | VERIFIED | Texts stay on catalogue keys with `translationOverrides` (model a) and render through `Markdown` -> `renderMarkdown` (`lib/utils/markdown.ts`: marked 18.4.1, image -> alt, no html escaping) -> `sanitizeContentHtml` (`lib/utils/sanitize.ts`: tag allow-list h2-h4/p/ul/ol/li/a/strong/em/b/i/br/blockquote, attrs href/rel/target, URI regexp, forced `rel="noopener noreferrer"`). About/Info/Privacy `+page.svelte` read `pages.<page>.hero` through `PageHero`; provider `parseContentPages.ts` resolves image heroes with `pickLocaleImage` + localized alt. About shipped texts rewritten as Markdown in 7 catalogues (0 `<` in any `about.json`). Throwaway test 1 (fi replacement + fi alt) and test 2 (`<img onerror>`, `javascript:` link, `<strong>` override rendered inert) green in 224-throwaway-5 |
| 3 | SC3 / PAGES-03: trim About and hide the Info election date by setting (L11, F8) | VERIFIED | `about.showOrganizationMatching`, `about.showSource`, `info.showElectionDate` in strict `StoredSettingsSchema`, defaults `true` in `dynamicSettings.ts`; gated in `about/+page.svelte` and `info/+page.svelte`; throwaway tests 2 and 3 green |
| 4 | SC4 / PAGES-04: hero image and intro text for the results page (D8) | VERIFIED | `results/[[electionTab]]/+layout.svelte` renders `PageHero` for `pages.results.hero` and the ingress through `Markdown` (browse ingress link built by `markdownLink`, replacing the hand-built `<a>` in `sanitizeHtml`); throwaway test 5 green; `layout.svelte.test.ts` covers emoji/image/none/video/ingress |
| 5 | SC5 / PAGES-05: a content or intro page carries a per-locale video block with captions and transcript, played by the reworked player (D7) | VERIFIED | Hero union variant `video: StoredVideoFieldSchema` (222 shape) for all five pages; `loadPageHeroVideo` calls the layout `video.load`, whose `resolveVideoContent` picks the locale's video, texts and caption file. Throwaway test 4 (intro video with `<track>`) and test 6 (results video) green. Transcript/caption display left to human item 2 |
| 6 | D-07: shared `StoredLocalizedImageSchema` in Kalle's byLocale shape + `pickLocaleImage` | VERIFIED | `storedImage.schema.ts`: strict `{ path, pathDark?, width?, height?, focalPoint? }` (strict focalPoint), `StoredLocalizedPosterSchema = StoredPosterSchema.extend({ byLocale })`; `StoredPartnerLogoImageSchema` aliases it; `pickLocaleImage.ts` returns the locale entry or the default files without alt; `parsePartnerLogos.ts` uses it |
| 7 | Kalle A3 (sanitise, not escape), A4 (video also on results), A7 (`intro.showSteps`, default shown), A2 (`marked` exact `18.4.1`) | VERIFIED | `markdown.ts` has no `html` renderer override; `apps/frontend/package.json` `"marked": "18.4.1"`, yarn.lock 18.4.1; results layout loads the video with `retainWithin`; `intro.showSteps` strict setting, default `true`, gates `IntroSteps` regardless of the video (throwaway 4) |
| 8 | Results-video retention respects "(located) load must not read the URL tracked" and the View Transition invariant | VERIFIED | `git diff 7a53bd313..HEAD` is empty for `(located)/+layout.ts`, `(located)/layout.tracking.test.ts`, `results/[[electionTab]]/+layout.ts` and `lib/utils/viewTransition.ts`. The keep/pause/clear decision (`videoNavigation.ts`) reads `from`/`to` route ids and params inside `beforeNavigate` in `layoutContext.svelte.ts` and `Video.svelte`, never a `load`'s `url`. No new `view-transition-name` in pageHero, markdown, video or layout files. `layout.tracking.test.ts` passes; `voter-results-redraw` 7/7 in 224-close-voter-results-redraw |

**Score:** 8/8 truths verified (5/5 roadmap success criteria)

### Required Artifacts

| Artifact | Status | Details |
| -------- | ------ | ------- |
| `packages/app-shared/src/data/schemas/storedImage.schema.ts` | VERIFIED | localized image + poster schemas |
| `packages/app-shared/src/data/utils/pickLocaleImage.ts` | VERIFIED | exported from barrel, used by two parsers |
| `packages/app-shared/src/data/schemas/storedContentPages.schema.ts` | VERIFIED | strict pages/page/hero union; wired into `StoredCustomizationSchema.pages` |
| `packages/app-shared/src/data/schemas/storedSettings.schema.ts`, `settings/dynamicSettings*.ts` | VERIFIED | about/info/intro objects and defaults |
| `apps/frontend/src/lib/utils/markdown.ts`, `sanitize.ts`, `components/markdown/Markdown.svelte` | VERIFIED | used by About, Info, Privacy, intro, results |
| `apps/frontend/src/lib/api/adapters/supabase/utils/parseContentPages.ts` | VERIFIED | called in `supabaseDataProvider._getAppCustomization` |
| `apps/frontend/src/lib/dynamic-components/pageHero/*` | VERIFIED | `PageHero`, `pageHeroInFigure`, `loadPageHeroVideo` used by all five pages |
| `apps/frontend/src/lib/contexts/layout/videoNavigation.ts` + `VideoController.retainWithin` | VERIFIED | wired in `layoutContext.svelte.ts` and `Layout.svelte` (`endTrackingOnNavigate`) |
| `apps/frontend/src/lib/server/branding/pageHeroActions.ts`, branding page Content pages group | VERIFIED | `savePageHero`/`removePageHero` actions in `+page.server.ts`; `PAGE_HERO_SLOTS` in `brandingGroups.ts` |

### Key Link Verification

| From | To | Via | Status |
| ---- | -- | --- | ------ |
| stored `customization.pages` | `appCustomization.current.pages` | `parseStoredContentPages` in the Supabase provider | WIRED |
| page components | `PageHero` / `Markdown` | props from `ctx.appCustomization.current` and `t()` (overrides) | WIRED |
| video hero | layout player | `loadPageHeroVideo` -> `video.load(stored, { retainWithin })` | WIRED |
| navigation hooks | keep/pause/clear | `videoNavigationAction(video.retainWithin, from, to)` | WIRED |
| admin form | `customization.pages.<page>.hero` | `savePageHero` on the shared save path | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
| -------- | ---- | ------ | --------- | ------ |
| `PageHero` on five pages | `pages.<page>.hero` | `app_settings.customization` row via provider | yes (throwaway writes the row; tests 1, 3, 5) | FLOWING |
| `Markdown` bodies | `t('<key>')` | catalogue or `translationOverrides` | yes (throwaway 2 override) | FLOWING |
| trim flags | `appSettings.about/info/intro` | `app_settings.settings` merged over defaults | yes (throwaway 2, 3, 4) | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| Frontend typecheck | `yarn workspace @openvaa/frontend check` | 2926 files, 0 errors, 0 warnings | PASS |
| Frontend phase units (markdown, sanitize, Markdown, pageHero, videoNavigation, VideoController, parseContentPages, about/info/privacy/intro pages, results layout, `(located)` tracking test, server branding) | `npx vitest run <22 files>` | 22 files, 329 tests passed | PASS |
| app-shared schemas and `pickLocaleImage` | `npx vitest run <5 files>` | 5 files, 141 tests passed | PASS |

### Probe Execution / E2E evidence on record

Not run by the verifier (instruction: no E2E). Recorded runs, read from their artefacts: all at head 46676615f; `git diff 46676615f..HEAD` touches only `.planning/`.

| Run | exit | expected / unexpected / flaky / skipped |
| --- | ---- | --------------------------------------- |
| 224-close-cold-entry-dataroot | 0 | 7 / 0 / 0 / 0 |
| 224-close-voter-results-redraw | 0 | 7 / 0 / 0 / 0 |
| 224-close-a11y-smoke | 0 | 28 / 0 / 0 / 0 |
| 224-close-perm-org-matching | 0 | 584 / 0 / 0 / 0 |
| 224-throwaway-5 | 0 | 454 / 0 / 0 / 0 (includes the six throwaway tests) |

No full suite and no CI evidence, per the operator rule of 2026-12-18 (full run is Phase 229).

### Requirements Coverage

| Requirement | Status | Evidence |
| ----------- | ------ | -------- |
| PAGES-01 | SATISFIED | Truth 1 |
| PAGES-02 | SATISFIED | Truth 2 |
| PAGES-03 | SATISFIED | Truth 3 |
| PAGES-04 | SATISFIED | Truth 4 |
| PAGES-05 | SATISFIED | Truth 5 (transcript display: human item 2) |

No orphaned requirements: REQUIREMENTS.md maps only PAGES-01..05 to Phase 224.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| ---- | ---- | ------- | -------- | ------ |
| `apps/frontend/src/lib/components/video/Video.svelte` | 845 | TODO | Info | Predates the phase (blame c3e948a848, 2026-08-17); not a phase line |
| `apps/frontend/src/lib/utils/sanitize.ts` | 37-45 | Content sanitiser uses the shared DOMPurify instance with a hook added and removed per call, not its own instance as plan 03 / A3 worded it | Info | Functionally isolated (synchronous call, `removeHook` by function in dompurify 3.5.1; unit test "leaves `sanitizeHtml` on its own profile after a content call" passes). Docstring states it |
| `apps/frontend/src/routes/(voters)/info/+page.svelte` | `<p>{info}</p>` | Empty paragraph for an election without info | Info | Predates the phase; logged in deferred-items.md |

No TBD/FIXME/XXX in phase-touched files.

### Human Verification Required

1. **Hero images look right on every page.** Set an image hero (light, dark, a fi replacement) on About, Info, Privacy, intro and results; check phone and desktop widths, both schemes, en and fi. Expected: cropped and sized like the existing posters; dark file in dark scheme; fi file and alt under /fi; no empty gap for hero `none`. Why human: visual; the browser proof checks src/alt on About and results only.
2. **Page video captions, transcript and the results retention.** Set a video hero with captions and a transcript on intro and results; turn captions on, open the transcript from the banner toggle; on results switch tabs, open and close a drawer. Expected: captions and transcript work; the clip keeps playing on tab switches, pauses but stays shown under the drawer, works after closing it; nothing is painted over the drawer. Why human: the throwaway checks a `<track>` element and paused state only.
3. **Admin Content pages group.** Upload light/dark/alt per locale for one page hero, remove it, and look at a slot whose hero is a video. Expected: saves and removes like the other slots; the note shows; the voter page follows. Why human: no browser test drives the new group.

These may be folded into Phase 229's accessibility sign-off of the changed voter flows if the operator prefers.

### Gaps Summary

No gaps. Every roadmap success criterion, PAGES-01..05, D-07 and Kalle's four verdicts are implemented, wired and exercised by unit tests and by a green browser proof on record; the results video keeps both results-navigation invariants (no `load` change, decisions in client navigation hooks, no new transition names). Status is human_needed only for the three visual and usability checks above.

---

_Verified: 2026-12-19T23:10:00Z_
_Verifier: Claude (gsd-verifier)_
