---
phase: 220-admin-branding-editor-and-branded-account-mail
plan: 03
subsystem: app-shared, dev-seed, frontend
tags: [branding, poster, alt, localization, a11y, schema, dev-seed, package]
status: complete
requires:
  - 220-01 (app-shared at its current build)
  - 219-02 (StoredCustomizationSchema, validateStoredCustomization)
  - 219-08 (dev-seed writer customization passes)
provides:
  - "`StoredPosterSchema` / `StoredPoster` (app-shared): a poster's `alt` is a locale object; `poster` and `contestantPoster` use it"
  - "`TemplatePosterRef` (dev-seed): a template poster's `alt` is a locale object, passed through unchanged by `resolveBrandingAssets`"
  - "`parseStoredPoster(stored, supabaseUrl, locale, defaultLocale)` (frontend adapter): the poster `Image` with its alt in one locale"
  - "`PosterImage` `alt?: string | null` prop: rendered when non-empty, decorative (`alt=\"\"`) otherwise"
affects: [220-04, 220-08, 220-10]
tech-stack:
  added: []
  patterns:
    - "A stored image variant with a localized member is `StoredImageSchema.extend(...)`, which keeps the top level strict and the nested `focalPoint` strict"
key-files:
  created: []
  modified:
    - packages/app-shared/src/data/schemas/storedImage.schema.ts
    - packages/app-shared/src/data/schemas/storedImage.schema.test.ts
    - packages/app-shared/src/data/schemas/storedCustomization.schema.ts
    - packages/app-shared/src/data/schemas/storedCustomization.schema.test.ts
    - packages/app-shared/src/settings/theme/validateCustomization.test.ts
    - packages/dev-seed/src/brandingAssets.ts
    - packages/dev-seed/tests/writerCustomization.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/parseStoredCustomization.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts
    - apps/frontend/src/lib/components/posterImage/PosterImage.svelte
    - apps/frontend/src/lib/components/posterImage/PosterImage.type.ts
    - apps/frontend/src/lib/components/posterImage/PosterImage.svelte.test.ts
    - apps/frontend/src/routes/(voters)/+page.svelte
    - apps/frontend/src/routes/contestant/login/+page.svelte
    - apps/frontend/src/routes/contestant/login/page.svelte.test.ts
decisions:
  - "220-03: the posters' stored alt is a locale object (`StoredPosterSchema`); every other image, the logo and favicon included, keeps a string alt"
  - "220-03: `parseStoredPoster` falls back requested locale -> default locale -> any locale holding a text (getLocalized's order); an empty text means no alt, so the poster is decorative"
  - "220-03: `PosterImage.alt` is `string | null` (the `Image.alt` type), rendered as `alt={alt ?? ''}`"
  - "220-03: the two poster call sites read `ctx.appCustomization.current…` instead of destructuring the `appCustomization` box, to meet the plan's no-destructure grep"
metrics:
  duration: about 35 min
  completed: 2026-12-15
  tasks: 2 of 2
  files: 18
---

# Phase 220 Plan 03: Localized poster alt text (stored shape, read side, PosterImage) Summary

The Voter App's `poster` and the Contestant App's `contestantPoster` now store their alt text per locale (`StoredPosterSchema`, a strict extension of `StoredImageSchema` with `alt: Record<string, string>`); a string alt on a poster is refused by `validateStoredCustomization` at `poster.alt` and dropped alone by the read side's partial preserve. `parseStoredPoster` resolves the poster's URLs as `parseStoredImage` does and takes the alt of the current locale with the default-locale fallback; `PosterImage` renders it and stays decorative (`alt=""`) when there is none. The dev-seed template type (`TemplatePosterRef`) and writer carry the localized alt unchanged.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 RED (app-shared) | ee297b854 | test(220-03): add failing tests for the localized stored poster alt [package] |
| 1 GREEN (app-shared) | 0ef939d25 | feat(220-03): StoredPosterSchema stores the posters' alt per locale [package] |
| 1 RED (dev-seed) | a2ea44bbf | test(220-03): add failing type and writer tests for a localized template poster alt [dev-seed] |
| 1 GREEN (dev-seed) | 65f4a0c61 | feat(220-03): TemplatePosterRef carries a localized poster alt [dev-seed] |
| 2 RED | 7027b5123 | test(220-03): add failing tests for the localized poster alt on the read side and the page |
| 2 GREEN | bd2000378 | feat(220-03): posters carry their alt text in the reader's locale |
| 2 lint fix | 1d03ce566 | test(220-03): compare the resolved poster whole instead of coalescing a parse result |

## What was built

- **Task 1, app-shared.** RED: 11 failing (5 `StoredPosterSchema` cases, the full-payload case now carrying a localized poster alt, the string/object alt cases for both posters, and `validateStoredCustomization` naming `poster.alt`). GREEN: `StoredPosterSchema` + `StoredPoster` with TSDoc; `poster`/`contestantPoster` use it; the divergence list gains item 8 (posters' alt is a locale object in storage, a string in the type). `StoredImageSchema` is unchanged (`grep -c "alt: z.string()"` = 1); the barrel already re-exports the file. app-shared 503/503.
- **Task 1, dev-seed.** RED was the typecheck (the runtime test passes once app-shared is rebuilt): `TS2322` on the fixture's `alt: { en, fi }` and `TS2578` on the `@ts-expect-error` for a string alt. GREEN: `TemplatePosterRef = Omit<TemplateImageRef, 'alt'> & { alt?: Record<string, string> }` on `poster` and `contestantPoster`; `resolveBrandingAssets` already spreads the remaining members, so the alt passes through unchanged. dev-seed typecheck clean, 1332/1332.
- **Task 2.** RED: 9 failing (6 `parseStoredPoster`, the provider's localized alt, `PosterImage` carrying an alt, the contestant login describing the project's poster). The two `parseStoredCustomization` cases (localized alt kept; string alt dropped alone, one record naming `poster.alt`, no raw value) passed at RED because Task 1 had already changed the schema; they pin that behaviour. GREEN: `parseStoredPoster` in `storageUrl.ts`, used twice in `resolveCustomization`; `PosterImage` `alt` prop and docstring; both call sites pass the alt. Targeted vitest 511/511.

## Gates (at 1d03ce566)

- `yarn build`: 14/14 tasks
- `yarn lint:check`: 12/12 tasks (one pre-existing warning in `IdentityProviderGate.svelte.test.ts`, a file this plan does not touch)
- `yarn format:check`: clean
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings (3935 files)
- `yarn typecheck`: 25/25 tasks; `tests/` `tsc --noEmit`: clean
- `yarn test:unit` (whole repo): 25/25 tasks
- `yarn assert:comment-hygiene`: 0 violations

## E2E

This plan makes no E2E run of its own, per the plan and the operator's instruction. Plan 220-04, executed next on the same stack, seeds the localized alt in `perm-branding`, asserts it in the browser (red first), and makes the final `--project perm-closed-project` (whole-suite) run that covers this plan's served change; its run directories under `tests/e2e-runs/220-04-*` and its SUMMARY's deltas are this plan's browser evidence.

Evidence (from 220-04, at `9e75698b5`): `tests/e2e-runs/220-04-perm-branding-red` (red: the two `perm-branding` poster tests fail on their alt alone, 403 of 405 otherwise expected) and `tests/e2e-runs/220-04-perm-closed-project` (green whole suite: 1059/1059, 141 projects, 0 flaky, 0 did not run, not void; delta 0 and no title change against `219-full-2` and `220-01-perm-closed-project`).

## Deviations from Plan

1. **[Rule 3 - Blocking] `PosterImage.alt` typed `string | null`.** `Image.alt` is `string | null | undefined`, so `string` alone failed svelte-check at both call sites. `alt ?? ''` covers null. Commit bd2000378.
2. **[Rule 1 - Lint] parse-result coalescing in a test.** The first `parseStoredPoster` URL-equality test used `parseStoredPoster(...) ?? {}`, which the project's `no-restricted-syntax` rule refuses; the test now compares the whole resolved poster. Commit 1d03ce566.
3. **The `validateStoredCustomization` case lives in `validateCustomization.test.ts`**, beside the validator's other refusal cases, rather than in `storedCustomization.schema.test.ts`. Commit ee297b854.
4. **Call sites read through the context object.** Both pages destructured the `appCustomization` box (a stable reference, so not a defect), which the plan's acceptance grep forbids; they now read `ctx.appCustomization.current…` / `contestantCtx.appCustomization.current…`. Commit bd2000378.

## Left for plan 04

- The generated component page `apps/docs/.../generated/components/posterImage/PosterImage/+page.md` still shows the old "decorative" docstring; running `generate:component-docs` alone changed no tracked file (it writes to `apps/docs/scripts/.temp`), so the page is refreshed with the docs work of plan 04.
- `tests/tests/utils/branding.ts` `expectPoster` and its `reason:` comment (poster decorative with an empty alt) are plan 04's.

## Threat Flags

None. T-220-16 is mitigated as planned: the alt is rendered as a Svelte attribute value (escaped), and the strict schema refuses non-string locale values and unknown keys.

## Self-Check: PASSED

All 18 files exist; commits ee297b854, 0ef939d25, a2ea44bbf, 65f4a0c61, 7027b5123, bd2000378, 1d03ce566 are on `feat/voter-production-readiness`.
