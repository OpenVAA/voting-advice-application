---
phase: 267-per-project-settings-and-admin-contact
plan: 08
subsystem: frontend
tags: [settings, admin-contact, data-provider, multi-tenant, docs]
requires:
  - phase: 267-01
    provides: "DynamicSettings.admin?: { email: string }; StoredSettingsSchema admin.email"
  - phase: 267-03
    provides: "public.project_admin_contact(uuid) -> jsonb ({email} or NULL; anon-callable; never an opted-in admin)"
provides:
  - "SupabaseDataProvider._getAppSettings: project_admin_contact read for this.projectId in parallel with the row on every branch (readable row, open with no row, closed); a valid answer sets admin: { email } (that member alone) over everything else; NULL adds nothing; an error, a rejection or a malformed answer is logged once (log.error, address-free) and leaves admin unset"
  - "scoped-query guard: project_admin_contact dispositioned 'requires p_project_id'; docblock states the seven values get_public_app_settings answers"
  - "docs: publishers' app-settings § admin (explicit contact, static fallback, opt-in never shown); static-settings admin.email as the deployment's fallback"
affects: [267-09, 270.1, 265]
tech-stack:
  added: []
  patterns:
    - "A side read started before the main read and settled into a never-rejecting promise, so its failure costs only its own member"
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.concurrency.test.ts
    - scripts/assert-project-scoped-queries.mjs
    - apps/docs/src/routes/(content)/publishers-guide/app-settings/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/static-settings/+page.md
decisions:
  - "A NULL contact answer leaves a readable row's own stored admin.email in place (the function would answer the same address when it is well-formed under the SQL rule); a valid answer replaces it. A failed read likewise leaves the stored one."
  - "An empty-string email and a list answer are treated as malformed (reported, no admin), beside the plan's { email: 42 }, 'x' and {}."
  - "An answer with an extra member is not reported: only email is copied, silently."
requirements-completed: []  # STATIC-01, CFG-03: frontend halves done here; plan 09's full run closes them
metrics:
  duration: "about 2 h 30 min (of which about 1 h 40 min E2E)"
  completed: 2026-12-14
---

# Phase 267 Plan 08: the project's public contact on the settings Summary

Every page's `appSettings.admin.email` is now the project's explicit published contact when `project_admin_contact` answers one, and the static `admin.email` otherwise. The data provider reads the function for its own project beside the settings row on all three branches of `_getAppSettings` (readable row, open project with no row, closed project), copies only the answer's `email`, and places `admin: { email }` last. A NULL answer adds nothing; a failed, rejected or malformed read is reported once and touches no other member. `Feedback.svelte`, `ContactSupport.svelte`, `getEmailUrl` and `email.ts` are unchanged; no opted-in admin's address is ever on the settings.

Plan start: `788620b58`.

## Operator round

Every item at the ★, Q2 at the operator's answer: `admin?: { email: string }`, no `copyTo`, no component or `email.ts` change. Q5 at the ★: the serialized-settings leak case is a unit test (below), no E2E spec.

## Tasks

| Task | Commit | What |
|------|--------|------|
| 1 | `b6d429340` | the contact read in `_getAppSettings`, its 22 new cases (3 existing RPC-order assertions updated), the guard disposition and docblock |
| 1 (fix) | `13e714f07` | the adapter concurrency test's fake client gains an `rpc` (see Deviations) |
| 2 | `9aa32332f` | the two docs pages |

## Red-first outputs

`yarn workspace @openvaa/frontend vitest run supabaseDataProvider.test` before the implementation: `22 failed | 142 passed (164)`. The red assertions:

- three existing RPC-order cases, now expecting `project_admin_contact` first: `expected [ 'project_open_for_voters' ] to deeply equal [ 'project_admin_contact', …(1) ]`, `expected "vi.fn()" to be called 3 times, but got 2 times`, `expected [] to deeply equal [ 'project_admin_contact' ]`;
- the contact placed on each of the three branches and over a stored address: `expected undefined to deeply equal { email: 'a@x.fi' }`, `expected { email: 'explicit@x.fi' } to deeply equal { email: 'a@x.fi' }`;
- the extra-member answer (three branches), the failed read (three branches), the rejected read, the five malformed answers: `expected [] to have a length of 1 but got +0` (no report) and the missing `admin`;
- the serialized-settings leak case: `expected '{"header":{"showFeedback":true},"matc…' to contain 'admin-a@x.fi'` (its second half, with the function answering the address);
- the two concurrency cases: `expected [] to deeply equal [ 'project_admin_contact' ]` with the row pending, and the contact-pending case.

Passing before, as intended: the three "function answers null → no `admin`" cases and "keeps the explicit contact a readable row stores" (they pin that nothing is added).

After: `164 passed (164)`.

## Controls

- **Whole answer copied instead of `{ email }`.** `return { email: contact.email };` became `return contact as { email: string };` in the working copy: `3 failed | 161 passed`, red on the three "copies only the address of an answer with another member" cases. Restored from a saved copy; 164/164.
- **Guard disposition removed.** Deleting `project_admin_contact: 'requires p_project_id',`: `node scripts/assert-project-scoped-queries.mjs` reported `supabaseDataProvider.ts:149: rpc 'project_admin_contact' has no disposition in PROJECT_SCOPED_RPCS`. Restored; 0 violations.

## Gates

| Gate | Result |
|------|--------|
| `yarn workspace @openvaa/frontend vitest run supabaseDataProvider` | 164/164 |
| `yarn workspace @openvaa/frontend vitest run supabaseAdapter.concurrency` | 6/6 (after the fix commit) |
| `node scripts/assert-project-scoped-queries.mjs` | 0 violations |
| `yarn test:unit` | every workspace green but frontend: 12544 passed, 3 failed: `labelWrap.test.ts` (known) and two `supabaseAdapter.concurrency.test.ts` cases, fixed by `13e714f07` (6/6 after) |
| `yarn workspace @openvaa/frontend typecheck` | 0 errors, 0 warnings |
| `yarn typecheck` | green |
| `yarn lint:check` | green (one pre-existing warning in `IdentityProviderGate.svelte.test.ts`, not this plan's) |
| `yarn format:check` | green |
| `yarn workspace @openvaa/docs validate:links` | 0 findings |
| Acceptance greps | `rpc('project_admin_contact', { p_project_id: this.projectId })` 1; `project_admin_contact: 'requires p_project_id'` 1; `copyTo` in the provider 0; `git diff --stat 788620b58..HEAD -- apps/frontend/src/lib/utils/email.ts apps/frontend/src/lib/dynamic-components/feedback apps/frontend/src/lib/dynamic-components/contactSupport` empty |

## Targeted E2E runs (baseline `tests/e2e-runs/266-full`)

All five at `13e714f07`, the plan's last commit (the docs commit `9aa32332f` precedes it), each run's `head` file recording it.

| Run dir | Exit | Void | Run total | Project passed / failed / did not run | Baseline | Delta | Title pin |
|---------|------|------|-----------|------------------|----------|-------|-----------|
| `267-08-voter-journey` | 0 | no | 5 passed | 3 / 0 / 0 | 3 | 0 | `voter journey › full voter journey end-to-end` passed |
| `267-08-perm-show-feedback-survey` | 0 | no | 457 passed (its chain, 23 min) | 6 / 0 / 0 | 6 | 0 | `perm-show-feedback-survey (EPERM-09) › header-feedback visible on voter intro; click opens feedback-form` passed |
| `267-08-perm-closed-project` | 0 | no | 1034 passed (the whole suite, 55 min) | 22 / 0 / 0 | 22 | 0 | `a project that is not open for voters › anon can reach the candidate login and the admin login on a closed project` passed |
| `267-08-contestant-a11y-scan` | 0 | no | 55 passed | 45 / 0 / 0 | 45 | 0 | `axe accessibility scan — cand-home` passed |
| `267-08-a11y-smoke` | 0 | no | 26 passed | 24 / 0 / 0 | 24 | 0 | `axe accessibility scan — home` passed |

## Deviations from Plan

**1. [Rule 3 - Blocking] The adapter concurrency test's fake client had no `rpc`**
- **Found during:** the whole-repo `yarn test:unit` after Task 1.
- **Issue:** `supabaseAdapter.concurrency.test.ts` drives `getAppSettings` through a tagged fake client with only `from`; the new contact read threw `TypeError: this.supabase.rpc is not a function` in two cases.
- **Fix:** the fake gains `rpc: vi.fn(() => Promise.resolve({ data: null, error: null }))` (a project with no explicit contact), typed on `TaggedClient`; its docblock's sentence drops a planning reference (`162.1-07`) while being edited. The cases' assertions are unchanged (each client still serves only `app_settings` from `from`).
- **Files modified:** `apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.concurrency.test.ts` (outside the plan's file list).
- **Commit:** `13e714f07`.

**2. [Test] Three existing RPC-order assertions updated**
- "returns an empty object … open project", "asks the public settings function for its own project" and the readable-row case now expect `project_admin_contact` as the first call (the last renamed from "asks neither RPC" to "asks only for the public contact, neither the openness nor the public settings"). Their result expectations are unchanged.

**3. [Lint] `Promise.withResolvers` for the deferred mocks**
- The repository's `func-style` rule refuses an arrow assigned to a variable, so the two concurrency cases use `Promise.withResolvers` (as other frontend tests do), and the provider's `withContact` is a nested function declaration.

ROADMAP.md and REQUIREMENTS.md are not touched; the requirements stay open for plan 09's full run.

## Known Stubs

None.

## Threat Flags

None. The only new call is `project_admin_contact`, anon-callable by design (plan 03), dispositioned `requires p_project_id`. T-267-70 (only `email` copied; leak case), T-267-71 (failure leaves every other member; three branches), T-267-72 (string, non-empty `email` validated) and T-267-73 (`p_project_id: this.projectId`, guard control red) are each pinned by a unit case.

## Rebase note

v2.20's quick task `261123-qht` adds a third `ContactSupport` reader through its sentence mode; it reads `appSettings.admin.email`, which is now the public contact, and needs no change. Phase 265 shares `supabaseDataProvider.ts`: only the body of `_getAppSettings` and the `log` import changed here; the contact read uses `this.projectId`, so Phase 265's rerouting of the provider's project carries it.

## Notes for plan 09

- No fixture stores `admin.email` and nobody opts in, so the full run exercises the NULL path end to end (every page as before); the answered path is pinned by the unit cases.
- Every page's root load now makes one more anonymous RPC (`project_admin_contact`, in parallel with the row read). The targeted `perm-closed-project` run was the whole suite: 1034/1034 at `13e714f07`.
- The SQL address rule is looser than zod's `z.email()` (`a@b.c`, non-ASCII, `a..b@c.d`); the visible contact follows the SQL answer because the provider places it last.

## Self-Check: PASSED

- Files: the six modified files exist; `git diff --stat 788620b58..HEAD` lists them and nothing else.
- Commits `b6d429340`, `9aa32332f` and `13e714f07` are in `git log`.
- Run directories `267-08-voter-journey`, `-perm-show-feedback-survey`, `-perm-closed-project`, `-contestant-a11y-scan` and `-a11y-smoke` each have `exit` 0, no VOID marker and `head` `13e714f07`.
