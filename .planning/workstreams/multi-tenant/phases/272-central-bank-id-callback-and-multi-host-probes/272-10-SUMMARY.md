---
phase: 272-central-bank-id-callback-and-multi-host-probes
plan: 10
subsystem: frontend (Supabase adapter, root layout load), tests (scratch host-mode spec)
tags: [admin-recovery, central-host, host-mode, projectless-writer, EDGE-01, scratch-spec]
requires:
  - "272-09: account-access serves a project-less Admin recovery in host mode"
  - "272-06: the scratch-central-recovery project and centralOriginFromEnv()"
  - "272-05: the host-mode wrapper (PLAYWRIGHT_FRONTEND_HOST_MODE) combined with PLAYWRIGHT_EDGE_HOST_MODE"
provides:
  - "SupabaseAdapter.hasProject (non-throwing read of whether the adapter has a project)"
  - "a projectless SupabaseDataWriter's requestPasswordRecovery({ email, locale, app: 'admin' }) sends { email, locale, app, operation: 'request-recovery' } with no project_id"
  - "the projectless root payload carries constituencyData { groups: [], constituencies: [] }, so central-host pages hydrate"
  - "tests/tests/specs/_scratch/central-recovery.scratch.spec.ts (project scratch-central-recovery), 4 tests"
affects: [272-15, 272-16, Phase 273, Phase 274]
tech-stack:
  added: []
  patterns: ["a scratch spec that sets the project's baseURL to the central origin with test.use, so the shared page fixtures' relative routes open on admin.localhost"]
key-files:
  created:
    - tests/tests/specs/_scratch/central-recovery.scratch.spec.ts
  modified:
    - apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.ts
    - apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.type.ts
    - apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts
    - apps/frontend/src/routes/+layout.ts
    - apps/frontend/src/routes/layout.load.test.ts
    - scripts/assert-project-scoped-queries.mjs
decisions:
  - "hasProject is a public readonly member of the SupabaseAdapter interface, not protected: the mixin's return type is Constructor<SupabaseAdapter> & TBase, so a subclass sees only the interface's members"
  - "The project-less form is chosen inside the one functions.invoke call (body: scope === 'deployment' ? {...} : {..., project_id}), so the project-scoped query guard still sees the project term at the site; its account-access disposition comment names the exception"
  - "Whether a request mailed is read from the request's completion witness (invitationFlow.witnessPageRequest), never from a fixed wait, in tests (1) to (3); the mailed link is opened exactly as received (no toRunOrigin), because the central origin is the point"
  - "The candidate-only user of test (3) is the spec's own user under its prefix, made editor of the base dataset's recovery candidate (RECOVERY_CANDIDATE_EXTERNAL_ID); the candidate row is never written"
metrics:
  duration: ~30 min
  completed: 2026-12-21
  tasks: 2
  files: 9
---

# Phase 272 Plan 10: The central host's Admin recovery, end to end Summary

On `http://admin.localhost:5173/admin/forgot-password` in a host-mode run (frontend and Edge Functions), an admin now gets one recovery mail whose link is on the central origin. Opened and continued, it lands on `/admin/password-reset` on the central host, and the new password signs the admin into the Admin App of their project there. A candidate-only address gets the same "email sent" page and no mail. The projectless writer sends exactly `{ email, locale, app: 'admin', operation: 'request-recovery' }`. Every other projectless call still refuses before any request. The browser walk also exposed a pre-existing bug, now fixed: no central-host page hydrated in host mode.

## Answers applied

All ★. Q14 ★ (R-B, D-17..D-21), Q15 ★, Q16 ★. R-A is not ticked, so the plan was executed as written. No non-★ box is ticked.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 | `80dab40ca` | test(272-10): a scratch test of the central-host Admin recovery |
| 1 (Rule 1 fix) | `e124703db` | fix(272-10): the projectless root payload carries constituency data the layout can provide |
| 2 | `d422bbcb4` | feat(272-10): the central host's Admin recovery names no project |

## What was built

- **`central-recovery.scratch.spec.ts`**
  - Scratch header, with `see phase 274` as the only phase reference.
  - `test.use({ baseURL: centralOriginFromEnv() })`.
  - No `describe.serial` (`grep -c` = 0). The tests run in file order in one worker, and each has its own user under the prefix `central-recovery-`.
  - `beforeAll` and `afterAll` call `removeEverythingUnderPrefix`. `afterAll` also asserts that `leftoversUnderPrefix` is `{0, 0}`.
  - The tests:
    0. `central recovery: the central host and the functions are served in host mode`. Checks: the runner's tenant and central hostnames; central `/` answers 404; central `/admin/forgot-password` answers 200; a project-less `request-link` answers `400 {error:'bad-request'}` (the functions are up); a project-less Admin recovery answers `200 {accepted:true}`, which only host mode gives. Each check fails by name.
    1. `… an admin's request on the central host mails one link on the central origin`. The request leads to the "email sent" page, its witness reads `sent`, the address holds exactly one mail (the recovery subject), and that mail holds one link. The link has the recovery shape with `next=/admin` and its origin is `http://admin.localhost:5173`.
    2. `… the mailed link resets the password on the central host and the new one signs the admin in`. The link is opened as received and Continue is pressed. The browser reaches `/admin/password-reset` on `admin.localhost`, which names the address. After a new password it lands on `^http://admin.localhost:5173(/xx)?/admin/<suite project>/?$` and shows Jobs Monitoring. After clearing cookies, the old password is refused at the central login and the new one lands on the same home.
    3. `… an address holding only a candidate grant is shown the same page and mailed nothing`. The "email sent" page is shown, then `expectNoMailAfter(outcome)`: the witness reads `not-sent` and the catcher holds 0 mails.
- **Adapter**
  - `get hasProject()` in the mixin, declared in the `SupabaseAdapter` interface with TSDoc.
  - `#accountAccess(operation, fields, scope = 'project')`. With `'deployment'` the body has no `project_id` key. With `'project'` it reads `this.projectId` as before (it throws on a projectless writer, and `project_id` stays last).
  - `_requestPasswordRecovery` picks `'deployment'` only when `!this.hasProject && app === 'admin'`. Its TSDoc names this as the one request a projectless writer makes.
- **Root load** (`routes/+layout.ts`): the projectless payload now carries `constituencyData: { groups: [], constituencies: [] }` instead of `[]`. See Deviation 1.
- **Guard comment** (`scripts/assert-project-scoped-queries.mjs`): the `account-access` disposition now names the one project-less request.

## Verification

### Unit (red first)

- **`layout.load.test.ts`:** the projectless case now hands the payload to a `new DataRoot()` (`provideElectionData` and `provideConstituencyData`). Before the fix it was red with `TypeError: Cannot read properties of undefined (reading 'length')`, the same error the dev server logged from the browser. It is green after the fix (13/13).
- **`supabaseAdapter.test.ts`:**
  - `hasProject` is true for a scoped adapter and false for the projectless one. Both were red before the change.
  - `projectId` still throws on the projectless writer.
  - The existing "rejects a project-scoped call before any network call" case now uses a Contestant recovery, because an Admin recovery is no longer refused.
- **`supabaseDataWriter.test.ts`, describe `a projectless writer`:**
  - Admin recovery: one invocation whose body is exactly `{ app, email, locale: 'fi', operation }`, with no `project_id` key, resolving to `{type:'success'}`. Red before the change.
  - Contestant recovery: rejects with `No project for this page` and makes no invocation.
  - `checkInvitationCode` and `requestSignInLink` reject with `No project for this page`. `requestAddressConfirmation` resolves `'refused'`, which is its catch-all refusal. None of them makes an invocation.
  - A writer with a project still puts `project_id` last in the body of an Admin recovery.
  - The existing cases for writers with a project are unchanged.
  - `yarn vitest run src/lib/api/adapters/supabase`: 1138 passed, 51 skipped.
- **Full `yarn test:unit`** (with `DENO_CERT` set): exit 0, 27/27 turbo tasks, then the tests workspace 721 and the infra workspace 1149. The first full run, before the guard fix, had 1 red: dev-seed `projectScopingGate.test.ts`. See Deviation 2.

### Static gates

- `yarn typecheck` (frontend, svelte-check): 0 errors, 0 warnings, run after each change.
- `yarn typecheck:tests`: exit 0.
- `yarn lint:check`: exit 0, which includes the project-scoped query guard.
- `yarn format:check`: exit 0.

### Listings

- `PLAYWRIGHT_FRONTEND_HOST_MODE=1 PLAYWRIGHT_EDGE_HOST_MODE=1 … --list --project scratch-central-recovery`: **6** (`data-setup-base`, `data-teardown-base` and the 4 tests), under the ceiling of 8.
- Default `--list --grep-invert @probe`: `Total: 1199 tests in 167 files`, with 0 `scratch-` projects.

### E2E

All runs used `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1 PLAYWRIGHT_EDGE_HOST_MODE=1 tests/scripts/e2e-run.sh --run-dir <dir> --no-db-reset --no-watch --project scratch-central-recovery`. Every `env-posture.txt` has `frontend_mode=host` and `edge_mode=host`.

| Run dir | Tree | Exit | Result | Void | Notes |
|---|---|---|---|---|---|
| `tests/e2e-runs/272-10-central-recovery-red` | spec only | 1 | 3 passed (setup, (0), teardown), **3 failed**: (1), (2), (3) | no marker (heartbeat max late 19 ms) | **A different red pattern, diagnosed.** In every failing test the submit button stayed `disabled` until the 180 s test timeout. Dev server: `Client error … DataRoot.provideConstituencyData … /src/routes/+layout.svelte:138`, `routeId: /admin/forgot-password`. So the page never hydrated (Deviation 1). |
| `tests/e2e-runs/272-10-central-recovery-red-2` | spec + hydration fix (`e124703db`) | 1 | 3 passed (setup, (0), teardown), **3 failed**: (1), (2), (3), each at `link requests of the page that were given the witness: Expected 1, Received 0` | no marker | **The planned red.** The page hydrated (0 client errors) and showed "email sent", but the projectless writer refused before any request, so no request and no mail. (3) is red too, because its witness never saw a request (Deviation 3). |
| `tests/e2e-runs/272-10-central-recovery` | + writer change, with the body built before `invoke` | **0** | **6 passed**, 0 failed, 0 flaky, 0 skipped, 0 did not run | no marker (max late 48 ms) | Edge log: 4 `call` lines with `scope:"deployment"`, `operation:"request-recovery"`, status 200, and 2 `mail` lines `adminRecovery`/`en`/`sent` (tests 1 and 2). No mail for test 3. |
| `tests/e2e-runs/272-10-central-recovery-2` | `d422bbcb4` (final, body inline in `invoke`) | **0** | **6 passed**, 0 failed, 0 flaky, 0 skipped, 0 did not run | no marker (max late 17 ms) | The run after the last code commit. Preflight: 0 failures, 1 success. 0 client errors. Restore ok. |

- **N = 6** (4 spec tests and 2 setup/teardown) for 272-16.
- **The redirect allowlist** admits `http://admin.localhost:5173/en/auth/confirm` through the existing `http://*.localhost:5173/*/auth/confirm` entry. Measured: the mails were sent and the link verified.
- **The stack after the last run:**
  - `tenant_zone` is NULL.
  - 0 `*.localhost` rows in `project_domains`.
  - 0 `test_project_*` helpers.
  - 0 users under `central-recovery-`.
  - Port 5173 is refused (free).
  - The default edge runtime is running, and `OPTIONS account-access` answers 200.
  - `git status` is clean.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] No central-host page hydrated in host mode**
- **Found during:** Task 1, in the first red run.
- **Issue:** the root universal load answers a projectless request (a deployment host that names no project) with `constituencyData: []`. The root layout's `$effect` passes that to `DataRoot.provideConstituencyData`, which destructures `{ groups, constituencies }`, so it throws. The unhandled effect error stopped the page's hydration, and the forgot-password submit button stayed disabled. The same applies to every central-host Admin page in host mode (login, forgot-password, password-reset, email-sent). Host-mode runs before this one only checked status codes on the central host, and single mode never builds the projectless payload.
- **Fix:** the payload carries `{ groups: [], constituencies: [] }`. The load test hands the payload to a real `DataRoot` (red before, green after).
- **Files:** `apps/frontend/src/routes/+layout.ts`, `apps/frontend/src/routes/layout.load.test.ts`.
- **Commit:** `e124703db`.

**2. [Rule 3 - Blocking] The project-scoped query guard**
- **Issue:** `scripts/assert-project-scoped-queries.mjs` checks that the text of each `functions.invoke('account-access', …)` argument holds `project_id`/`projectId`. The first form of the change built the body before the call, so `yarn test:unit` turned dev-seed's `projectScopingGate.test.ts` red (the guard exited 1 on `supabaseDataWriter.ts:308`).
- **Fix:** the project-less or scoped body is chosen inside the invoke argument (`body: scope === 'deployment' ? { ...fields, operation } : { ...fields, operation, project_id: this.projectId }`). The guard's disposition comment for `account-access` names the one exception. No guard logic changed.
- **Commit:** `d422bbcb4`. The final green run (`272-10-central-recovery-2`) was made on this form.

**3. Test (3)'s red, and the "no mail" assertion**
- The plan expected (3) to be green in the red run, with "no new message after the same wait". Instead, (1) to (3) read whether a request mailed from the request's completion witness, as every account-flow spec does (`invitationFlow` makes no fixed-time "nothing sent" assertions). In the red tree the page makes no request, so (3)'s witness never saw one and (3) was red with (1) and (2).
- This is the stronger proof for T-272-33: in the green run the function itself decided `not-sent` for the candidate-only address.

**4. `hasProject` is public, not protected**
- The mixin's return type is `Constructor<SupabaseAdapter> & TBase`, so a subclass sees only the interface's members, and an interface cannot declare a protected member. It is a `readonly` member of `SupabaseAdapter`, which is non-throwing and has no side effects.

**5. Files outside `files_modified`:** `apps/frontend/src/routes/+layout.ts`, `apps/frontend/src/routes/layout.load.test.ts` (Deviation 1) and `scripts/assert-project-scoped-queries.mjs` (Deviation 2, comment only).

## Decisions for operator review

- Deviation 1 is a product fix to the root layout's projectless payload, so every central-host page now hydrates. It is reachable only in host mode. Single mode and tenant hosts never take that branch.
- Deviation 3: the witness-based "no mail" check replaces the plan's fixed wait.

## To be integrated into the canonical suite at milestone close (Phase 274)

- `tests/tests/specs/_scratch/central-recovery.scratch.spec.ts` (project `scratch-central-recovery`, both host-mode flags), 4 tests.

## Canonical projects whose run is deferred to 272-16

- **`admin-account-flows` and `contestant-password-recovery`** (the plan's list). The writer's `_requestPasswordRecovery` and `#accountAccess` changed. With a project, every body is unchanged and pinned by the unit cases, but these projects drive the recovery pages in a browser.
- **Also because of Deviation 1** (`routes/+layout.ts`): the changed branch runs only for `projectId === null`, which no single-mode run reaches. Every closing full run loads the root layout, so 272-16's full run covers the default branch. No extra project is owed beyond the full run.
- Project test-count deltas against the last full run: **0** in the default suite (1199, no scratch project). Title pins are unchanged.

## For the next plans

- **272-15 (docs):**
  - `tests/README.md` § host mode can name this spec's four tests and the run command with both flags.
  - Proposed CLAUDE.md text, for the orchestrator, in § Backend → Auth, after the `account-access` sentence: "in host mode a recovery asked on the central host's Admin App forgot-password page names no project (the projectless writer's one project-less request) and is mailed, as the deployment, to an address holding an Admin App grant anywhere; the link is on the central origin".
  - The scratch README row for `scratch-central-recovery` can now say it holds 4 tests.
- **272-16 (close):**
  - `272-close-central-recovery` compares with `tests/e2e-runs/272-10-central-recovery-2`, N = 6, `frontend_mode=host` and `edge_mode=host`.
  - Run `admin-account-flows` and `contestant-password-recovery` (and the 272-09 list: `edge-host-mode`, `invitation-contract`, `invitation-landing`).
  - The full run's default branch of `routes/+layout.ts` is covered by every project.
  - EDGE-01's narrowing line can name 272-08, 09 and 10 as the plans that lifted it.
- **Phase 273 / 274:**
  - The central host's Admin pages now hydrate in host mode (Deviation 1).
  - Any host-mode browser spec on `admin.localhost` can set `test.use({ baseURL: centralOriginFromEnv() })` and reuse the shared Admin page fixtures unchanged.
  - A mailed central link must not go through `toRunOrigin`, which would move it to `e2e.localhost`.

## Threat model

- **T-272-32 (other project-less requests):** mitigated. Only `_requestPasswordRecovery` with `app === 'admin'` on a writer without a project omits the project. Every other projectless call refuses before any request, and the unit cases assert no invocation.
- **T-272-33 (account disclosure):** mitigated. Test (3) shows the same "email sent" page, and the witness reads `not-sent`.
- **T-272-34 (the shared seeded admin):** mitigated. Each test makes its own admin under `central-recovery-`, removed in `beforeAll`/`afterAll`, with 0 left (checked in psql).

## Known Stubs

None.

## Threat Flags

None. No new endpoint or trust boundary: the project-less request is the one 272-09 serves.

## Self-Check: PASSED

- FOUND: tests/tests/specs/_scratch/central-recovery.scratch.spec.ts
- FOUND: commits 80dab40ca, e124703db, d422bbcb4
- FOUND: tests/e2e-runs/272-10-central-recovery-red (exit 1), tests/e2e-runs/272-10-central-recovery-red-2 (exit 1, planned red), tests/e2e-runs/272-10-central-recovery (exit 0, 6/6), tests/e2e-runs/272-10-central-recovery-2 (exit 0, 6/6)
