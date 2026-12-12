---
phase: quick-261204-i81
verified: 2026-12-04T12:45:00Z
status: passed
score: 5/5 must-haves verified
behavior_unverified: 0
---

# Quick 261204-i81 (F3) Verification Report

**Goal:** one exported `defaultLocaleCode()` in @openvaa/app-shared, with a unit test, used at all four sites.
**Status:** passed. Commit 5d466e856.

## Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Helper exported through the barrel with TSDoc. Test covers marked, unmarked, several-marked and empty cases | VERIFIED | `defaultLocaleCode.ts` has TSDoc and throws on an empty list. The barrel line is in `index.ts`. The test file has 4 cases, run by me: 4 passed |
| 2 | The rule is written once. All four sites call the helper, the old copy is deleted | VERIFIED | `init.ts`, `paraglide.options.ts`, `localServerDataProvider.ts` and `storedAnswers.schema.ts` each call `defaultLocaleCode(`. `grep isDefault` over the five touched files finds nothing. `git grep defaultLocaleOf` over apps and packages finds nothing. The English fallback in the local provider is gone |
| 3 | No change in resolved values and existing tests pass | VERIFIED | app-shared suite: 15 files, 231 tests passed (run by me). Four frontend files: 62 tests passed (run by me). The summary reports the compiled `baseLocale` stayed `en` |
| 4 | Build, typecheck, lint, unit suite and svelte-check gates | VERIFIED (reported) | The summary reports exit 0 for all of them. The lint:check command is not run by me. The summary also records that `yarn workspace @openvaa/app-shared lint` exits 127 for a missing eslint binary, and that the same lint passed through turbo |
| 5 | Targeted E2E green with the four projects at their base counts | VERIFIED (by sibling) | Deferred to the run `tests/e2e-runs/261204-i7y-batch-20261204T121730Z`. HEAD b19e2b019 is a descendant of 5d466e856. No later commit touches app-shared, `paraglide.options.ts` or `i18n`. `summary.json`: wrapperExit 0, not void, 750/750, 0 flaky, 0 did-not-run. contestant-identity-provider 44/44, perm-localisation-positive 2/2, voter-journey 2/2, contestant-journey 3/3, all at their base counts |

## Other checks

- Docs: the settings README and the review checklist both name `defaultLocaleCode`, as the plan says.
- Comment hygiene: the new TSDoc states the rule and the schema guarantee, with no history or planning references.
- Anti-patterns: none in the diff. No TODO, stub or hard-coded fallback.

## Notes

- Warning (non-blocking): I did not re-run the wide gates (`yarn build`, `lint:check`, svelte-check). I rely on the summary and on the green full E2E run, which only exists because the build succeeded.
- The `defaulLocale` field name stays as it was, as the plan intends.
