---
phase: 209-admin-nomination-review-and-party-confirmation
plan: 07
subsystem: frontend-api
tags: [zod, app-shared, adapter, admin, nominations, notices, i18n, audit]
requires:
  - phase: 209-01
    provides: request_entity_name_change, get_entity_notices, admin_get_entity_notices, dismiss_contestant_notice, admin_get_nomination_panel, the eight audit actions in the CHECK
  - phase: 209-02
    provides: admin_nomination_actions and its per-row outcomes
  - phase: 209-03
    provides: admin_pending_tasks
  - phase: 209-04
    provides: contestant-admin notify ({ mailed, failed })
provides:
  - "@openvaa/app-shared nominationReview.schema.ts: PendingTasksPageSchema (rows discriminated on kind), NominationActionSchema / NominationActionsSchema, NominationActionsReplySchema, EntityNoticesSchema, NominationPanelSchema, NotifyReplySchema, NameChangeRequestReplySchema, ParentEntityListSchema, QUEUE_KINDS, NOMINATION_ACTION_OUTCOMES and their inferred types"
  - "CONTESTANT_ADMIN_RESULT_SCHEMAS.notify"
  - "SupabaseAdminWriter: listPendingTasks, nominationActions, notifyOutcome, getNominationPanel, getContestantNotices, listParentEntities; PENDING_TASKS_PAGE_SIZE and the outcome types"
  - "DataWriter / UniversalDataWriter / SupabaseDataWriter: requestNameChange, getNotices, dismissNotice; REFUSAL_CODES.nameRequestNotConfirmed (OV009)"
  - "CONTESTANT_AUDIT_ACTIONS and HISTORY_ACTION_KEYS with the eight review actions, labelled in seven locales"
affects: [209-08, 209-09, 209-10, 209-11, 209-12, 209-13, 209-14, 206 (native review of fi/sv)]
tech-stack:
  added: []
  patterns:
    - "A per-row outcome reply is accepted only when it holds exactly one result per action, in order"
    - "A unit test reads the database CHECK list from the schema file and holds the TypeScript mirror equal to it"
key-files:
  created:
    - packages/app-shared/src/data/schemas/nominationReview.schema.ts
    - packages/app-shared/src/data/schemas/nominationReview.schema.test.ts
  modified:
    - packages/app-shared/src/data/schemas/index.ts
    - packages/app-shared/src/data/schemas/contestantAdminResult.schema.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts
    - apps/frontend/src/lib/api/base/dataWriter.type.ts
    - apps/frontend/src/lib/api/base/universalDataWriter.ts
    - apps/frontend/src/lib/admin/contestants/labels.ts
    - apps/frontend/src/lib/admin/contestants/labels.test.ts
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.contestants.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
key-decisions:
  - "getNotices: NULL is undefined; an RPC error or a malformed answer throws (parse-posture guard and the data writer's read convention), not the plan's undefined"
  - "admin_pending_tasks' NULL filters are passed as (value ?? null) as string with reason comments; no Args override in supabase-types"
  - "nominationActions answers failure unless results are exactly one per action with index 0..n-1"
  - "listPendingTasks answers failure for a NULL (refused) read; the interface has no forbidden arm"
  - "notifyOutcome answers failure for a refusal, logging the refusal reason as the code"
  - "listParentEntities reads through scopedFrom (organizations or alliances), select('id, name'), unpaginated"
requirements-completed: []
duration: 25min
completed: 2026-12-04
---

# Phase 209 Plan 07: Client schemas and writer methods for nomination review Summary

**Every answer of plans 01-04 now has a strict zod schema in `@openvaa/app-shared`, and both apps reach every new operation through typed writer methods. The Admin App's writer reads a queue page, applies actions with per-row outcomes, asks for the outcome mail, reads a nomination panel and notices, and lists parties or alliances. The Contestant App's writer requests a name change, reads notices as editor or admin, and dismisses one. The eight new audit actions are mirrored and labelled in seven locales, and a unit test holds the mirror equal to the database CHECK. Unit tests pass (frontend 10854, app-shared 274), and `check` and the asserts are green. The plan makes no E2E run of its own; plan 08's covering run is its browser proof.**

## Performance

- **Duration:** about 25 min (22:20 to 22:45 UTC)
- **Started:** 2026-12-04T22:20Z
- **Completed:** 2026-12-04T22:45Z
- **Tasks:** 3
- **Files:** 2 created, 18 modified (20 files, +1509 / −10)

## Accomplishments

- `nominationReview.schema.ts`: every object is a `z.strictObject` (39 strict objects; the file follows the `strictObject` form of `contestantAdminResult.schema.ts`, not `.strict()`). The queue rows are a union discriminated on `kind`: the two group kinds, `placeholder`, `unconfirmed` and `name-change`. `accept_effect` is discriminated on `type`, and notices on `kind` (`name` notices carry entity names and `nomination_id: null`, `parent` notices carry `{ requested, outcome, parent_entity_type?, parent_entity_id? }`). Versions are kept as non-empty strings and never transformed. An organization's `current` name may be null, since the column is nullable. The action union validates members (1 to 1000, distinct ids compared case-insensitively), a symbol up to 50 characters and a reason up to 1000.
- `CONTESTANT_ADMIN_RESULT_SCHEMAS` gains `notify`, so `#invokeContestantAdmin('notify', …)` typechecks. The file header now says "seven answers".
- Admin writer: each RPC is a literal `rpc()` call with `p_project_id`. Error mapping: 42501 → `forbidden` and 22023 → `bad-input` for `nominationActions`, every other error → `failure`, and every error is logged by call and SQLSTATE only. A malformed answer goes through `reportAnswerFailure` and becomes `failure`. A NULL answer from a panel or notices read is `not-found`. `notifyOutcome` sends `{ operation: 'notify', project_id, batch_id }` with no `entity_type`. The queue offset is `(page − 1) × 50`, and the limit is 50.
- Data writer: `REFUSAL_CODES.nameRequestNotConfirmed = 'OV009'`. `requestNameChange` maps OV002 → `locked`, OV009 → `not-confirmed`, 42501 → `forbidden` and anything else → `failure`, and success → `{ ok, id, version }`, with the version being the exact `updated_at`. `getNotices` makes two literal `rpc()` calls chosen by `asAdmin`, each with an inline `p_project_id`. `dismissNotice` calls `dismiss_contestant_notice`. The three methods are declared on `DataWriter`, given public wrappers on `UniversalDataWriter` (argument checks, then the protected abstract `_method`), and implemented with TSDoc.
- Audit actions: `nomination.confirm`, `nomination.unconfirm`, `nomination.symbol`, `nomination.parent`, `nomination.merge`, `nomination.delete`, `entity.create` and `name.reject`, labelled in all seven catalogues. `labels.test.ts` now runs in the node environment and parses `admin_audit_log_action_check` from `110-admin-audit-log.sql`. It asserts that the set and the count equal `CONTESTANT_AUDIT_ACTIONS` (23 actions).

## Task Commits

1. **Task 1 RED:** `f8f9c9fb0` test(209-07): failing tests for the schemas and the admin writer methods (13 admin writer tests red, and the schema test could not import its module)
2. **Task 1 GREEN:** `091022802` feat(209-07): nomination review schemas and the admin writer's review methods [package]
3. **Task 2 RED:** `e91355ddd` test(209-07): failing tests for the contestant writer's name-change request and notices (10 red)
4. **Task 2 GREEN:** `3e2cd7a61` feat(209-07): the contestant writer requests a name change, reads notices and dismisses one [package]
5. **Task 3:** `88c699c01` feat(209-07): the eight nomination review audit actions with history labels in seven locales [package]. **This is the last code commit.** Plan 08 runs `git diff --stat 88c699c01 HEAD -- <07's files_modified>` before its covering run.

## Evidence

- `yarn workspace @openvaa/app-shared vitest run`: 16 files, 274 passed. `nominationReview.schema.test.ts` has a refused-extra-key case for every schema.
- `apps/frontend` `yarn vitest run` (whole suite): 388 files passed, 1 skipped; 10854 tests passed, 33 skipped.
- `yarn workspace @openvaa/frontend check`: 2584 files, 0 errors, 0 warnings.
- `yarn assert:project-scoped-queries` 0 violations, `yarn assert:adapter-casts` 0, `yarn assert:comment-hygiene` 0, `yarn assert:i18n-catalog-namespaces` 0 (947 keys). ESLint and Prettier are clean on every touched file.
- Acceptance greps: the four admin RPC literals → 4, `'notify'` → 1, the four data-writer RPC literals → 4, `OV009` → 1, `'name.reject'` in contestantAdminResult → 1, `nameReject` in labels.ts → 1, and `nameReject` in each of the seven catalogues → 1. `.strict()` → 0, because the file uses `z.strictObject` (39) as its sibling does. See Deviations.
- **Additions only in the two writers' existing code.** `git diff 091022802~1 88c699c01` of `supabaseAdminWriter.ts` and `supabaseDataWriter.ts` removes exactly these lines, each replaced by an extended form:
  ```
  -import type { Enums } from '@openvaa/supabase-types';
  -import { getLocalized, log, SERVED_ENTITY_TYPES, staticSettings } from '@openvaa/app-shared';
  -import type { LocalizedString, ServedEntityType } from '@openvaa/app-shared';
  -  entityChanged: 'OV007'
  ```
  No existing method body changed.

## E2E

None, as `209-01-PLAN.md` § Execution conventions decides for this plan. The served change is additive:
- a `REFUSAL_CODES` key that no existing path reads;
- new methods with no caller yet;
- audit-action labels that no stored row uses until plan 09 calls plan 02's RPC;
- a `notify` entry in a result map that only the new method reads.

The browser proof is plan 08's covering `--project perm-closed-project` run, and per-project deltas against `208.1-full` are recorded there. This plan has no run directory and no deltas.

## Files Created/Modified

See the frontmatter's `key-files`. `scripts/assert-project-scoped-queries.mjs` is listed in the plan but needed no change. Plans 01 and 03 had already declared all eight RPCs `requires p_project_id`, and `listParentEntities` reads through `scopedFrom`, which appends the project filter. The guard passes, with 33 raw client calls examined.

## Decisions Made

See the frontmatter's `key-decisions`. Each is logged with its alternatives and how to reverse it in `209-OPERATOR-DECISIONS.md` § 209-07. Wording: en is the plan's. fi and sv are best drafts that join Phase 206's native-review list. da, et, fr and lb are machine quality.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `getNotices` throws on an error or a malformed answer instead of answering `undefined`**
- **Found during:** Task 2 (lint)
- **Issue:** the adapter's parse-posture guard (`no-restricted-syntax` in `apps/frontend/eslint.config.mjs`) refuses a parse-failure branch that returns an empty value. The data writer's other reads throw on a failed or malformed answer.
- **Fix:** `parseRpcAnswer(EntityNoticesSchema, …)` throws a message that names the call and the paths, never a value. An RPC error throws `getNotices: <message>`. NULL is still `undefined`. The RED test's expectation was updated in the GREEN commit.
- **Commit:** `3e2cd7a61`

**2. [Rule 2 - Missing critical] `request_entity_name_change`'s reply parsed with a strict schema**
- **Issue:** the plan names no schema for `{ id, updated_at }`, but the plan's truth requires every answer to be parsed strictly.
- **Fix:** `NameChangeRequestReplySchema` was added to `nominationReview.schema.ts` with tests. A malformed reply is `failure`, reported through a `reportReplyFailure` helper that logs the call and the paths only.
- **Commit:** `3e2cd7a61`

**3. [Rule 2 - Missing critical] `nominationActions` checks that the results match the actions one to one**
- **Fix:** a reply whose `results` length differs from the action count, or whose `index` is not 0..n-1 in order, is `failure`.
- **Commit:** `091022802`

**4. The base class pattern:** the plan says the base class "throws 'not supported' as its other unimplemented methods do". `UniversalDataWriter` has no such methods. Every method is a public wrapper over a protected abstract, and `SupabaseDataWriter` is its only subclass. The new methods follow that pattern.

**5. `.strict()` count:** the acceptance grep for `.strict()` (at least 8) reads 0. The file uses the `z.strictObject` form of `contestantAdminResult.schema.ts` 39 times, which is the same strictness in zod 4.

**6. Test helper:** the admin writer test's mock chain gained a `then`, so that a read awaited without a terminal method (`listParentEntities`) settles. The existing 39 tests are unchanged and pass.

## Issues Encountered

`labels.test.ts` runs under jsdom by default, where `import.meta.url` is not a `file:` URL. The file now declares `@vitest-environment node`, as `environmentReference.test.ts` does.

## Known Stubs

None. The methods have no caller yet: plans 08 to 13 call them. This is the planned order.

## Threat Flags

None. Every surface is in the register:
- **T-209-29:** strict schemas everywhere. A malformed answer is `failure`, or a throw for `getNotices`, and never partial state.
- **T-209-30:** logs carry the call, the SQLSTATE or `reply`, and the schema paths. A test asserts that no name reaches a record.
- **T-209-31:** every RPC is a literal call with `p_project_id`, the parent list goes through `scopedFrom`, and the guard is green.

## TDD Gate Compliance

- Task 1: RED `f8f9c9fb0` precedes GREEN `091022802`.
- Task 2: RED `e91355ddd` precedes GREEN `3e2cd7a61`.
- Task 3 is `type="auto"` without TDD. Its parity test was written with the code.
- There are no refactor commits.

## Notes for Later Plans

- **Plan 08:** before the covering run, record `git diff --stat 88c699c01 HEAD -- <07's files_modified>`.
- **Plans 09/10 (actions):** validate posted JSON with `NominationActionsSchema` (1 to 1000 actions) or `NominationActionSchema`. Map `results[i]` to the i-th action. A `done` reply with `batchId !== null` should be followed by `notifyOutcome(batchId)`, whose failure does not undo anything. `created_entity_version` is on the result of a `create` or `accept` that created a party.
- **Plan 09 (queue):** `listPendingTasks({ kind?, electionId?, search?, page })` with a page size of `PENDING_TASKS_PAGE_SIZE` (50). `page.may_resolve` tells the page whether to offer actions. `page.elections` feeds the election filter. A NULL read is `failure`, so gate on `project.edit_entities` first.
- **Plan 11 (admin panel):** `getNominationPanel` and `getContestantNotices` answer `ok | not-found | failure`. `listParentEntities('organization' | 'alliance')` gives `{ id, name }` with a localized or null name.
- **Plan 12 (contestant profile):** `getNotices` **throws** on a failed or malformed read and answers `undefined` only for a refused read, so catch it in the load if notices are optional there. `requestNameChange` answers `ok | locked | not-confirmed | forbidden | failure`. `names` is `EntityNames`: a candidate's `{ first_name, last_name }` or an organization's `{ name, short_name? }`.
- **Docs:** the header of `contestant-admin/index.ts` still says "the six operations" (from 209-04). The app-shared header is fixed here.

## Self-Check: PASSED

- FOUND: `packages/app-shared/src/data/schemas/nominationReview.schema.ts`
- FOUND: `packages/app-shared/src/data/schemas/nominationReview.schema.test.ts`
- FOUND commit `f8f9c9fb0`
- FOUND commit `091022802`
- FOUND commit `e91355ddd`
- FOUND commit `3e2cd7a61`
- FOUND commit `88c699c01`
