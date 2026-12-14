---
phase: 267-per-project-settings-and-admin-contact
plan: 06
subsystem: frontend-admin
tags: [admin-writer, feature-gate, llm, contact-opt-in, sveltekit, integration-test]
requires:
  - phase: 267-01
    provides: "FeatureListSchema, FeatureKeyword in @openvaa/app-shared"
  - phase: 267-02
    provides: "set_project_features, project_features"
  - phase: 267-03
    provides: "set_admin_contact_opt_in"
provides:
  - "SupabaseAdminWriter.setProjectFeatures / getEnabledFeatures / setAdminContactOptIn with typed outcomes"
  - "lib/server/admin/requireFeature.ts: featureEnabled, requireFeatureAction"
  - "the llm gate on the argument-condensation and question-info actions, and a 404 page load on each"
affects: [267-07, 267-08, 267-09]
tech-stack:
  added: []
  patterns:
    - "A feature gate after the admin gate in a form action: 403 disabled, 503 unknown (fail closed)"
    - "A page server load that awaits parent(), returns nothing for a caller the layout does not admit, then 404s on a disabled feature"
key-files:
  created:
    - apps/frontend/src/lib/server/admin/requireFeature.ts
    - apps/frontend/src/lib/server/admin/requireFeature.test.ts
  modified:
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.integration.test.ts
    - scripts/assert-project-scoped-queries.mjs
    - apps/frontend/src/lib/server/admin/requireAdminIdentity.test.ts
    - apps/frontend/src/routes/admin/(protected)/argument-condensation/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/question-info/+page.server.ts
    - apps/frontend/src/lib/api/README.md
    - apps/docs/src/routes/(content)/developers-guide/admin-app/+page.md
decisions:
  - "267-06: the feature page loads read `admitted` from parent() and read no features for a caller the (protected) layout does not admit (that layout answers `{ admitted: false }` rather than throwing for a non-admin)"
  - "267-06: featureEnabled catches a thrown read as `unknown`, so an action fails closed (503) on any read failure"
metrics:
  duration: "~70 min (E2E run 49 min)"
  completed: 2026-12-14
  tasks: 2
  files: 11
---

# Phase 267 Plan 06: Admin-writer feature and opt-in methods, and the server `llm` gate Summary

**Three typed admin-writer methods (`setProjectFeatures`, `getEnabledFeatures`, `setAdminContactOptIn`) under the scoped-query guard and proven live, and a server-side `llm` gate (`requireFeatureAction`) on both LLM form actions plus a 404 page load on both pages, proven by a removed-check control.**

## Tasks

| # | Task | Commit |
|---|------|--------|
| 1 | Admin-writer methods, guard dispositions, unit + live integration tests, API README | `2eada6085` |
| 2 | `requireFeature.ts`, the gate in both actions, both page loads, harness cases, controls, Admin App guide | `41c647488` |

## Red first

- Task 1 unit cases before the methods: `Tests 22 failed | 99 passed (121)` (`writer.setProjectFeatures is not a function`, etc.). After: `121 passed`.
- Task 2 before `requireFeature.ts` and the page edits: `requireFeature.test.ts` failed to import; `requireAdminIdentity.test.ts` `10 failed | 31 passed` (the two "`[]` gets 403" cases `expected undefined to be 403`; the eight load cases `load is not a function`). After: `54 passed` across both files.

## Removed-check control (criterion 1b)

The two gate lines deleted from each `+page.server.ts` in the working copy in turn, `vitest run requireAdminIdentity`, then restored:

- argument-condensation: `× argument-condensation refuses a verified admin of a project without llm with 403, before the form or any job` — `AssertionError: expected undefined to be 403` (`Tests 1 failed | 42 passed (43)`; the action returned success, so the feature function ran).
- question-info: the same case for question-info red, `1 failed | 42 passed (43)`.
- Restored: `43 passed (43)`; `git status` clean apart from the plan's edits.

## Integration run (live local stack)

`SUPABASE_URL=… SUPABASE_PUBLISHABLE_KEY=… SUPABASE_SECRET_KEY=… ADMIN_WRITER_INTEGRATION_REQUIRED=1 yarn workspace @openvaa/frontend vitest run supabaseAdminWriter.integration`: `Tests 10 passed (10)`. New case 10: an account admin `AA` sets `['x']` on `P` and reads `['x']` (also through `PA`'s writer); `null` resets and reads `['llm']`; `PA.setProjectFeatures` → `forbidden` (list unchanged); `PA.setAdminContactOptIn(true|false)` → `ok`; an editor's → `forbidden`. Teardown clean: 0 `admin-writer-integration-%` users, 0 opt-in rows, no run project left (the other two non-default projects are earlier E2E runs').

## Targeted E2E

| Run dir | Exit | Passed / failed / did not run | Baseline (266-full) | Delta | Title pin |
|---|---|---|---|---|---|
| `tests/e2e-runs/267-06-admin-access` | 0, no VOID | admin-access 17/0/0 (the run with its dependencies: 873 expected, 0 unexpected, 0 skipped, 0 flaky) | 17 | 0 | `admin-access (D10-C11 / D10-C08 / D10-C12) › an authenticated admin: cold entry, reload, the gate, the endpoint, the payload, and a real job write` — passed |

## Gates

- `vitest run supabaseAdminWriter.test requireFeature requireAdminIdentity`: 175 passed.
- `node scripts/assert-project-scoped-queries.mjs`: 0 violations; `yarn assert:adapter-casts`: 0 violations.
- `yarn workspace @openvaa/frontend typecheck`: 0 errors, 0 warnings; `yarn typecheck`: green.
- `yarn lint:check`: exit 0 (one pre-existing warning in `IdentityProviderGate.svelte.test.ts`); `yarn format:check`: clean.
- Frontend unit alone: `1 failed | 12505 passed | 43 skipped`, the one red the known `labelWrap.test.ts`.
- Whole-repo `yarn test:unit`: additionally one red in `packages/dev-seed/tests/assertEnvPairRegistryGate.test.ts` (`derivePairs()` null), green alone (6/6); logged in `deferred-items.md` as a suspected race of the guard's recursive walk with the frontend's parallel run (not this plan's files).
- Acceptance greps: 3 method definitions; 3 guard entries; one `requireFeatureAction({ fetch, locals }, 'llm')` per page, between `requireAdminAction(` and `request.formData()` (lines 29/31/35 and 30/32/36); the three `+layout.server.ts` files unchanged.

## Deviations from Plan

1. **[Rule 2 - Security] Page loads also skip the feature read for a caller not admitted.** The `(protected)` `+layout.server.ts` answers a signed-in non-admin `{ admitted: false }` rather than throwing, so `await parent()` alone would let a non-admin's request reach `project_features` (T-267-52). Each load's first statement is `const { admitted } = await parent();` (not the bare `await parent();` the acceptance wording names), then `if (!admitted) return {};`, as `pending-tasks` and `contestants` do. Extra case per page: a not-admitted parent resolves `{}` with no `project_features` call. Commit `41c647488`.
2. **[Rule 2] `featureEnabled` treats a thrown read as `unknown`** (fail closed for the action). Unit case added.
3. **[Rule 3] Lint (adapter boundary).** The test files could not import the adapter type or touch `locals.supabase`: `requireFeature.test.ts` derives the outcome type from `createAdminWriter`, and the harness records each stub `rpc` in a `WeakMap` keyed by `locals`.
4. `rpcRefusalOf` in this tree maps only 42501/22023 (no 23514 → `invalid-locales` inside it, as the plan expected); `setProjectFeatures` still maps 23514 and 22023 to `invalid` itself, unit-pinned.

## Rebase note

The base (`akita-ship-wip`) rewrites both actions (+21/-24 each) and `requireAdminAction` gains `adminFormAction`: put the two gate lines (`const featureDenied = await requireFeatureAction({ fetch, locals }, 'llm'); if (featureDenied) return featureDenied;`) directly after the base's admin gate, and keep each `load` as is. If `rpcRefusalOf` moves to `utils/refusalCodes.ts`, fold `setProjectFeatures`' 23514/22023 → `invalid` mapping there or keep it before the call.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/server/admin/requireFeature.ts, requireFeature.test.ts
- FOUND: commits 2eada6085, 41c647488
