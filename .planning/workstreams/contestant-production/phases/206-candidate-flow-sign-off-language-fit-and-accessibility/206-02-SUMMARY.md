---
phase: 206-candidate-flow-sign-off-language-fit-and-accessibility
plan: 02
subsystem: e2e-tests
tags: [e2e, i18n, fixtures, locale, I18N-11]
requires:
  - "206-01: evidence/206-run-check.py, tests/e2e-runs/206-db-check.sh"
provides:
  - "localePath(locale): the locale URL prefix in one place (tests/tests/utils/localePath.ts), unit-tested"
  - "expectDocumentLocale(page, locale): the non-en lang poll in one place (tests/tests/utils/documentLocale.ts)"
  - "a trailing `locale = 'en'` on every open, navigation and path/copy step of twelve contestant page objects"
  - "contestantSetPasswordGate.expectPasswordErrorShown(locale)"
affects: [206-03, 206-04, 206-06, every consumer of the twelve fixtures]
tech-stack:
  added: []
  patterns:
    - "address = localePath(locale) + buildRoute({ route, locale }) (or buildEntityLessRoute), then expectDocumentLocale(page, locale) after the step's own wait"
    - "a path or copy assertion takes the locale of the screen it judges as a trailing `locale = 'en'` parameter; no fixture keeps the locale as state"
key-files:
  created:
    - tests/tests/utils/localePath.ts
    - tests/tests/utils/localePath.test.ts
    - tests/tests/utils/documentLocale.ts
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-02-runs.md
  modified:
    - tests/tests/fixtures/contestant/contestantLoginPage.fixture.ts
    - tests/tests/fixtures/contestant/contestantRegisterPage.fixture.ts
    - tests/tests/fixtures/contestant/contestantForgotPasswordPage.fixture.ts
    - tests/tests/fixtures/contestant/contestantEmailSentPage.fixture.ts
    - tests/tests/fixtures/contestant/contestantIdentityProviderError.fixture.ts
    - tests/tests/fixtures/contestant/contestantSetPasswordGate.fixture.ts
    - tests/tests/fixtures/contestant/contestantPasswordResetPage.fixture.ts
    - tests/tests/fixtures/contestant/contestantProfilePage.fixture.ts
    - tests/tests/fixtures/contestant/contestantPreviewPage.fixture.ts
    - tests/tests/fixtures/contestant/contestantQuestionsOverviewPage.fixture.ts
    - tests/tests/fixtures/contestant/contestantQuestionPage.fixture.ts
    - tests/tests/fixtures/contestant/contestantQuestionsAllPage.fixture.ts
decisions:
  - "206-02: the non-en lang poll lives in one helper, expectDocumentLocale (tests/tests/utils/documentLocale.ts), kept apart from localePath.ts so the vitest-collected helper imports nothing of Playwright; it returns at once for en"
  - "206-02: path and copy assertions take the locale as an explicit trailing parameter (default 'en'), not as state the open step records"
  - "206-02: contestantQuestionPage has no open step (it is reached through contestantQuestionsOverviewPage.goToQuestion), so its threaded step is expectSaveReason(shown, locale); expectSaveLabel stays English (its words are the English label's)"
  - "206-02: contestantSetPasswordGate.expectPasswordErrorShown(locale) is added because contestantPasswordSetter.expectFieldError('password') asserts no text; it uses toContainText, since the inline error renders an emoji before the message"
metrics:
  duration: "about 1 h 25 min (one covering E2E run of 63 min)"
  completed: 2026-12-05
  tasks: 3
  files: 16
---

# Phase 206 Plan 02: The locale through the contestant page objects Summary

Twelve contestant page objects can now open their screens in any locale (`localePath(locale) + buildRoute(...)`, then a `document.documentElement.lang` poll for a non-en locale), and their path and copy assertions follow it; with the default `'en'` every step behaves as before, and one covering `perm-closed-project` run went 973/973 green with every project equal to `209-full-2`.

## What was done

- **Task 1** (`17f2c44d5`): `tests/tests/utils/localePath.ts` (`localePath`, TSDoc) and `localePath.test.ts` (en `''`, fi `/fi`, sv `/sv`; 3 passed). `tests/tests/utils/documentLocale.ts` (`expectDocumentLocale`). The signed-out fixtures:
  - `contestantLoginPage`: `goToPage`, `signInFromCold`, `openEntryDirectly`, `expectEndedOnEntry`, `expectOnEntry`, `openSettingsWithNoSession`, `expectLedToSettings`, `openSignIn` (its inline prefix expression replaced), `openSignInDirectly`, `followForgotPassword`, `followNoPasswordYet` and `expectPasswordServedMasked` take `locale = 'en'`.
  - `contestantRegisterPage`: `open` (inline prefix replaced, poll added), `openDirectly`, `openEmailEntryDirectly`, `openCodeSignInDirectly` and `followNoPasswordYet`.
  - `contestantForgotPasswordPage.open`.
  - `contestantEmailSentPage`: `openDirectly`, and `expectSupportThenResendInBody(locale)`, whose support sentence, link words, help-link path and actions-region name are read for the locale. The two now-unused module constants are removed, and `EMAIL_SENT_MESSAGES` comes from `emailSentMessagesOf('en')`.
  - `contestantIdentityProviderError`: `open(code, locale)`, `expectShown(errorClass, locale)` (sentence through `messageOf(..., locale)`), and `expectTryAgain`, `expectReturn`, `expectReturnWithoutTryAgain` and `expectSupportInSentence`, whose three link paths and link words follow the locale.
- **Task 2** (`47b24b1b0`):
  - `contestantSetPasswordGate`: `open`, `openProtectedPageDirectly`, and the new `expectPasswordErrorShown(locale)`.
  - `contestantPasswordResetPage.openDirectly`, `contestantProfilePage.open`, `contestantPreviewPage.open`, `contestantQuestionsAllPage.open`.
  - `contestantQuestionsOverviewPage.goToPage(locale)` builds `localePath(locale) + buildEntityLessRoute({ route: 'ContestantAppQuestions', locale })` instead of the literal `/en/contestant/questions`, and has a Surface line now.
  - `contestantQuestionPage.expectSaveReason(shown, locale)`.
  - Surface lines and TSDoc `@param locale` on every changed step.
- **Task 3** (`c7340be52`): the consumer map and the covering run, recorded in `evidence/206-02-runs.md`.

Checks: `yarn typecheck:tests` exit 0; eslint on every touched file clean (one import order fixed by `--fix`); prettier clean; `yarn assert:comment-hygiene` 0 violations; `yarn vitest run --config tests/vitest.config.ts tests/tests/utils/localePath.test.ts` 3/3.

Acceptance greps:
- `grep -n "locale: 'en'"` on the twelve fixtures prints nothing. Only `locale = 'en'` defaults remain, including `openSignIn`'s destructured `{ redirectTo, locale = 'en' }`.
- `grep -l "localePath(" tests/tests/fixtures/contestant/*.fixture.ts | wc -l` prints 11: every touched fixture but `contestantQuestionPage`, which has no address.
- `grep -c '/en/contestant/questions' …QuestionsOverviewPage.fixture.ts` prints 0.
- The default `--list` total is unchanged: `Total: 976 tests in 158 files` before and after, and the title lists are identical once line numbers are stripped.

## E2E

| Run | Command | Result |
|---|---|---|
| `tests/e2e-runs/206-02-perm-closed-project` (`run-dir covering`) | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up; bash tests/e2e-runs/206-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/206-02-perm-closed-project --no-db-reset --no-watch --project perm-closed-project'` at `47b24b1b0` | exit 0, non-void, restore ok; 973/973 (0 failed, flaky, skipped, did not run) in 137 projects |

The `perm-closed-project` closure is the whole default suite, so all 46 default-run consumer projects ran in it. `_probes` is the only consumer outside it, and the default run excludes it. No consumer needed a run of its own.

**Deltas against `209-full-2`:** every project +0 (table in the evidence). Summed with earlier plans: 206-01 +0, and no 207 plan has a SUMMARY yet, so the phase total is +0. **Title pins:** none added, renamed or removed. `admin-account-flows.spec.ts:161` did not recur (25/25).

**Deployed smoke:** `contestantLoginPage` reaches `test:e2e:deployed` through `tests/tests/deployed/contestant.smoke.ts` → `signInFromCold(email, password)`. The default `'en'` opens the same unprefixed address as before, with no `lang` poll, so a deployed instance with another base locale behaves exactly as before.

## Contestant-dir check

Not applicable: no file under `apps/` is touched.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Shared helper] The lang poll is one helper, not twelve copies**
- **Found during:** Task 1
- **Issue:** The plan has every threaded open step poll `lang` for a non-en locale. Inlining the `expect.poll` form in twelve fixtures would duplicate it about twenty times.
- **Fix:** `tests/tests/utils/documentLocale.ts` exports `expectDocumentLocale(page, locale)`, which returns at once for `en`. It is a file of its own so that `localePath.ts`, which vitest collects with its test, imports nothing of Playwright.
- **Commit:** `17f2c44d5`

**2. [Plan wording] More login steps threaded than the `<interfaces>` list names**
- The acceptance grep requires that no `locale: 'en'` remain inside a step body. `signInFromCold`, `openSettingsWithNoSession`, `expectLedToSettings` and `expectPasswordServedMasked` in `contestantLoginPage`, and `openEmailEntryDirectly` and `openCodeSignInDirectly` in `contestantRegisterPage`, therefore take `locale = 'en'` too. `expectLedToSettings` keeps its strip of a leading `/en`, which removes nothing from a `/fi` or `/sv` path.

**3. [Plan wording] `contestantQuestionPage` has no open step**
- The question page is reached through `contestantQuestionsOverviewPage.goToQuestion`, a client navigation that keeps the overview's locale. Its locale-dependent copy step, `expectSaveReason`, is the one threaded. `expectSaveLabel` matches the English words `Continue`/`Return` and stays English. A non-en test that needs it must read the label from the catalogue.

**4. [Plan wording] Copy steps not on an open path keep English**
- Module-level English constants that other steps assert stay as they are: the register page's mode and field errors, the email-sent intro and status sentences, and the profile and question pages' English labels. The plan threads the open and navigation steps and the path and copy assertions named in `<interfaces>`. Plan 03 should give any of these steps a `locale` when a fi/sv twin calls it (see Notes).

## Operator decisions

None. `206-OPERATOR-DECISIONS.md` was not created.

## Notes for later plans

- Open a screen with `<fixture>.open*(…, locale)`. For a non-en locale the step waits until `document.documentElement.lang` equals it, so a redirect that dropped the prefix shows as a poll timeout at that step.
- The steps that take a locale beyond the open steps are:
  - `contestantLoginPage`: `followForgotPassword`, `followNoPasswordYet`, `expectEndedOnEntry`, `expectOnEntry` and `expectLedToSettings`.
  - `contestantRegisterPage.followNoPasswordYet`.
  - `contestantEmailSentPage.expectSupportThenResendInBody`.
  - `contestantIdentityProviderError`: `expectShown`, `expectTryAgain`, `expectReturn`, `expectReturnWithoutTryAgain` and `expectSupportInSentence`.
  - `contestantQuestionPage.expectSaveReason`.
  - `contestantSetPasswordGate`: `expectTitle` and `expectPasswordErrorShown`.
- Steps that still assert English copy, to thread when a fi/sv test calls them:
  - `contestantRegisterPage`: `expectIdentityProviderPanel`, `expectEntityTypesError`, `expectFieldError`, `expectCodeUnconfirmed` and the registered-notice steps.
  - `contestantEmailSentPage`: `expectAddressInFirstSentence` and `expectStatus`.
  - `contestantQuestionPage.expectSaveLabel`.
  - `contestantProfilePage`: the required badge and the Save label.
- `continueWithCode` (plan 03 (c)) was not part of this plan's files. Plan 03 adds its `locale`.
- A covering `perm-closed-project` run is the full default suite here (973 tests, 63 min with `E2E_SLOW_HOST`).

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: tests/tests/utils/localePath.ts, tests/tests/utils/localePath.test.ts, tests/tests/utils/documentLocale.ts
- FOUND: evidence/206-02-runs.md (`run-dir covering: tests/e2e-runs/206-02-perm-closed-project`)
- FOUND commits: 17f2c44d5, 47b24b1b0, c7340be52
- `206-run-check.py … covering --green --project perm-contestant-nominations=164 --project contestant-entry-phone=28 --project contestant-identity-provider=44 --project contestant-entry-scan=45`: PASS
- `git status --porcelain -- apps packages tests`: empty
