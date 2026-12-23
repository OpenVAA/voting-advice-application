---
phase: 268-per-project-locale-subsets
plan: 10
subsystem: frontend-adapters, server-i18n
tags: [i18n, multi-tenant, admin-writer, locale-subset]
requires: [268-02 (`set_project_locales`, `project_locale_settings`), 268-03 (`projectLocales` memo with `forget`)]
provides:
  - "`SupabaseAdminWriter.setProjectLocales(projectId, locales | null, defaultLocale)` over `set_project_locales`, answering `SetProjectLocalesOutcome` (`ok`, `forbidden`, `not-found`, `invalid`, `failure`)"
  - "a pool check before the request: a default outside `supportedLocales`, and for a non-null list an empty list, a repeat, an entry outside the pool or a default outside the list are `invalid` with no rpc call"
  - "`setProjectLocalesAndRefresh(writer, projectId, locales, defaultLocale, source = projectLocales)` in `#lib/server/i18n/setProjectLocales.ts`: `forget(projectId)` after `ok` only"
  - "`SetProjectLocalesOutcome` re-exported from `#lib/api/adminWriter.ts`"
  - "`set_project_locales` dispositioned `scoped-by-identity` in `scripts/assert-project-scoped-queries.mjs`"
affects: [268-12 (docs), 268-13 (full run), SEAM-01 (downstream Admin App page calls the helper)]
tech-stack:
  added: []
  patterns: [typed outcome union over a SECURITY DEFINER writer, application-side pool check before the database's shape check, memo invalidation after a successful write]
key-files:
  created:
    - apps/frontend/src/lib/server/i18n/setProjectLocales.ts
    - apps/frontend/src/lib/server/i18n/setProjectLocales.test.ts
  modified:
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.integration.test.ts
    - apps/frontend/src/lib/api/adminWriter.ts
    - scripts/assert-project-scoped-queries.mjs
    - apps/docs/src/routes/(content)/developers-guide/frontend/data-api-and-adapters/+page.md
decisions:
  - "The helper and its test import `SetProjectLocalesOutcome` from `#lib/api/adminWriter.ts` (now re-exported there), and type the writer as `Pick<ReturnType<typeof createAdminWriter>, 'setProjectLocales'>`. The plan's interface named `SupabaseAdminWriter`, but `no-restricted-imports` bans direct adapter imports outside the selectors. The behaviour is unchanged. Pending operator review (reversible)."
  - "The adapter guide never listed `setProjectFeatures`, so the `setProjectLocales` sentence follows the `SupabaseAdminWriter` bullet. Its last clause, which names the helper, landed in Task 2's commit so that Task 1's commit names no file that does not exist yet. Pending operator review (reversible)."
  - "One targeted E2E run (`admin-a11y-scan`) was made even though the plan names none. `supabaseAdminWriter.ts` gained a module-level `#lib/i18n/index.ts` import, which every admin route loads. Pending operator review (an addition only)."
metrics:
  duration: ~20 min (of which ~3 min E2E)
  completed: 2026-12-17
---

# Phase 268 Plan 10: The application's writer of a project's locale subset Summary

The application can now change a project's offered locales and default through one typed method, `SupabaseAdminWriter.setProjectLocales`. The method refuses a value outside the deployment's pool before the database is asked; the database checks only the shape of a code. Authority stays with the database: `project.edit_project_settings`, which a project admin, an account admin and a global admin hold. The adapter maps 42501 to `forbidden`, P0002 to `not-found`, and 22023 or 23514 to `invalid`. A server helper, `setProjectLocalesAndRefresh`, drops this process's memo entry of the project after an `ok`, so that process serves the new subset at its next request of the project. Other processes pick it up within the memo's 10 s window. No Admin App page calls either yet (SEAM-01, downstream); the live integration case drives the method.

## Operator round and standing decisions

- Every item is at ★ (Q2 ★: project admins may change the subset, through an audited writer RPC; Q5 ★: 10 s memo window).
- Standing decision (Kalle): compiled locales outside the pool (da, et, fr, lb) redirect to the default, and E2E tests use only offered locales. The unit pool is the real `supportedLocales`, `en, fi, sv`, and `da` is the "outside the pool" case.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | `setProjectLocales` on the admin writer, unit and live | `9f0f37aba` | `supabaseAdminWriter.ts`, its unit and integration tests, `assert-project-scoped-queries.mjs`, adapter guide |
| 2 | The server helper that refreshes the memo after a change | `fb7f6eded` | `setProjectLocales.ts` and its test, `api/adminWriter.ts` (type re-export), adapter guide (the helper clause) |

## Red first

- **Task 1, unit:** I wrote the 13 new `setProjectLocales` cases before the method existed, and all 13 failed (`writer.setProjectLocales is not a function`). They cover ok with a list, ok with null, the five pool and shape refusals with no rpc call, the five refusal-code mappings, and the logged call name and code. After the implementation the file passed 225/225.
- **Task 1, live:** I planted a wrong function name (`set_project_localez`) in the method and ran the integration file. Case 11 failed (`ok` expected, `failure` received) and 10 passed. With the plant reverted the file passed 11/11 and the teardown was clean.
- **Task 2:** A module-missing failure proves little, so I also ran the tests against a stub that calls the writer and never forgets. The two cases that need the drop failed: "forgets the project once, after the writer answers ok" and the real-memo case. The five "keeps the memo" cases (four non-ok outcomes and the rejection) passed on the stub, as expected, because they assert that `forget` is never called. After the implementation the file passed 7/7.

## Verification

- `supabaseAdminWriter.test.ts` 225/225; `setProjectLocales.test.ts` 7/7.
- Integration: I exported `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` from `supabase status -o env`, then ran `ADMIN_WRITER_INTEGRATION_REQUIRED=1 yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.integration.test.ts`: 11/11, teardown clean (it throws if anything is left). The new case is titled `11. a project admin writes the project's offered locales, which anyone reads back, and an editor may not`.
- `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit`: exit 0; frontend 534 files passed and 3 skipped, 14261 tests passed and 51 skipped. The two "ESM Build failed" lines in the log are `tsup.config.test.ts`'s expected-failure cases.
- `yarn lint:check` exit 0. It runs the frontend typecheck (2912 files, 0 errors) and every assert script, including `assert:project-scoped-queries` (0 violations), `assert:adapter-casts` (0) and `assert:comment-hygiene` (0).
- `yarn format:check` exit 0.
- Acceptance greps: `async setProjectLocales` = 1; `set_project_locales` in the guard ≥ 1 (3); `forget(projectId)` in the helper = 1.

## E2E

The plan says no E2E run, because no served route calls the new method or helper. I still made one targeted run (see Decisions): `supabaseAdminWriter.ts` gained a module-level import, and every admin route loads that module. `admin-a11y-scan` visits every Admin App page.

Before the run, no `e2e-run.sh` or Playwright process was running, Supabase was up, and the `.env` keys matched `supabase status -o env`.

| Run dir | head | exit | expected | unexpected | skipped | flaky | void |
| ------- | ---- | ---- | -------- | ---------- | ------- | ----- | ---- |
| `tests/e2e-runs/268-10-admin-a11y-scan` | `fb7f6eded` | 0 | 20 | 0 | 0 | 0 | no |

Per project: `admin-a11y-scan` 18, `data-setup-base` 1, `data-teardown-base` 1. Each equals `restack/E2E-EXPECTED.json` (delta 0), and its titles, compared as multisets, equal those of the last whole-suite run `268-08-perm-closed-project`. The run restored the shared stack (`restore: ok`).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] The adapter type is imported through the selector.**
- **Found during:** Task 2
- **Issue:** `no-restricted-imports` refuses `#lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts` outside the selectors, so the interface as written (`Pick<SupabaseAdminWriter, …>`) fails lint.
- **Fix:** `SetProjectLocalesOutcome` is now re-exported from `#lib/api/adminWriter.ts` beside the other outcome types. The writer parameter is `Pick<ReturnType<typeof createAdminWriter>, 'setProjectLocales'>`, which is the same type.
- **Files modified:** `apps/frontend/src/lib/api/adminWriter.ts` (not in the plan's list)
- **Commit:** `fb7f6eded`

**2. [Addition] One targeted E2E run where the plan named none.** Reason under E2E above. Green, delta 0.

No other deviations. No `// reason:` cast form was needed beyond the one the plan named (`p_locales`, as `setProjectFeatures` does).

## Known Stubs

None. Neither the method nor the helper has an upstream caller yet; that is by design (SEAM-01 downstream), not a stub.

## Threat Flags

None. T-268-33 is mitigated by the database's authority check, the adapter's mapping, and live case 11 (the editor is `forbidden` and changes nothing). T-268-34 is mitigated by the pool check before the request plus the SQL CHECK (the unit refusal cases). T-268-35 is accepted, as planned.

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/server/i18n/setProjectLocales.ts
- FOUND: apps/frontend/src/lib/server/i18n/setProjectLocales.test.ts
- FOUND: commit 9f0f37aba
- FOUND: commit fb7f6eded
- FOUND: tests/e2e-runs/268-10-admin-a11y-scan/results.json
