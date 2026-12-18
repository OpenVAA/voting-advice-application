---
phase: 268-per-project-locale-subsets
plan: 03
subsystem: frontend-i18n
tags: [i18n, multi-tenant, hooks, memo, root-load]
requires: [268-01 (effectiveProjectLocales, setProjectLocales, I18nScope.locales), 268-02 (project_locale_settings)]
provides:
  - projectLocales.ts (successor of projectDefaultLocale.ts) - ProjectLocalesReader, ProjectLocalesSource (resolve, forget), createProjectLocalesSource, createProjectLocalesReader, createProjectLocalesHandle, projectLocales, projectLocalesHandle
  - SupabaseDataProvider.getProjectLocaleSettings() (RPC project_locale_settings, shape-checked)
  - App.Locals.locales and PageData.locales; the root server load returns locales; the browser applies setProjectLocales(data.locales) before any adapter
affects: [268-04 (redirect and strategy read the scope this plan fills), 268-05 (i18n context reads getProjectLocales), 268-10 (setProjectLocalesAndRefresh calls projectLocales.forget), 268-12 (README and docs)]
tech-stack:
  added: []
  patterns: [project-keyed memo of the stored columns, effective value computed through the pure core]
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/server/i18n/projectLocales.ts (renamed from projectDefaultLocale.ts)
    - apps/frontend/src/lib/server/i18n/projectLocales.test.ts (renamed)
    - apps/frontend/src/lib/server/i18n/projectLocales.follow.test.ts (renamed)
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts
    - apps/frontend/src/hooks.server.ts
    - apps/frontend/src/hooks.init.test.ts
    - apps/frontend/src/app.d.ts
    - apps/frontend/src/routes/+layout.server.ts
    - apps/frontend/src/routes/+layout.ts
    - apps/frontend/src/routes/layout.server.test.ts
    - apps/frontend/src/routes/layout.load.test.ts
    - apps/frontend/src/lib/i18n/README.md
    - scripts/assert-project-scoped-queries.mjs
decisions:
  - "The rename is its own commit (contents unchanged, import specifiers only), because the rewrite changed too much for git to detect the rename inside the feature commit; git log --follow now reaches the 265 history."
  - "A stored code outside the pool is logged once per distinct stored value per project at error level; the stored default counts when it lies outside the pool, as the old memo logged a default the deployment did not offer."
  - "project_default_locale keeps its guard entry: the guard does not report it unused, and SQL 508/509 still call the function."
metrics:
  duration: ~2 h 10 min (of which ~87 min E2E)
  completed: 2026-12-16
---

# Phase 268 Plan 03: Memo of each project's offered locales and default Summary

The server's locale memo now answers each project's effective `{defaultLocale, locales}` (stored columns from `project_locale_settings` narrowed to the pool by `effectiveProjectLocales`), keyed by project id with a 10 s window, a 2 s first-read bound, the last good value kept on failure and `forget(projectId)`. The refusal of a default other than the build's base locale is gone. The handle puts both values on `locals` and in the request's i18n scope, `init` only warms the pinned project's entry, and the root data takes `locales` to the browser, which applies it before building any adapter.

## Operator round, hand-overs

- Operator round: all ★ (Q5 ★ 10 s window and `forget`; P6 ★ one reader `project_locale_settings`). No located change applied.
- 268-02's hand-over used as given: `project_locale_settings(p_project_id)` answers `locales` in stored order or `null`; the pool intersection and order come from `effectiveProjectLocales`.
- Post-265 re-read: every path of the plan matched (`createReader(event)`, `namedProjectHandle` before the locale handle, the projectless branch of `+layout.ts`).

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1a | Rename the memo files (pure rename) | `b234ca969` | projectLocales.ts, .test.ts, .follow.test.ts; import specifiers in hooks.server.ts, hooks.init.test.ts |
| 1 | Reader method and memo of `{defaultLocale, locales}` | `7f783009c` | projectLocales*.ts, supabaseDataProvider(.test).ts, hooks.server.ts, hooks.init.test.ts, app.d.ts, assert-project-scoped-queries.mjs, i18n/README.md |
| 2 | Root data carries the offered locales | `4fc3bd9a5` | +layout.server.ts, +layout.ts, layout.server.test.ts, layout.load.test.ts |

## Red first

- Task 1: the new cases were written first; 27 failed before the implementation (`createProjectLocalesSource is not a function`, `provider.getProjectLocaleSettings is not a function`, and so on), across projectLocales.test.ts (16), projectLocales.follow.test.ts (3) and supabaseDataProvider.test.ts (8). All green after.
- Ignore-the-event control: `readerOfRequest` planted to read project A whatever `locals.projectId` says. Red: `createProjectLocalesHandle > serves two interleaved requests of two projects their own project's locales` (B's request reads A's columns, which the case settles only after B's request has answered, so the case times out at 5 s without B ever seeing its own locales); the other 15 cases stayed green. Reverted by restoring the file; green again.
- Task 2: 4 failed before the change: the server load's member list (two cases), "returns the project's offered locales the locale handle put on locals, beside its default", and "are applied in the browser with the default, both before any adapter is built" (`setProjectLocales` not called). The server case ("left to the hooks") passes on both sides by design: it pins the absence of the call.

## Checks

- `npx vitest run src/lib/server/i18n src/lib/api/adapters/supabase/dataProvider src/hooks.init.test.ts src/routes/layout.server.test.ts src/routes/layout.load.test.ts`: all green (228 + 23 cases).
- `yarn typecheck`: exit 0. `yarn lint:check`: exit 0. `yarn format:check`: exit 0 (the earlier `namedProjectHandle.test.ts` warning was fixed by `359c26a30`). `yarn test:unit` (DENO_CERT set): exit 0, frontend 525 files passed, 3 skipped (the integration files skipped without their flags, as at baseline).
- `yarn assert:project-scoped-queries`: exit 0, 0 violations.
- Acceptance greps: `disagreementMessage|disagreement(` in non-test sources 0; `paraglide/runtime` in projectLocales.ts 0; `maxAgeMs = 10_000` 1; `projectDefaultLocale*` files none; `git log --follow --oneline projectLocales.ts` 8 lines; `projectDefaultLocale` in hooks.server.ts 0; `projectLocalesHandle` in hooks.server.ts 2; `throw new Error(disagreement)` 0; `locales: locals.locales` 1; `setProjectLocales(data.locales)` 1.

## E2E

Pre-run: no `e2e-run.sh` or Playwright process; Supabase up with migration `00042` applied (`supabase migration list`: 00001–00042 local = remote); `.env` keys filled.

- `tests/e2e-runs/268-03-perm-closed-project` (the whole suite, operator round P2 ★) at `4fc3bd9a5`: `exit` 0, wrapper exit 0, no `VOID-host-suspend.txt`, restore ok. `results.json` stats: expected 1125, unexpected 0, skipped 0, flaky 0 (duration 86 min).
- Per-project counts equal to `restack/E2E-EXPECTED.json` for every project: **delta 0** (as the plan expects; this plan adds no E2E test).
- Titles pinned: the set of (project, full title) equals that of `265-10-perm-closed-project` (the last full run, serving as `265-full`), 1125 = 1125, none only on either side.

## Deviations from Plan

1. **[Rule 3 - Blocking] hooks.server.ts, hooks.init.test.ts and app.d.ts changed in Task 1, not Task 2.** The `git mv` of Task 1 removes the module `hooks.server.ts` imports, and the handle writes `locals.locales`, so Task 1's typecheck needed the import, `init` and `App.Locals.locales` there. Task 2 kept the root loads.
2. **[Rule 3 - Blocking] `hooks.init.test.ts` rewritten** (not in the plan's files): it mocked the old module and pinned the refusal ("refuses to start in single mode when the pinned project's column disagrees"), which is removed. It now pins that `single` mode warms the pinned project's entry and starts whatever its default, and that `host` mode reads nothing.
3. **Rename split into its own commit** (`b234ca969`), so the history follows the files (see decisions).
4. **`PageData.locales`** added to `app.d.ts` beside `Locals.locales` (research's file-ownership table names both; the plan's interface named only Locals).
5. **`apps/frontend/src/lib/i18n/README.md`**: one sentence's path and window updated (`projectDefaultLocale.ts`, once a minute → `projectLocales.ts`, every ten seconds), because it named a file that no longer exists. The rest of that section (the base-locale bullet) is plan 268-12's.
6. No test file building a full `App.Locals` stopped compiling, so none gained `locales`.

No auth gates. No stubs.

## Threat Flags

None outside the plan's threat model. T-268-10 by the project-keyed memo, `readerOfRequest` reading `locals.projectId` and the interleave case with its control seen red; T-268-11 by the shape check (five malformed answers answer `null`) and the pool filter; T-268-12 by the 2 s bound, the shared in-flight read and the 10 s window.

## Self-Check: PASSED

- FOUND: projectLocales.ts, projectLocales.test.ts, projectLocales.follow.test.ts (the `projectDefaultLocale*` files exist no more: intentional renames)
- FOUND: commits `b234ca969`, `7f783009c`, `4fc3bd9a5` on `origin/feat/multi-tenant-foundations`
- FOUND: `tests/e2e-runs/268-03-perm-closed-project` (exit 0, no VOID marker)
