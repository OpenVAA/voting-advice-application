---
phase: 209-admin-nomination-review-and-party-confirmation
verified: 2026-12-05T08:21:30Z
status: passed
score: 4/4 must-haves verified
overrides_applied: 0
---

# Phase 209: Admin Nomination Review and Party Confirmation Verification Report

**Phase Goal:** An administrator keeps candidates' self-defined nominations correct, including the parent parties they asked for.
**Verified:** 2026-12-05T08:21:30Z
**Status:** passed (with three non-blocking warnings, below)
**Re-verification:** No (initial verification)

## Goal Achievement

### Observable Truths (ROADMAP success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | An administrator sees a queue of the parent parties candidates requested and can confirm or reject each; the candidate's nomination shows the outcome (ADMIN-05) | VERIFIED | `public.admin_pending_tasks` (`509-admin-nomination-review-rpcs.sql:1332`) lists five kinds, groups requests by (election, `private.requested_name_key`), computes the accept effect (link / ambiguous / create). `public.admin_nomination_actions` (`:696`) implements link / create / accept / reject / confirm / unconfirm / symbol / merge / delete / approve-name / reject-name, each in its own sub-transaction, version-guarded (OV007 -> `changed`), parent-required refused (OV008), `nomination.confirm` gated (42501), audited by column/ids only, and records a `contestant_requests` notice with the batch id. Route `/admin/pending-tasks` (`+page.server.ts` `apply` -> `writer.nominationActions` -> `writer.notifyOutcome`), linked from `AdminNav.svelte:46` and the admin home. Outcome shown on the contestant nominations page (`nominations/+page.svelte:398-434`, `parentNoticeOf`, Dismiss). Mailed via `contestant-admin` `notify` (`operations.ts:298`, `admin_request_notice_claim`, seven-locale `REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES`). E2E `queue:` tests 362-604 pass in `209-full`. |
| 2 | An administrator can view a candidate's nominations and correct them, and an editor the candidate has open does not overwrite the correction (ADMIN-06) | VERIFIED | `NominationsPanel` mounted on the admin contestant page (`contestants/[entityType]/[entityId]/+page.svelte:275-276`, `{#key nominationVersions}`), with symbol, confirm/unconfirm, Confirm all actions in `+page.server.ts:245-279` through `nominationActions`; Edit nominations link (`:169`) opens act-as's editor. pgTAP 72 asserts `symbol keeps a confirmed nomination confirmed` (D-57/D-47). Conflict proof: three `conflict:` E2E tests (spec 948, 963, 981) open the contestant editor first, make an admin panel symbol save, panel confirm and queue link, then assert the editor's save answers `changed` and shows the admin's value, with the DB row checked. All green in `209-full`. |
| 3 | A contestant can request a name change from the profile; an administrator approves or rejects it from the same queue, and the contestant sees and is mailed the outcome (ADMIN-08) | VERIFIED | `public.request_entity_name_change` (`509:133`) refuses under `locked` (OV002) and for an unconfirmed entity (OV009), per D-68; one pending request per entity (`contestant_requests_one_pending_name` unique index). `NameChangeRequest` mounted on the profile (`profile/+page.svelte:445`), built on the shared `EntityProfileFields`. Queue kind `name-change`; approve goes through `public.admin_update_entity` (version-guarded, audited, D-13), reject writes `name.reject` audit with no values and the reason on the notice only. E2E `name:` tests 1013-1105 assert pending state, approval, rejection with reason, mails (fi and en), conflict with an unsaved profile edit, and act-as read-only. |
| 4 | The admin screens pass the axe scan and their E2E tests are in the full suite | VERIFIED | 14 `declareLightAndDarkScans` pairs in `admin-nomination-review.spec.ts` (queue with selection and bar, empty search, resolve, create-party, merge, bulk-reject confirmation, result report, notice on the nominations page, panel, confirm prompt, name-change dialog, profile with pending + decision, approve/reject prompts). Project `admin-nomination-review` is in the default run (`playwright.config.ts:785`, in `PERM_CHAIN_ANCHOR`). Independently re-read `tests/e2e-runs/209-full/results.json`: expected 973, unexpected 0, flaky 0, skipped 0; `admin-nomination-review` 47/47 `expected`; `exit`/`wrapper-exit` 0; no `VOID-host-suspend.txt`; run HEAD `2274c97d6`, and `git diff 2274c97d6 HEAD -- apps packages tests` is empty. No `.skip`/`.fixme`/`.only` in the spec. |

**Score:** 4/4 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `apps/supabase/supabase/migrations/00021..00023` | contestant_requests, nomination actions, pending tasks | VERIFIED | Present; `assert:migrations-frozen` 23 migrations, schema-equivalence EQUAL (evidence) |
| `apps/supabase/supabase/schema/111-contestant-requests.sql` | requests/notices table, dismissal triggers, name key | VERIFIED | 193 lines; table, one-pending unique index, field-change cleanup triggers, `requested_name_key` |
| `apps/supabase/supabase/schema/509-admin-nomination-review-rpcs.sql` | request/notice/panel reads, actions, queue | VERIFIED | 1605 lines, substantive, no stubs |
| `apps/supabase/supabase/tests/database/71..73-*.test.sql` | pgTAP | VERIFIED | Present; evidence `test:db` Files=81 Tests=3774 PASS |
| `apps/supabase/supabase/functions/contestant-admin/` `notify` | outcome mail | VERIFIED | `operations.ts:298`; 168 function tests pass (re-run here) |
| `apps/frontend/src/lib/admin/components/table/AdminTable.svelte` | generic table (D-64) | VERIFIED | Used by `ContestantTable.svelte` and `pending-tasks/+page.svelte` |
| `apps/frontend/src/routes/admin/(protected)/pending-tasks/` | queue page, apply, upload | VERIFIED | Load, `apply`, `uploadPartyImage`; wired to nav |
| `apps/frontend/src/lib/admin/pendingTasks/` (bulkPlan, components) | bulk plan, dialogs, report | VERIFIED | `CreatePartyDialog` imports `EntityProfileFields` (D-67) |
| `apps/frontend/src/lib/admin/contestants/components/NominationsPanel.svelte` | panel | VERIFIED | Mounted on contestant page |
| `apps/frontend/src/lib/contestant/components/nameChangeRequest/` | name change request | VERIFIED | Mounted on profile |
| `apps/frontend/src/lib/contestant/components/entityProfileFields/` | shared profile fields | VERIFIED | Used by profile, name-change dialog, create-party dialog |
| `tests/tests/specs/admin/admin-nomination-review.spec.ts` | E2E | VERIFIED | 1276 lines, 47 tests in the full run |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| AdminNav / admin home | `/admin/pending-tasks` | `getRoute.current('AdminAppPendingTasks')` | WIRED |
| pending-tasks `apply` | `admin_nomination_actions` | `writer.nominationActions` | WIRED |
| pending-tasks `apply` | `contestant-admin` `notify` | `writer.notifyOutcome(batchId)` | WIRED |
| `notify` | `admin_request_notice_claim` | service-role RPC | WIRED |
| contestant page actions | `admin_nomination_actions` | `writer.nominationActions([...])` (symbol, confirm, confirmAll) | WIRED |
| profile | `request_entity_name_change` / notices | `NameChangeRequest`, `createEntityNotices` | WIRED |
| nominations page | notices / dismissal | `createEntityNotices`, `parentNoticeOf`, `dismissNotice` | WIRED |
| approve-name | `admin_update_entity` | `PERFORM` inside the action | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|----------|------|--------|-----------|--------|
| Pending tasks page | `page.rows` | `admin_pending_tasks` over `nominations` / `contestant_requests` | Yes (E2E finds seeded reserved rows) | FLOWING |
| NominationsPanel | `nominations` | `admin_get_nomination_panel` | Yes | FLOWING |
| Nominations page notices | `notices.current` | `get_entity_notices` / `admin_get_entity_notices` | Yes | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Queue, bulk plan, panel, name-change unit tests | `npx vitest run` on pending-tasks route, `lib/admin/pendingTasks`, `NominationsPanel`, `nameChangeRequest` | 176 passed | PASS |
| Outcome mail operation | `npx vitest run supabase/functions/contestant-admin` | 168 passed | PASS |
| Full E2E result file | parse `tests/e2e-runs/209-full/results.json` | 973 expected, 0 unexpected/flaky/skipped; project 47/47 | PASS |

### Probe Execution

Not applicable: no probe scripts declared by this phase.

### Requirements Coverage

| Requirement | Source Plans | Status | Evidence |
|-------------|--------------|--------|----------|
| ADMIN-05 | 14 plans | SATISFIED | Truth 1 |
| ADMIN-06 | 6 plans | SATISFIED | Truth 2 |
| ADMIN-08 | 12 plans | SATISFIED | Truth 3 |

No orphaned requirements: REQUIREMENTS.md maps exactly ADMIN-05, ADMIN-06, ADMIN-08 to Phase 209. They are still unticked by design (ticked by the orchestrator at close).

### CONTEXT decisions D-48..D-70

Checked against code: D-48/D-49/D-50 (link/create clears the key, reject stands alone, refused OV008 where a parent is required, neither confirms), D-51 (42501 for non-`nomination.confirm`; project editor read-only, E2E), D-53/D-54 (grouping, five kinds), D-55 (confirm/merge/delete placeholder, delete refused where a child requires a parent), D-56/D-57/D-59/D-60 (panel, symbol keeps confirmation, version guard, conflict E2E), D-61/D-62 (notice + mail, reason on the notice only, audit carries column names/ids only, notice cleared on dismissal or field change), D-63/D-68 (one pending per entity, `locked` and unconfirmed refused, act-as read-only), D-64 (one `AdminTable`), D-65 (bulk bar, per-row report), D-66 (normalised name in any locale, ambiguous refused, others proceed), D-67 (created confirmed; dialog uses shared `EntityProfileFields`; bulk creates default-locale name only), D-69 (delete records `removed` notices for children; confirm/merge none), D-70 (panel writes gated; parent-required reject in pgTAP). All honoured.

209-OPERATOR-DECISIONS.md: no entry contradicts a locked decision. Two departures of form, not substance, noted for the operator:
- 209-11: a single nomination's confirm asks in an inline prompt rather than a modal "dialog" (D-58); the prompt still says what voters will see ("Voters will see", asserted in E2E and scanned by axe).
- 209-11: Edit nominations sits in the page heading beside Open in Contestant App rather than inside the panel (D-56 names the action, not its location).

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `apps/frontend/src/lib/admin/pendingTasks/bulkPlan.ts` | 37, 39 | `D-NN` decision ids in a TSDoc comment (`(D-65, D-66)`, `(D-55)`, `(D-62)`, `(D-49, D-70)`) | WARNING | Violates CLAUDE.md comment hygiene ("Don't cite ... `D-NN` decision ids"); `assert:comment-hygiene` does not catch this form. Delete the parentheticals before merge. |
| `apps/frontend/messages/*/adminApp.pendingTasks.json` | `search.placeholder` | Placeholder "Name, party or constituency" promises a constituency search the RPC does not do | WARNING | Misleading UI string; logged in `deferred-items.md` § 209-16 with no follow-up phase. Not part of a success criterion. |
| (phase diff) | - | `TBD`/`FIXME`/`XXX`/`TODO`/placeholder text | none | No debt markers added by the phase |

Also noted (not caused by this phase): `deferred-items.md` § 209-01 records a once-observed lost Sign in click in `admin-account-flows.spec.ts:161`, root cause not found. The phase's full run passed it (25/25), but under the project's no-flaky rule it is an open defect needing a root-cause fix and has no referenced follow-up item.

### Human Verification Required

None. VALIDATION.md lists no manual-only verifications; the native review of the new fi/sv strings is already on Phase 206's list.

### Gaps Summary

No gaps. All four success criteria are achieved in the codebase and proven by pgTAP, unit tests and a complete green full E2E run on the verified tree. Recommended before merge: strip the `D-NN` references from `bulkPlan.ts`, decide the search placeholder wording, and schedule the root-cause work on the `admin-account-flows` lost click.

---

_Verified: 2026-12-05T08:21:30Z_
_Verifier: Claude (gsd-verifier)_
