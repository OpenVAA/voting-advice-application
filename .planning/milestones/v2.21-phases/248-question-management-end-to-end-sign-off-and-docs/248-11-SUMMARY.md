---
phase: 248-question-management-end-to-end-sign-off-and-docs
plan: 11
subsystem: admin-questions
tags: [admin-app, question-management, i18n, locale-names, e2e, uat-gap, close-01]
requires: [248-08, 248-09]
provides:
  - "projectLocaleNames(uiLocale): the project locales named in the UI locale through localeNames, default first"
  - "Question management (editor, category form, status, list, import preview, rows, change tables, import and export dialogs) names languages in the interface's language, reactively"
  - "admin-questions E2E expectations derived from Intl.DisplayNames in the page's locale"
affects: [248-12, 248-17]
tech-stack:
  added: []
  patterns:
    - "Language names in Admin UI text: a $derived of projectLocaleNames(ctx.locale) (or localeName/localeNames), never staticSettings.supportedLocales[].name, which is only the helper's fallback"
key-files:
  created:
    - .planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/evidence/248-11-e2e.md
  modified:
    - apps/frontend/src/lib/admin/questions/readinessMessages.ts
    - apps/frontend/src/lib/admin/questions/readinessMessages.test.ts
    - apps/frontend/src/lib/admin/questions/import/importMessages.ts
    - apps/frontend/src/lib/admin/questions/components/QuestionForm.svelte
    - apps/frontend/src/lib/admin/questions/components/QuestionForm.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/components/CategoryForm.svelte
    - apps/frontend/src/lib/admin/questions/components/CategoryForm.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/components/QuestionStatus.svelte
    - apps/frontend/src/lib/admin/questions/components/QuestionStatus.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/components/QuestionCategorySection.svelte
    - apps/frontend/src/lib/admin/questions/import/components/ImportPreview.svelte
    - apps/frontend/src/lib/admin/questions/import/components/ImportRow.svelte
    - apps/frontend/src/lib/admin/questions/import/components/ImportChangeTable.svelte
    - apps/frontend/src/lib/admin/questions/import/components/ImportChangeTable.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/import/components/ImportDialog.svelte
    - apps/frontend/src/lib/admin/questions/import/components/ExportDialog.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/+page.svelte
    - tests/tests/specs/admin/admin-questions.spec.ts
decisions:
  - "projectLocaleNames takes a required UI locale and returns names for projectLocales() (default first) through localeNames; the endonyms of staticSettings remain only as localeName's fallback"
  - "importMessages' languageName keeps the caller's map first and falls back to localeName(code, ctx.locale), so the import has no Intl.DisplayNames of its own"
metrics:
  duration: "about 2 h 20 min (runs 13.4 + 12.3 + 70.6 min)"
  completed: 2026-12-17
  tasks: 2
  files: 19
---

# Phase 248 Plan 11: Language names in the UI language Summary

With the Admin App in English, question management now says Finnish and Swedish, not Suomi and Svenska, everywhere it names a language: the editor's and category form's field labels, the missing-translation lines, readiness reasons, error messages, the questions list, the import preview, its rows and change tables, and the import and export dialogs. In Finnish the same places read suomi and ruotsi. Every caller reads the names as a `$derived` of `ctx.locale`, so changing the UI locale renames them without reloading data (UAT gap 7, question-management half; 248-12 does the language selector and the contestant account).

## What was done

- **Task 1** (`170ad3a75`): `projectLocaleNames(uiLocale: string)` delegates to `localeNames(projectLocales(), uiLocale)` (248-09's helper). The ten callers (`QuestionForm`, `CategoryForm`, `QuestionStatus`, `QuestionCategorySection`, `ImportPreview`, `ImportRow`, `ImportChangeTable`, `ImportDialog`, `ExportDialog`'s two inline calls, the questions list page) read `$derived(projectLocaleNames(ctx.locale))` through their existing context handle; `LOCALE_NAMES`/`LOCALES` became the derived `localeNames`/`locales`, `LOCALE_CODES` stays constant, and downstream props (LocalizedField `locales`, ChoiceEditor `localeNames`, error messages, missing lines, `messageContext`) follow. `importMessages`' `languageName` falls back to `localeName(code, ctx.locale)` instead of its own `Intl.DisplayNames`. Unit tests: two new `readinessMessages` cases (names per UI locale derived from `Intl.DisplayNames`; Finnish in `en`, suomi in `fi`) red first, then green; a new `QuestionStatus` case that changes the fake context's `$state` locale after mounting and expects the Finnish names; four component tests that asserted the mocked endonyms now derive their expectations from `Intl.DisplayNames` in the fake context's locale (`ImportChangeTable`'s context is `fi`, so its fields now read englanti and suomi).
- **Task 2** (`c34c2a29b`, `646b6911e`): `admin-questions.spec.ts` derives every expected language name with one `languageName(code, uiLocale = 'en')` helper over `Intl.DisplayNames` (`languageList`, `missingIn`, `nameNotReady`, `defaultLocaleName`, `fieldInLanguage`, the list test's readiness line and the two `da` names); behaviour assertions unchanged. New test `editor: language names are in the interface's language: Finnish and Swedish in English, suomi and ruotsi in Finnish` opens `q-ordinal`'s editor in `en`, then with the `fi` prefix, and asserts each question-name input's accessible name is the catalogue's `{field} ({language})` with the derived name and not the endonym. Red, pre and targeted green runs below; evidence in `evidence/248-11-e2e.md`.

## Runs and deltas

| Run | HEAD | Exit | Counts | Wall clock |
| --- | --- | --- | --- | --- |
| `tests/e2e-runs/248-11-red` | `170ad3a75` + Task 1's `apps/` files restored from its parent, new spec | 1 | 96: 91 passed, 5 failed (the new test and four re-derived expectations, each on a language name), 0 did not run | 13.4 min |
| `tests/e2e-runs/248-11-pre` | `170ad3a75` + new spec | 0 | 96/96 | 12.3 min |
| `tests/e2e-runs/248-11-green` | `c34c2a29b` (last code commit) | 0 | 998/998, 123 projects, 0 failed, 0 flaky, 0 did not run | 70.6 min |

None void; applied versions `verdict=OK` for each. `--project admin-access` covers every `admin-*` project and `perm-question-drafts`; every changed caller is under `routes/admin` or `lib/admin`, so no contestant or voter project needed a run. Project pins against `248-full`: exit 0, REMOVED empty, ADDED = 248-08's two `layout:` titles and this plan's one. Deltas: admin-questions +1 (94 against 93). Cumulative gap-plan deltas: admin-access +2, admin-questions +1; full-suite expectation 1155.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Component unit tests asserted the mocked endonyms**
- **Found during:** Task 1
- **Issue:** `QuestionForm`, `CategoryForm`, `QuestionStatus` and `ImportChangeTable` unit tests expected the names their mocked `supportedLocales` gave (`Lang-sv`, `Suomi`, `English`), which the plan's file list did not name.
- **Fix:** each derives its expectations from `Intl.DisplayNames` in its fake context's locale through a local `lang()`; `QuestionStatus` also gained the reactive locale-change case.
- **Commit:** `170ad3a75`

**2. Pull before push with the uncommitted spec**
- After the Task 1 commit `git pull --rebase` refused because the spec edit was uncommitted (the red run needed it in the tree). Instead `git fetch` showed the remote branch was an ancestor of HEAD and the push went ahead; later commits pulled and pushed as the plan says. No `git stash` was used.

## Gates

- `npx vitest run src/lib/admin src/routes/admin`: 105 files, 1563 tests passed
- `yarn workspace @openvaa/frontend test:unit`: 520 files passed, 1 skipped; 14434 tests passed, 33 skipped
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings
- `yarn typecheck:tests`: exit 0
- Prettier and ESLint on every touched file: clean
- `yarn assert:comment-hygiene`, `assert:admin-literals`, `assert:admin-kit-markup`: 0 findings
- No `projectLocaleNames()` without a UI locale under `lib/admin` or `routes/admin`
- Staged-path guard: empty before every commit; no v2.20-owned file changed

## Open items for 248-17's Human re-check

- Look at the editor, category form, questions list, import preview and export dialog in en and fi: languages read Finnish/Swedish and suomi/ruotsi; switch the UI locale on a page and see the names change without a reload.
- Names in Finnish, Swedish and other locales come lower-case from ICU (suomi, ruotsi) per each language's convention; in labels such as "Kysymys (suomi)" the operator may prefer that or a capitalised form.
- The import's stored-unserved-language notices name languages the project does not serve (for example Danish) by the same helper; unchanged in wording.

## Known Stubs

None.

## Threat Flags

None: language names are public text from the runtime's ICU, with the 248-09 fallback (T-248-24).

## Self-Check: PASSED

Files: `evidence/248-11-e2e.md` and every modified source file exist. Commits: `170ad3a75`, `c34c2a29b`, `646b6911e` are in the history.
