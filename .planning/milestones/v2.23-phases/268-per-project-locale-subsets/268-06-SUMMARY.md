---
phase: 268-per-project-locale-subsets
plan: 06
subsystem: admin-questions
tags: [i18n, multi-tenant, admin, readiness, request-scope]
requires: [268-03 (the request's i18n scope carries the project's default and offered locales)]
provides:
  - projectLocales() answers the project's offered locales, the project's default first, the others in pool order, read per call
  - the five admin question and category servers read the list per request (no module-level locale value)
affects: [268-07 (the entity page's module-level constant is its own), 268-12 (docs)]
tech-stack:
  added: []
  patterns: [per-scope unit cases through runInI18nScope with setDefaultLocale/setProjectLocales]
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/admin/questions/readinessMessages.ts
    - apps/frontend/src/lib/admin/questions/readinessMessages.test.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/questions/+page.server.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/questions/page.server.test.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/questions/[questionId=uuid]/+page.server.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/questions/[questionId=uuid]/page.server.test.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/questions/[questionId=uuid]/page.svelte.test.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/questions/new/+page.server.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/questions/new/page.server.test.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/questions/new/page.svelte.test.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/questions/categories/new/+page.server.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/questions/categories/new/page.server.test.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/questions/categories/[categoryId=uuid]/+page.server.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/questions/categories/[categoryId=uuid]/page.server.test.ts
decisions:
  - "The edit actions' writer contract for a hidden locale: the changed localized column is sent whole, the stored value of a locale outside the subset carried in it (the merge keeps it), and a posted field of that locale, even an empty one, is ignored."
  - "The list page's `createdOf` takes the default locale as a parameter (`projectLocales()[0]`) rather than reading a module value."
metrics:
  duration: ~1 h 10 min (of which ~15 min E2E)
  completed: 2026-12-16
---

# Phase 268 Plan 06: Admin questions and readiness use the project's subset Summary

`projectLocales()` now answers the requesting project's offered locales with the project's default first (operator round Q7 ★), so the question and category forms, the readiness reasons and the publish checks no longer demand a pool locale outside the subset. The five admin question and category servers call it per request instead of freezing it at import (research Pitfall 3, T-268-21).

## Operator round, hand-overs
- All ★: Q6 (form posts read only the subset's fields; stored hidden keys kept by merge), Q7 (the project's default first in the admin question and category forms and readiness reasons, pool order after it).
- Paths as Phase 265-09 left them (`routes/admin/[[project=uuid]]/(protected)/questions/…`): matched the plan.
- 268-03's hand-over used as given: the request's i18n scope holds `{defaultLocale, locales}`; `getDefaultLocale()` and `getProjectLocales()` read it.

## Tasks
| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | `projectLocales()` answers the project's subset, its default first | `d4b12fe01` | readinessMessages.ts, readinessMessages.test.ts |
| 2 | The five admin servers read the locale list per request | `2d774902c` | the five `+page.server.ts`, their `page.server.test.ts`, two `page.svelte.test.ts` (constant renamed) |

## Red first
- Task 1: 3 of the 4 new cases red before the change (`['en','fi','sv']` for the `fi`/`['en','fi']` scope; `['en','fi','sv']` for the `sv` default; readiness under the subset answered `nameMissing ['sv']`). The pool case (`['en','fi','sv']`) was green on both sides by design: it pins today's answer.
- Task 2, every case red against the module-level constants:
  - `questions/page.server.test.ts`: `names a just-created category in the requesting project's default locale` (`'Economy'` vs `'Talous'`), `demands a question's name in exactly the requesting project's locales` and `demands a category's name in exactly the requesting project's locales` (422 `notReady` under the subset scope).
  - `[questionId=uuid]/page.server.test.ts`: `hands the save the requesting project's locales, its default first`; `keeps a stored name in a locale outside the project's when saving the others` (stored `sv` lost: the old constant held `sv`, so the posted empty `name.sv` removed it).
  - `new/page.server.test.ts` and `categories/new/page.server.test.ts`: `reads the name fields of exactly the requesting project's locales` (a posted `name.sv` stored under the `fi`/`en` scope).
  - `categories/[categoryId=uuid]/page.server.test.ts`: `edits exactly the requesting project's locales and keeps a stored name outside them`.
- **Hide-not-delete control:** `mergeLocalizedField` planted to drop every stored key outside `locales`. Red: `[questionId=uuid]` › `keeps a stored name in a locale outside the project's when saving the others`; `categories/[categoryId=uuid]` › `edits exactly the requesting project's locales and keeps a stored name outside them` (the two hidden-key cases), plus `categories/[categoryId=uuid]` › `no change → saved…` and `writes only the changed columns…` (stored `da`), 4 cases of `questionForm.test.ts › changedQuestionFields` and 5 of `categoryForm.test.ts › changedCategoryFields`. Reverted with `git checkout -- apps/frontend/src/lib/admin/contestants/localizedField.ts` (status clean); all green again (90 files, 1211 cases over `src/routes/admin src/lib/admin src/lib/server/admin`).

## Checks
- `yarn test:unit` (DENO_CERT set) at `2d774902c`'s tree: exit 0; frontend 531 files passed, 3 skipped (the integration files without their flags, as at baseline).
- `yarn workspace @openvaa/frontend build` 0, `yarn typecheck` 0, `yarn lint:check` 0 (warnings only, pre-existing), `yarn format:check` 0.
- Acceptance greps: `grep -A8 "export function projectLocales" … | grep -c staticSettings` → 0; `grep -rn "^const LOCALES" "apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/questions" | wc -l` → 0.
- Locale URLs in the specs re-grepped: `admin-questions` and `admin-a11y-scan` build no locale-prefixed URLs and loop over no locale list; the suite's project has `locales = NULL`, so the forms show the pool with `en` first as before.

## E2E
Pre-run each time: no `e2e-run.sh` or Playwright process; Supabase brought up with `openvaa-stack-up`, migrations 00001–00042 local = applied, `.env` keys equal to `supabase status`.

- `tests/e2e-runs/268-06-admin-questions` at `2d774902c`: `exit` 0, `wrapper-exit` 0, no `VOID-host-suspend.txt`, restore ok. Stats: expected 68, unexpected 0, skipped 0, flaky 0. `admin-questions` 66 (expected 66), `data-setup-base` 1, `data-teardown-base` 1: **delta 0**. Titles equal to those projects' in `268-05b-perm-closed-project`, none only on either side.
- `tests/e2e-runs/268-06-admin-a11y-scan` at `2d774902c`: `exit` 0, `wrapper-exit` 0, no void marker, restore ok. Stats: expected 20, unexpected 0, skipped 0, flaky 0. `admin-a11y-scan` 18 (expected 18) plus setup and teardown: **delta 0**. Titles equal to 268-05b's.

## Deviations from Plan
1. **The edit-question hidden-key case was red before the change, not green.** The plan expected it green from the start (the merge already keeps hidden keys) and seen red only on the planted control. It posts `name.sv` empty, which under the old process-wide pool list removed the stored `sv`; under the subset the field is ignored and `sv` kept. It was also seen red on the control, as the plan asked.
2. **The edit-question hidden-key case runs the real `saveQuestionEdit`** (`vi.importActual`) over the test's writer mock, since that route's test mocks the editor logic; the other cases keep the mock.
3. **`const LOCALES` renamed to `POOL_LOCALES` in three test files** (`new/page.server.test.ts`, and outside the plan's file list `new/page.svelte.test.ts`, `[questionId=uuid]/page.svelte.test.ts`), because the plan's acceptance grep covers the whole directory, tests included. Names only.
4. The list page calls `projectLocales()` inline at its three uses rather than through a `const locales` at the top of the load and each action; same per-request read.
5. Each of the six test files defines its own three-line `inProject` helper (as `i18nContext.test.ts` does inline); no shared test helper was introduced.

No auth gates. No package installed.

## Known Stubs
None.

## Threat Flags
None outside the plan's threat model. T-268-21: no module-level locale value in the five servers (grep 0) and the per-scope cases; T-268-22: the posted `name.sv` cases on both create actions and both edit actions; T-268-23: the hidden-key cases, seen red on the planted `mergeLocalizedField`.

## Pending for the operator
- Nothing new needs a decision. The writer contract recorded above (the whole merged column is sent, hidden locales carried in it) is the existing one, now pinned by tests.

## Self-Check: PASSED
- FOUND: commits `d4b12fe01`, `2d774902c` on `origin/feat/multi-tenant-foundations`
- FOUND: `tests/e2e-runs/268-06-admin-questions`, `tests/e2e-runs/268-06-admin-a11y-scan` (exit 0, no VOID marker)
- `git status --short apps/frontend/src/lib/admin/contestants/localizedField.ts`: clean
