---
phase: 219-runtime-per-project-branding
verified: 2026-12-14T22:45:00Z
status: human_needed
score: 5/5 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Hosted Storage CORS for an uploaded branding font (post-deploy, T-219-A1)"
    expected: "After deploying and uploading a woff2 font, the curl check in the developers' App customization page (section Hosting checks) answers 200, access-control-allow-origin: * (or the requesting origin), content-type: font/woff2, cache-control: max-age=31536000, immutable"
    why_human: "Needs a deployed hosted Supabase project; local Supabase answers with ACAO * and the local E2E already proves the font loads from storage. Documented in apps/docs/src/routes/(content)/developers-guide/configuration/app-customization/+page.md, section Hosting checks."
---

# Phase 219: Runtime Per-Project Branding Verification Report

**Phase Goal:** Each project's own colours, fonts, logos, favicon and poster images, stored in its customization, reach the voter on the first server-rendered paint, and invalid branding never breaks the app
**Verified:** 2026-12-14T22:45:00Z
**Status:** human_needed (one post-deploy check; no gaps)
**Re-verification:** No, initial verification

## Goal Achievement

### Observable Truths (ROADMAP success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | With JS disabled, project colours appear on first paint in both schemes; header and `theme-color` meta follow them; an E2E proves the default theme never flashes | VERIFIED | `ProjectTheme.svelte` emits `<style id="project-theme">` from `projectThemeCss` in `<svelte:head>` (selectors `:root:root`, `[data-theme='dark']:root`, `@media (prefers-color-scheme: dark){:root:root:not([data-theme])}`); root `+layout.svelte` emits two `theme-color` metas from `chromeTheme.{light,dark}[appSettings.header.background]`. `perm-branding.spec.ts` "the voter home paints the brand with no script (light/dark)" asserts every palette variable, font, header bg and both metas with `javaScriptEnabled: false`; both expected in `219-full-2`. |
| 2 | Uploaded woff2 fonts served with `@font-face`, preload and size-matched fallback; no third-party font host request with uploads; https stylesheet URL as documented opt-in | VERIFIED | `projectThemeCss` writes one `@font-face` per face plus a `local()` fallback face with `size-adjust`/ascent/descent/line-gap overrides; `ProjectTheme` emits `<link rel="preload" as="font" crossorigin>` for uploads, a stylesheet link for `source: 'stylesheet'`; root layout links `staticSettings.font.url` only when the project has no font. E2E "the brand font comes from storage, and no request goes to another host" asserts loaded faces, one preload request and zero foreign origins (expected). Docs § Fonts from a stylesheet carry the GDPR opt-in. |
| 3 | Light/dark logos, favicon and posters in the matching scheme, chosen in CSS or `<picture>`, not JS dark-mode state | VERIFIED | `AppLogo.svelte` uses `<picture><source media="(prefers-color-scheme: dark)">`; no `darkMode` read in AppLogo or Header. `PosterImage.svelte` uses the same media source. Favicon: second `<link rel="icon" media="(prefers-color-scheme: dark)">`. E2E favicon/poster/dark-poster tests and header-logo assertions in both schemes expected. |
| 4 | Invalid or missing branding refused on write and ignored on read; app then renders in static theme | VERIFIED | Write: `validateStoredCustomization` (schema + contrast refine) run by the dev-seed writer Pass 0c and again after upload (`packages/dev-seed/src/writer.ts:229-256`), the only app write path that exists in this phase. Read: `parseStoredCustomization` drops failing members alone; `deriveStoredTheme` catches `ThemeContrastError`/other, logs without colour values, returns `undefined` so the static theme applies. E2E "the theme alone is dropped" (JS off) expected. Residual: `bulk_import` / direct PostgREST writes bypass the validator; accepted by D-01 ("no DB-side validator"), no app-side caller writes `customization` through `bulk_import`, and the docs state the bypass and the read-side cover. |
| 5 | Branded E2E dataset with non-default brand: axe clean on voter pages in light and dark; default-brand screenshot baselines unchanged | VERIFIED | `perm-branding` template + project; six axe tests (home, question, results x light/dark) expected in `219-full-2`. No baseline image changed since the phase's first commit (only `packages/dev-seed/src/assets/branding/poster*.png` added). `219-10-visual-check` exit 0, 8/8 expected, at 301ce8a38; the only source change after it (`focusNavigationTarget.ts`) does not affect rendering. |

**Score:** 5/5 truths verified

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `packages/app-shared/src/settings/theme/validateCustomization.ts` | VERIFIED | Write schema + contrast refine; used by dev-seed writer |
| `packages/app-shared/src/data/schemas/storedFont.schema.ts`, `storedCustomization.schema.ts` | VERIFIED | `theme`/`font`/`favicon` members, upload-vs-stylesheet exclusivity, 400/700 rule |
| `apps/supabase/supabase/migrations/00027_public_branding.sql` + `tests/database/38-get-public-app-settings.test.sql` | VERIFIED | `get_public_app_settings` returns exactly `theme`, `font`, `favicon`, `publisherLogo`, `publisherName` (schema `106-app-settings.sql:113-135`) |
| `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts` | VERIFIED | `_getAppCustomization` closed-project ladder, `resolveCustomization`, `deriveStoredTheme` drop-and-log |
| `apps/frontend/src/lib/utils/color/projectThemeCss.ts`, `dynamic-components/projectTheme/ProjectTheme.svelte` | VERIFIED | Wired from root `+layout.svelte` |
| `apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte` | VERIFIED | `<picture>`; used by `Header.svelte` |
| `apps/frontend/src/lib/utils/color/ensureColors.ts` | VERIFIED | `ensureColors(…, backgrounds)`, `recolorForTheme` used in five layouts |
| `packages/dev-seed/src/templates/e2e/perm/perm-branding.ts`, `brandingAssets.ts`, writer passes | VERIFIED | Template, assets and upload/validate passes |
| `tests/tests/specs/perm/perm-branding.spec.ts` (+ setup/teardown) | VERIFIED | 14 tests, all hard assertions |
| Developers' docs `app-customization/+page.md` § Branding | VERIFIED | Members, validation, emission, stylesheet opt-in, pre-launch subset, Hosting checks |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| `+layout.ts` customization | `appCtx.appCustomization.current` | context handle | WIRED |
| root `+layout.svelte` | `ProjectTheme` | `theme`/`font` props from context | WIRED |
| root `+layout.svelte` | `theme-color` metas | `appSettings.header.background` | WIRED |
| Provider (closed project) | `get_public_app_settings` | RPC, five keys picked | WIRED |
| dev-seed writer | `validateStoredCustomization` | Pass 0c + Pass 5b | WIRED |
| `recolorForTheme` | voter/admin layouts | `contrastBackgroundsOf(theme)` | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|----------|------|--------|-----------|--------|
| ProjectTheme | theme, font | `app_settings.customization` via `scopedFrom('app_settings')` or `get_public_app_settings` | Yes (E2E compares against `deriveTheme(PERM_BRANDING_THEME)` and the stored row) | FLOWING |
| AppLogo / PosterImage / favicon | URLs | stored paths resolved to public Storage URLs | Yes (E2E reads stored row via service client) | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| app-shared units | `yarn vitest run` (packages/app-shared) | 26 files, 471 passed | PASS |
| dev-seed units | `yarn vitest run` (packages/dev-seed) | 82 files, 1343 passed | PASS |
| frontend branding/api/color units | `yarn vitest run src/lib/utils/color src/lib/dynamic-components/projectTheme src/lib/dynamic-components/appLogo src/lib/api src/lib/components/posterImage` | 48 files passed (1 skipped), 1169 passed / 33 skipped | PASS |
| frontend typecheck | `yarn check` (svelte-check, fail-on-warnings) | 3928 files, 0 errors, 0 warnings | PASS |
| Full E2E claim | read `tests/e2e-runs/219-full-2/results.json` | stats expected 1059, unexpected 0, flaky 0, skipped 0; 141 projects; `head` = 1c8f39366…; wrapper-exit 0; empty worktree-status; no VOID marker; all 14 `perm-branding` and 24 `perm-closed-project` tests expected | PASS |
| Red run cause | read `tests/e2e-runs/219-full/results.json` | 1 unexpected (`voter-journey :: full voter journey end-to-end`), 559 did not run, at 301ce8a38; fixed by `focusNavigationTarget.ts` (bcab5bf47, 1c8f39366) | consistent with SUMMARY |
| Commits after the run | `git diff --stat 1c8f39366 HEAD` | only `.planning/` files | run is valid for HEAD's code |

E2E was not run by the verifier (instruction).

### Probe Execution

No probes declared for this phase. SKIPPED.

### Requirements Coverage

| Requirement | Description | Status | Evidence |
|-------------|-------------|--------|----------|
| BRAND-01 | Per-project colours on first SSR paint, both schemes; header and `theme-color` follow; JS-off E2E | SATISFIED | Truth 1. "An administrator's colours" means the stored customization; the editor that writes it is BRAND-05 / Phase 220. |
| BRAND-02 | woff2 uploads with `@font-face`, preload, size-matched fallback, no third-party request; https stylesheet opt-in | SATISFIED | Truth 2 |
| BRAND-03 | Light/dark logo, favicon, posters chosen in CSS or `<picture>` | SATISFIED | Truth 3 |
| BRAND-04 | Invalid/missing refused on write, ignored on read, static-theme fallback | SATISFIED | Truth 4 (residual direct-DB bypass accepted by D-01 and documented) |
| BRAND-07 | Branded E2E dataset, axe clean light/dark, default screenshots unchanged | SATISFIED | Truth 5 |
| BRAND-05, BRAND-06 | Admin branding editor; branded account mail | Not in scope | Mapped to Phase 220 in REQUIREMENTS.md traceability and ROADMAP; no plan of 219 claims them. Not orphaned. |

### Specific questions from the orchestrator

**(a) Admin App branding editor.** No Phase 219 requirement or success criterion requires an editor. The editor is BRAND-05, Phase 220 SC1-SC3 ("An administrator edits the project's colours in the Admin App…"). BRAND-01's "an administrator's per-project colours" describes whose data it is, and is met by the stored `customization` column. The only references to an editor in 219 artifacts are forward-looking (D-01 lists "the Phase 220 editor"; 219-10's plan text said the validator is used by "the Admin App editor", which 219-10 corrected in docs). Belongs to Phase 220; not a 219 gap.

**(b) `recolorForTheme` re-adjusts already-adjusted colours.** Not a correctness gap against any BRAND requirement. `adjustContrast` (`packages/app-shared/src/utils/color/adjustContrast.ts`) moves a colour's luminance to reach 4.55:1 on the given background whenever it is below, so the second pass always yields a colour legible on the project's base-300, whatever the first pass did. The consequence is fidelity only: a stored colour that already passed on the project background but not on the build-time one is shifted once and then kept, so it can drift further from the stored value than necessary. No BRAND requirement speaks to category/entity colour fidelity; BRAND-07's axe scans in light and dark are green. Recorded as Info; could be tightened by re-ensuring from the stored originals in a later phase if fidelity matters.

**(c) Hosted CORS.** Docs carry it (§ Hosting checks, curl command, expected headers, symptom when missing). Classified as human_needed / post-deploy, not a gap.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `packages/dev-seed/src/supabaseAdminClient.ts` | 234 | `XXXX-XXXX-XXXX` | Info | A code-format description, not a debt marker |
| `apps/frontend/src/lib/utils/color/ensureColors.ts` | 52 | `recolorForTheme` re-adjusts from adjusted values | Info | Fidelity only; see (b) |
| `apps/frontend/src/routes/+layout.svelte` | n/a | pre-existing `TODO` comments | Info | Not introduced by this phase |

No TBD/FIXME debt markers in files changed by the phase.

### Human Verification Required

#### 1. Hosted Storage CORS for an uploaded font (post-deploy)

**Test:** After deploying and uploading a branding woff2, run the curl check in the developers' App customization page, § Hosting checks.
**Expected:** `200`, `access-control-allow-origin: *` (or the requesting origin), `content-type: font/woff2`, `cache-control: max-age=31536000, immutable`.
**Why human:** Needs the hosted Supabase project; cannot run locally. Without the header the fallback face renders, so it degrades rather than breaks.

### Gaps Summary

No gaps. All five success criteria and BRAND-01/02/03/04/07 hold in the code, are wired and data flows, and the phase full run `219-full-2` is green at 1059/1059 on 1c8f39366 with only planning files changed since. Status is human_needed only for the post-deploy hosted CORS check. Two notes for later phases: the `bulk_import`/direct-write bypass of `validateStoredCustomization` (accepted by D-01, documented), and `recolorForTheme` working from already-adjusted colours (fidelity, not contrast).

---

_Verified: 2026-12-14T22:45:00Z_
_Verifier: Claude (gsd-verifier)_
