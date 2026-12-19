---
phase: 248-question-management-end-to-end-sign-off-and-docs
plan: 03
subsystem: admin-i18n-rendered-scan
tags: [i18n, e2e, admin-app, close-02, a11y-scan]
requires:
  - phase: 248-02
    provides: "Admin load errors as t('error.404') / t('error.500') and the front-page Jobs label from the catalogue"
provides:
  - "tests/tests/utils/englishLeakScan.ts: findEnglishLeaks (pure) and expectNoEnglishLeak(page, locale, label, options)"
  - "admin-a11y-scan: two locale tests (fi, sv) over the nine protected pages"
  - "admin-questions: one fi locale test over the editor, new-question, category, new-category pages, export dialog, import preview and the unknown question's 404 page"
  - "question-info and argument-condensation question-load banners from the catalogue"
affects: [248-04, 248-07]
tech-stack:
  added: []
  patterns:
    - "Rendered-locale scan: page strings compared against the English catalogue values the locale translates differently; data regions excluded by test id"
    - "Question page objects build the locale prefix (localePath) into their addresses"
key-files:
  created:
    - tests/tests/utils/englishLeakScan.ts
    - tests/tests/utils/englishLeakScan.test.ts
    - .planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/evidence/248-03-e2e.md
  modified:
    - tests/tests/specs/admin/admin-a11y-scan.spec.ts
    - tests/tests/specs/admin/admin-questions.spec.ts
    - tests/tests/fixtures/admin/adminQuestions.fixture.ts
    - tests/playwright.config.ts
    - apps/frontend/src/routes/admin/(protected)/question-info/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/argument-condensation/+page.svelte
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.questionInfo.json
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.argumentCondensation.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
decisions:
  - "A page string that is itself a value of the locale's catalogue (at any key) is not a leak, so an English value at one key that coincides with the locale's translation at another is not reported"
  - "SEED_TEXT_ALLOWLIST stays empty: no green-tree run flagged seed text"
  - "createAdminQuestionsList / createAdminQuestionEditorPage / createAdminQuestionCategoryPage prefix their addresses with localePath(locale); en (the base locale) is unchanged"
metrics:
  duration: "about 2 h 10 min (targeted runs of 2.7, 14.5, 3.9, 15.0 and 73.6 min)"
  completed: 2026-12-16
  tasks: 3
  files: 25
---

# Phase 248 Plan 03: Rendered English-leak scan and tool banners Summary

A rendered scan, `expectNoEnglishLeak`, now fails any Admin page in fi or sv that shows an English catalogue string the locale translates differently (or an English fallback such as `Not found`); three `locale:` tests use it over the nine protected pages (fi, sv) and the seven question-management views including the translated 404 page (fi), and the question-info and argument-condensation banners show a catalogue message instead of a raw exception.

## What was built

- **Helper** (`tests/tests/utils/englishLeakScan.ts`): `findEnglishLeaks(strings, locale, options)` flattens `messages/en` and `messages/<locale>` to dotted keys (or takes an injected catalogue), keeps the scanned namespaces (default `adminApp.`, `common.`, `error.`, `components.`), drops values holding `{` or `<`, normalises whitespace, ignores strings with fewer than two letters and allowlisted strings, and reports a string equal to an English value whose locale value differs, unless the string is itself a locale value; plus the fixed fallbacks `Not found`, `Internal server error`, `Unknown error`, `/^Error: \d{3}$/` in any non-English locale. `expectNoEnglishLeak` reads visible text nodes and `aria-label`/`title`/`placeholder`/`alt`, skipping elements inside a `contentTestIds` region, asserts it read some text, and fails with every leak and the page label. 15 unit tests (`yarn test:unit:tests englishLeakScan`), seen red with the module absent.
- **Tests**: `admin-a11y-scan` `locale: fi|sv — no Admin page shows an English catalogue string` (each page opened under `/fi` or `/sv`, the document locale awaited, question info with an election and Selected questions chosen); `admin-questions` `locale: in Finnish …` (owned `q-ordinal` editor, new-question page in `cat-editor`, `cat-a` page, new-category page, export dialog, import preview of the downloaded XLSX (cancelled), then a random uuid's editor address: h1 equals fi `error.404` and the page scans clean). Docblocks (Twenty tests; `locale:` case) and the project comment in `playwright.config.ts` updated; `yarn assert:a11y-scan-wiring` 0 violations.
- **Banners**: both pages keep a boolean `questionsFailed`, log the exception with `log.error` from `@openvaa/app-shared` (the pages' layouts' convention), and show `adminApp.questionInfo.errorLoadingQuestions` / `adminApp.argumentCondensation.generate.loadingQuestionsFailed`. `generate.errorLoadingQuestions` (`{error}`) removed from all seven catalogues (no other user). `translationKey.ts` regenerated; `translations.test.ts` 645/645.

## E2E

| Run | HEAD | Exit | Counts | Wall clock |
| --- | --- | --- | --- | --- |
| `tests/e2e-runs/248-03-red-a11y` (red, planted English) | `df76bc2f4` + uncommitted | 1 | 22: 20 passed, 2 failed (both locale tests: `"Jobs Monitoring" (the English value of adminApp.jobs.title)`) | 2.7 min |
| `tests/e2e-runs/248-03-red-questions` (red, planted English) | `df76bc2f4` + uncommitted | 1 | 95: 94 passed, 1 failed (the locale test: 404 heading `Not found`, expected `Sivua ei löytynyt, anteeksi!`) | 14.5 min |
| `tests/e2e-runs/248-03-pre-a11y` (pre-commit, fixed tree) | `df76bc2f4` + uncommitted | 0 | 22/22 | 3.9 min |
| `tests/e2e-runs/248-03-pre-questions` (pre-commit, fixed tree) | `df76bc2f4` + uncommitted | 0 | 95/95 | 15.0 min |
| `tests/e2e-runs/248-03-green` (`--project admin-access`, 123 projects) | `a4152fb16` | 0 | 995/995, 0 failed/flaky/skipped/did-not-run | 73.6 min |

No run void. Plants: front page line 39 `text="Jobs Monitoring"`, question load `error(404, 'Not found')`, restored with `git checkout --` before the pre-commit runs. `project-pins.mjs`: 120 projects vs `247-full` exit 0 (118 at +0, `admin-a11y-scan` +2, `admin-questions` +1, 3 ADDED, 0 REMOVED); the three `perm-question-drafts` projects vs `248-01-green` exit 0, +0.

Delta: admin-a11y-scan +2, admin-questions +1. Full-suite expectation for 248-07: 1140 + 9 + 0 + 3 = 1152.

## Commits

- `a4152fb16` fix(248-03): tool banners from the catalogue; fi and sv pages show no English catalogue string
- `314b3591e` docs(248-03): targeted E2E

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Question page objects ignored their locale parameter**
- **Found during:** Task 2
- **Issue:** `createAdminQuestionsList(page, locale)`, `createAdminQuestionEditorPage` and `createAdminQuestionCategoryPage` built their addresses with `buildRoute`, which leaves the locale out of Admin paths, so a `'fi'` page object opened the English page.
- **Fix:** each address is `localePath(locale) + buildRoute(...)`; `localePath('en')` is `''`, so every existing caller is unchanged.
- **Files modified:** `tests/tests/fixtures/admin/adminQuestions.fixture.ts`
- **Commit:** `a4152fb16`

**2. [Rule 2 - False-positive guard] A string that is a locale value is not a leak**
- **Found during:** Task 1
- **Issue:** an English value at one key can equal the locale's own translation at another key (`OK`, a loan word); reporting it would flag correct text.
- **Fix:** `findEnglishLeaks` skips any string present among the locale catalogue's values; unit-tested.
- **Commit:** `a4152fb16`

**3. Red runs show the scan at the first planted leak only.** The a11y locale tests stop at the home page, so the other eight pages' scans were first exercised in the green pre-commit run; the admin-questions red run reached the 404 step, so its six earlier scans ran clean on the red tree. No unplanned failure appeared in either red run.

The plan's execution rules say not to edit STATE.md/ROADMAP.md; the orchestrator's instruction for this run asked for them to be updated, which was followed.

## Needs native review

New strings, drafted (en final): `adminApp.questionInfo.errorLoadingQuestions` and `adminApp.argumentCondensation.generate.loadingQuestionsFailed` (same text), in fi, sv, da, et, fr, lb:

- fi: Vaalin kysymyksiä ei voitu ladata. Yritä uudelleen lataamalla sivu uudelleen.
- sv: Valets frågor kunde inte läsas in. Ladda om sidan för att försöka igen.
- da: Valgets spørgsmål kunne ikke indlæses. Genindlæs siden for at prøve igen.
- et: Valimiste küsimusi ei õnnestunud laadida. Laadi leht uuesti, et uuesti proovida.
- fr: Les questions de l’élection n’ont pas pu être chargées. Rechargez la page pour réessayer.
- lb: D’Froe vun dëser Wal konnten net geluede ginn. Luet d’Säit nei fir et nach eng Kéier ze probéieren.

## Requirements

CLOSE-02 stays Pending: 248-04 also carries it.

## Known Stubs

None. `SEED_TEXT_ALLOWLIST` is intentionally empty (no collision was observed).

## Threat Flags

None. T-248-15 mitigated (banner shows a catalogue message, the exception goes to `log.error`); T-248-16 mitigated (red runs against planted English, the read-some-text assertion, unit-tested namespaces, exclusions and allowlist).

## Self-Check: PASSED

- `tests/tests/utils/englishLeakScan.ts`, `englishLeakScan.test.ts` and `evidence/248-03-e2e.md` exist; commits `a4152fb16` and `314b3591e` are on `origin/feat/admin-content-editing`.
