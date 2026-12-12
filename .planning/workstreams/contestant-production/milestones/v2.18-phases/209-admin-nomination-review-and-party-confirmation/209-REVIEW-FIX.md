---
phase: 209-admin-nomination-review-and-party-confirmation
fixed_at: 2026-12-05T09:05:00Z
review_path: .planning/workstreams/contestant-production/phases/209-admin-nomination-review-and-party-confirmation/209-REVIEW.md
iteration: 1
findings_in_scope: 6
fixed: 6
skipped: 0
status: all_fixed
---

# Phase 209: Code Review Fix Report

**Fixed at:** 2026-12-05T09:05:00Z
**Source review:** `209-REVIEW.md`
**Iteration:** 1

**Summary:**
- Findings in scope: 6 (CR-01, WR-01 to WR-05)
- Fixed: 6 (WR-04 by `cfa87de07` before this pass, the other five here)
- Skipped: 0
- Info findings (IN-01 to IN-07): out of scope, left untouched

The choices made in each fix are logged under `## 209-REVIEW-FIX` in `209-OPERATOR-DECISIONS.md`. The full E2E run on the fixed tree is in `evidence/209-review-fix-full-run.md`.

## Fixed Issues

### CR-01: The placeholder predicate also matches an organization's own nomination, so a bulk Reject deletes a party's real nomination

**Status:** fixed: requires human verification (a logic change to a classification predicate)
**Files modified:** `apps/supabase/supabase/schema/509-admin-nomination-review-rpcs.sql`, `apps/supabase/supabase/migrations/00024_own_nomination_not_placeholder.sql`, `apps/supabase/supabase/migrations.manifest.json`, `apps/supabase/supabase/tests/database/74-own-nomination-not-placeholder.test.sql`, `.claude/skills/database/SKILL.md`, `.claude/skills/database/schema-reference.md`
**Commit:** `d420a24cf`
**Applied fix:** `private.nomination_is_placeholder` also requires that the creator holds no entity-scope editor grant on the nominated organization or alliance. `admin_pending_tasks` lists as `placeholder` only rows that ask for no parent. An organization's own unconfirmed nomination is now listed as `unconfirmed`, or only in its `requested-alliance` group when it asks for an alliance; `delete` and `merge` refuse it as `not-found`. Regression: pgTAP `74-own-nomination-not-placeholder` (14 assertions), red before the fix (12 failures, the delete actually removed the nomination) and green after.

### WR-01: An organization cannot ask to have its short name cleared, yet the approval reports success

**Status:** fixed: requires human verification (changes what a request means)
**Files modified:** `509-admin-nomination-review-rpcs.sql`, `migrations/00025_name_request_clear_short_name.sql`, `migrations.manifest.json`, `tests/database/75-name-request-clear-short-name.test.sql`, `packages/app-shared/src/data/schemas/nominationReview.schema.ts` (+ test), `apps/frontend/src/lib/contestant/components/nameChangeRequest/NameChangeRequest.svelte` (+ test), `apps/frontend/src/lib/api/base/dataWriter.type.ts`, the two database skill files
**Commit:** `db484d8ac`
**Applied fix:** the dialog sends `short_name: null` when the held short name is non-empty and the edited one is blank; `request_entity_name_change` accepts and stores the null; approval clears the column through `admin_update_entity`; `OrganizationNamesSchema.short_name` is `.nullable().optional()`. Regressions: pgTAP `75-name-request-clear-short-name` (6), two dialog unit tests and one schema test, each red before and green after.

### WR-02: Requested-party groups with more than 1000 members can never be resolved, and they fail every other row of a bulk call too

**Status:** fixed
**Files modified:** `apps/frontend/src/lib/admin/pendingTasks/bulkPlan.ts` (+ test), `apps/frontend/src/lib/admin/pendingTasks/components/ResolveRequestDialog.svelte` (+ test), `packages/app-shared/src/data/schemas/nominationReview.schema.ts`, `apps/frontend/messages/*/adminApp.pendingTasks.json` (seven locales), `apps/frontend/src/lib/types/generated/translationKey.ts`
**Commits:** `bbd900a9d`, `a2322ec6e` (import order)
**Applied fix:** `planBulk` splits a group into actions of at most `MAX_ACTION_MEMBERS` (1000) members, mapped to the same row and counted once. The resolve dialog checks at most 1000 members, says the rest are resolved afterwards, and sends nothing while more are checked. Regressions: one `bulkPlan` test and two dialog tests, red before and green after.

### WR-03: `apply()` can leave a caller's promise unresolved forever

**Status:** fixed
**Files modified:** `apps/frontend/src/routes/admin/(protected)/pending-tasks/+page.svelte`, `page.svelte.test.ts`
**Commit:** `b76eb9386`
**Applied fix:** `apply()` claims `sending` synchronously and answers a second call `undefined` without posting; a post that throws releases the claim and answers its caller. Regression: one page test, red before (two posts) and green after.

### WR-04: The comment-hygiene gate fails on decision ids in `bulkPlan.ts`

**Status:** fixed before this pass
**Commit:** `cfa87de07`

### WR-05: The `contestant-admin` handler's contract header still says six operations

**Status:** fixed
**Files modified:** `apps/supabase/supabase/functions/contestant-admin/index.ts`, `flowConformance.test.ts`
**Commit:** `ceb047ce1`
**Applied fix:** the header names the seven operations, `notify`'s body `{ operation, project_id, batch_id }`, its `project.edit_entities` gate and its claim limited to the caller's batch. Regression: a conformance test tying the header to `CONTESTANT_ADMIN_OPERATIONS`, red before and green after.

---

_Fixed: 2026-12-05T09:05:00Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
