---
phase: 223-front-pages-and-sharing
verified: 2026-12-19T09:10:00Z
status: human_needed
score: 5/5 must-haves verified
overrides_applied: 0
deferred:
  - truth: "Phase-end CI evidence run and re-capture of the two voter-results visual baselines (header share icon, A10)"
    addressed_in: "Phase 229"
    evidence: "Operator ruling 2026-12-18 17:57 (223-15-SUMMARY); Phase 229 SC1: 'One complete full E2E run is green ... and screenshot baselines are regenerated only in the visual container'"
human_verification:
  - test: "Share from the top bar on a real phone (iOS Safari, Android Chrome) and on a desktop browser without the Web Share API"
    expected: "The native share sheet opens with the share title, description and the localized front-page URL; on desktop the link is copied and 'Link copied' appears under the button for about 4 s"
    why_human: "E2E stubs navigator.share; real OS share sheets and clipboard permission prompts cannot be driven by Playwright"
  - test: "Paste a link to a deployed voter page (with and without a stored share image) into Slack, WhatsApp, Facebook Sharing Debugger and LinkedIn Post Inspector"
    expected: "Preview shows the project's share title, description and image (share image, else non-WebP poster, else the shipped 1200x630 default)"
    why_human: "External crawlers; needs a deployed URL with ORIGIN set"
  - test: "Look at the Voter front page with steps and partner logos on, at 320 px, 390 px and desktop, light and dark"
    expected: "Poster, title, ingress, steps and the wrapping partner strip lay out cleanly; dark logo variants switch with the colour scheme"
    why_human: "Visual layout quality is not asserted by the tests (only presence, attributes and axe)"
  - test: "Open a question page with a video at 320 px with a wide project logo"
    expected: "The header logo scales down proportionally and remains recognisable; share, help and results actions stay reachable"
    why_human: "93191c052 fixed the overflow; whether the shrunken logo is acceptable is a design judgement"
  - test: "Operator confirms or overrules planning assumptions A1-A12 in 223-CONTEXT.md (notably A1: the login pages show the project logo only in the header, not in the page body; A2: shareImage public for closed projects)"
    expected: "Each assumption confirmed, or a follow-up plan raised for the one overruled"
    why_human: "Planning ran without the operator; STATE.md records them as 'operator to confirm'"
---

# Phase 223: Front Pages and Sharing Verification Report

**Phase Goal:** The Voter, Contestant and Admin Apps open on front pages built from the project's branding, and a voter can share the app with links that preview as the project
**Verified:** 2026-12-19
**Status:** human_needed
**Re-verification:** No (initial verification)

Code under verification: 592357893. The only difference from the last tested head 93191c052 is in `.planning/` (ROADMAP, REQUIREMENTS, STATE, 223-15-SUMMARY), so the browser evidence applies to the verified tree.

## Goal Achievement

### Observable Truths

| # | Truth (ROADMAP SC) | Status | Evidence |
|---|---|---|---|
| 1 | The Voter App front page shows the project's hero, poster pair, title and intro text, and the existing front-page `data-testid` contract still holds | VERIFIED | `apps/frontend/src/routes/(voters)/+page.svelte`: hero `PosterImage` from `appCustomization.current.poster` (url, urlDark, alt; fallback `/images/hero.png`), title `dynamic.appName`, ingress `dynamic.frontPage.ingress` (overridable through translation overrides, D-01), test ids `voter-home`, `voter-home-start`, `voter-home-info-link`, `voter-home-about-link` present and matching `tests/tests/utils/testIds.ts:492-497`. E2E `the front page renders its content with no script` asserts poster+alt, h1, overridden ingress and every test id. |
| 2 | A project can show a list of steps on the front page, and with the skip setting on, Start goes straight past `/intro` (L10) | VERIFIED | Shared `lib/dynamic-components/introSteps/IntroSteps.svelte` used by both `/intro` and the front page (behind `frontPage.showSteps`); `startHref` uses `introContinueRoute` (same helper as `/intro`'s Continue, `lib/routes/selectionOrder.ts:177`) when `frontPage.skipIntro`. Settings defined in `dynamicSettings.type.ts:84,88`, defaults false in `dynamicSettings.ts:26-27`, strict in `storedSettings.schema.ts:115-116`. `/intro` stays reachable. E2E: steps equal `/intro`'s item by item; Start lands where Continue leads; `/intro` still loads by URL. |
| 3 | A project can show a strip of partner logos on the front page, per locale, each with its alt text (F9) | VERIFIED | `StoredPartnerLogosSchema` (`packages/app-shared/src/data/schemas/storedPartnerLogo.schema.ts`: uuid id, light/dark, `byLocale` replacements, alt per locale, `isWebUrl` href, max 12, duplicate-id refusal); `parseStoredPartnerLogos` resolves locale replacement and alt; wired in `supabaseDataProvider.ts:395`; `PartnerLogoStrip.svelte` renders labelled list, dark variant via `<picture>`, links `target=_blank rel="noopener noreferrer"`; mounted on the front page. Editor: `PartnerLogoList`/`PartnerLogoForm` + `partnerLogoActions.ts` behind `requireBrandingEditor`. E2E asserts the fi replacement src, fi alt and safe links; perm-branding-editor adds/moves/removes logos. |
| 4 | The Contestant App and Admin App front and login pages show the project's logo and poster pair, and the Admin App its own admin poster | VERIFIED | `routes/contestant/login/+page.svelte:145-149` `contestantPoster` pair; `routes/admin/login/+page.svelte:128-132` `adminPoster` pair with `/images/hero-admin.png` fallback; logo by the shared header `AppLogo` (publisher logo, light/dark) per A1. Closed projects: migration `00035_public_posters.sql` extends `get_public_app_settings` with `poster`, `contestantPoster`, `adminPoster`, `shareImage` (D-07 override implemented, including the voter poster), `PUBLIC_CUSTOMIZATION_KEYS` nine keys (`supabaseDataProvider.ts:112-113`). E2E: perm-front-page login posters + logo light and dark; perm-closed-project no-script login asserts both posters with alt. For these two apps the unauthenticated "front page" is the login page; the protected Admin home is a dashboard, out of D-07's scope. |
| 5 | A voter shares the app from the top bar through the Web Share API, or copies the link where it is unavailable, and the shared link previews with the project's Open Graph title, description and image | VERIFIED (automated) / human check for real devices and crawlers | `ShareAction.svelte` in `VoterTopBarActions`, gated by `header.showShare` (default true) via `(voters)/+layout.svelte:58`; `navigator.share` with `dynamic.share.title/description` and the absolute localized front page, AbortError ignored, clipboard fallback with polite status. `OpenGraphTags.svelte` in the voter layout (closed screen included): og:title/description/url/image(+alt)/locale, twitter `summary_large_image`, absolute URLs; `shareImageOf` fallback shareImage -> non-WebP poster -> `static/images/share-default.png` (verified PNG 1200x630, 228 KB). Texts in all 7 catalogues. D-05 override honoured: no dimension check anywhere (`brandingUpload.ts:64` only bytes, PNG/JPEG 2 MiB); editor info text states "Recommended size 1200 x 630 pixels". E2E: server-rendered tags on `/` and `/intro`, native share stub, copy fallback, showShare off, preview fallbacks. |

**Score:** 5/5 truths verified

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|---|---|---|
| 1 | Phase-end CI evidence and re-capture of `Voter Results - Desktop/Mobile` visual baselines (changed by the share icon, A10) | Phase 229 | Operator ruling 2026-12-18; Phase 229 SC1 (full run, baselines regenerated in the visual container) |

### Required Artifacts

| Artifact | Expected | Status | Details |
|---|---|---|---|
| `packages/app-shared/src/data/schemas/storedPartnerLogo.schema.ts` | partner logo schema | VERIFIED | substantive, imported by storedCustomization schema |
| `packages/app-shared/src/data/schemas/storedCustomization.schema.ts` | adminPoster, shareImage, partnerLogos | VERIFIED | lines 65-69 |
| `apps/supabase/supabase/migrations/00035_public_posters.sql` + `schema/106-app-settings.sql` | four images public | VERIFIED | function and comment updated in both; grant unchanged |
| `apps/frontend/src/lib/api/adapters/supabase/utils/parsePartnerLogos.ts` | locale resolution | VERIFIED | wired in provider |
| `apps/frontend/src/lib/dynamic-components/introSteps/IntroSteps.svelte` | shared steps | VERIFIED | used on `/intro` and `/` |
| `apps/frontend/src/lib/dynamic-components/partnerLogos/PartnerLogoStrip.svelte` | strip | VERIFIED | used on `/` |
| `apps/frontend/src/lib/dynamic-components/openGraph/OpenGraphTags.svelte` | OG tags | VERIFIED | in `(voters)/+layout.svelte:91` |
| `apps/frontend/src/lib/utils/shareImage.ts` | fallback chain | VERIFIED | used by OG tags and share action |
| `apps/frontend/src/lib/dynamic-components/topBarActions/ShareAction.svelte` | share button | VERIFIED | in VoterTopBarActions |
| `apps/frontend/static/images/share-default.png` | static fallback | VERIFIED | PNG 1200x630 |
| `apps/frontend/src/lib/admin/branding/components/PartnerLogoList.svelte`, `PartnerLogoForm.svelte`, `lib/server/branding/partnerLogoActions.ts` | editor | VERIFIED | wired in `routes/admin/(protected)/branding/` |
| `routes/admin/login/+page.svelte`, `routes/contestant/login/+page.svelte` | posters | VERIFIED | |
| `tests/tests/specs/perm/perm-front-page.spec.ts` | 12 tests | VERIFIED | 12 in run results |

### Key Link Verification

| From | To | Via | Status |
|---|---|---|---|
| stored `partnerLogos` | `AppCustomization.partnerLogos` | `resolveCustomization` -> `parseStoredPartnerLogos` | WIRED |
| `get_public_app_settings` | closed-project login posters | `PUBLIC_CUSTOMIZATION_KEYS` in provider | WIRED |
| `header.showShare` | `ShareAction` | voter layout `useTopBar({actions:{share}})` -> `topBarSettings.current.actions.share` | WIRED |
| `frontPage.skipIntro` | Start href | `introContinueRoute` | WIRED |
| translation overrides | OG title/description, share payload | `t('dynamic.share.*')` | WIRED (E2E asserts overridden text) |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|---|---|---|---|---|
| Front page poster/strip | `appCustomization.current` | Supabase `app_settings.customization` via provider | yes (perm-front-page seeds and asserts) | FLOWING |
| OpenGraphTags | `shareImageOf(customization)` | same | yes, three fallback tiers asserted | FLOWING |
| Admin login | `adminPoster` | row or `get_public_app_settings` | yes (perm-closed-project, perm-branding-editor) | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|---|---|---|---|
| Type/Svelte check | `yarn workspace @openvaa/frontend check` | 2898 files, 0 errors, 0 warnings | PASS |
| Share image, partner parse, OG, top bar, strip, steps, branding route | `npx vitest run` on 9 files | 116/116 | PASS |
| Login pages and voter page tests | `npx vitest run src/routes/admin/login src/routes/contestant/login ...` | 128/128 | PASS |
| app-shared schemas | `npx vitest run src/data/schemas` | 282/282 | PASS |
| Default suite size | `playwright test -c tests/playwright.config.ts ./tests --grep-invert @probe --list` | 1127 tests, 151 projects | PASS (equals 222-full-6 1111 + 16) |

### E2E Evidence (recorded runs, not re-run)

| Run | Head | Result | Status |
|---|---|---|---|
| `tests/e2e-runs/223-close-perm-closed-project` | 93191c052 | results.json: expected 1127, unexpected 0, flaky 0, skipped 0; 151 projects; exit 0, wrapper-exit 0; no VOID marker | PASS |
| `tests/e2e-runs/223-close-perm-question-video` | 93191c052 | 573/573, 106 projects | PASS |
| `tests/e2e-runs/223-close-perm-front-page` | 7c75cc370 | 448/448, 43 projects | PASS |

Arithmetic: 222-full-6 = 1111 (222-16-SUMMARY line 43) + data-setup-perm-front-page 1 + perm-front-page 12 + data-teardown-perm-front-page 1 + perm-branding-editor 2 = 1127; the listed default suite (excluding @probe) today is 1127 in 151 projects, and the perm-closed-project closure ran all 1127, so it is a complete green run of the phase head. The 222-full-6 run directory is not present locally; the 1111 baseline is taken from the 222-16 record.

### Probe Execution

Not applicable: the phase declares no probe scripts.

### Requirements Coverage

| Requirement | Description | Status | Evidence |
|---|---|---|---|
| FRONT-01 | Front page on branding store, keeps test ids | SATISFIED | Truth 1 |
| FRONT-02 | Steps list, Start skips `/intro` by setting | SATISFIED | Truth 2 |
| FRONT-03 | Partner logo strip per locale with alts | SATISFIED | Truth 3 |
| FRONT-04 | Contestant/Admin login use branding, own admin poster | SATISFIED | Truth 4 |
| BAR-05 | Share via Web Share API / copy, per-project OG | SATISFIED (real-device/crawler check pending) | Truth 5 |

No orphaned requirements: REQUIREMENTS.md maps exactly these five to Phase 223.

### Operator Overrides from CONTEXT

| Override | Implemented | Evidence |
|---|---|---|
| D-05: 1200x630 recommended, not enforced | yes | no dimension check in `brandingUpload.ts`; info text in `messages/*/adminApp.branding.json` (`shareImageInfo`) |
| D-07: voter poster public before launch | yes | `00035_public_posters.sql` answers `poster` (and contestant/admin posters, share image); function comment rewritten; pgTAP 38 per 223-02 |

### Anti-Patterns Found

None. Added lines under apps/, packages/, tests/ in `40c5b0845..592357893` contain no TBD/FIXME/XXX/TODO/HACK and no placeholder text (the only "placeholder" match is a dev-seed doc comment about placeholder storage paths).

Info: the front page's Start `href` is computed from `dataRoot.constituencyGroups`; in a no-script render before election data loads it falls back to Elections even for a project that starts from a constituency group. The Elections step forwards the voter, and with script the href updates on hydration, so this is not a gap.

### Human Verification Required

1. **Real share sheet and clipboard** - Share from the top bar on iOS Safari, Android Chrome and a desktop browser without `navigator.share`. Expected: native sheet with title, description and localized front-page URL; otherwise "Link copied" for about 4 s. Why human: E2E stubs the API.
2. **Real link previews** - Paste a deployed voter link into Slack/WhatsApp/Facebook debugger/LinkedIn inspector, with and without a share image. Expected: project title, description and image per the fallback chain. Why human: external crawlers, needs deployed ORIGIN.
3. **Front page visual quality** - Steps and partner strip at 320/390 px/desktop, light and dark. Why human: layout quality not asserted.
4. **Shrunken header logo** - Question page with video at 320 px and a wide logo. Expected: logo scales proportionally and stays recognisable. Why human: design judgement on 93191c052.
5. **Assumptions A1-A12** - Operator confirms planning assumptions (A1 header-only logo on login pages, A2 share image public for closed projects, etc.). Why human: recorded as "operator to confirm".

### Gaps Summary

No gaps. Every success criterion and requirement is implemented, wired, fed real data and covered by green browser tests in a run that covers the whole default suite (1127/1127). The phase-end CI evidence and the two voter-results baseline re-captures move to Phase 229 under the operator's ruling. Status is human_needed only because of the device, crawler, visual and assumption-confirmation checks above.

---

_Verified: 2026-12-19_
_Verifier: Claude (gsd-verifier)_
