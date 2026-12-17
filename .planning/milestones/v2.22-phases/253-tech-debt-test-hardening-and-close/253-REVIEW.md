---
phase: 253-tech-debt-test-hardening-and-close
reviewed: 2026-12-14T15:22:38Z
depth: deep
files_reviewed: 44
files_reviewed_list:
  - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts
  - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts
  - apps/frontend/src/lib/contestant/tasks/closedReason.ts
  - apps/frontend/src/lib/contestant/tasks/closedReason.test.ts
  - apps/frontend/src/lib/contestant/tasks/index.ts
  - apps/frontend/src/lib/contestant/utils/entityDescriptor.test.ts
  - apps/frontend/src/lib/dynamic-components/navigation/contestant/ContestantNav.svelte
  - apps/frontend/src/lib/i18n/tests/catalogue.testUtils.ts
  - apps/frontend/src/lib/routes/selectionOrder.ts
  - apps/frontend/src/lib/routes/selectionOrder.test.ts
  - apps/frontend/src/routes/(voters)/elections/+page.svelte
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/elections/+page.svelte
  - apps/supabase/package.json
  - apps/supabase/supabase/functions/_shared/clients.ts
  - apps/supabase/supabase/functions/_shared/deploymentChecks.ts
  - apps/supabase/supabase/functions/_shared/deploymentChecks.test.ts
  - apps/supabase/supabase/functions/_shared/mailTemplates.ts
  - apps/supabase/supabase/functions/_shared/signInLink.test.ts
  - apps/supabase/supabase/functions/account-access/addressConfirmation.ts
  - apps/supabase/supabase/functions/account-access/addressConfirmation.test.ts
  - apps/supabase/supabase/functions/account-access/index.ts
  - apps/supabase/supabase/functions/account-access/linkIssue.ts
  - apps/supabase/supabase/functions/account-access/linkIssue.test.ts
  - apps/supabase/supabase/functions/contestant-admin/index.ts
  - apps/supabase/supabase/functions/contestant-admin/operations.ts
  - apps/supabase/supabase/functions/contestant-admin/operations.test.ts
  - apps/supabase/supabase/functions/identity-callback/flowConformance.test.ts
  - apps/supabase/supabase/functions/identity-callback/index.ts
  - apps/supabase/supabase/functions/identity-callback/verifyConfig.test.ts
  - apps/supabase/supabase/functions/send-email/index.ts
  - apps/supabase/supabase/functions/send-email/templateVars.test.ts
  - packages/dev-seed/src/supabaseAdminClient.ts
  - packages/dev-seed/src/writer.ts
  - packages/dev-seed/tests/integration/default-template.integration.test.ts
  - packages/dev-seed/tests/writer.test.ts
  - tests/tests/fixtures/contestant/contestantProfilePage.fixture.ts
  - tests/tests/fixtures/contestant/perm-contestant-nominations.ts
  - tests/tests/fixtures/contestant/perm-startfromcg.ts
  - tests/tests/specs/perm/perm-startfromcg.spec.ts
  - tests/tests/utils/contestantAxeScan.ts
  - tests/tests/utils/contestantReachUrl.ts
  - tests/tests/utils/contestantReachUrl.test.ts
  - tests/tests/utils/permStateSteps.ts
  - tests/scripts/e2e-run.sh
findings:
  critical: 0
  warning: 0
  info: 4
  total: 4
status: issues_found
---

# Phase 253: Code Review Report

**Reviewed:** 2026-12-14T15:22:38Z
**Depth:** deep
**Files Reviewed:** 44 (the 43 files of `git diff 028ff8e93..84a640fce`, minus `.planning` and `yarn.lock`, plus the `tests/scripts/e2e-run.sh` resolution of merge `19b74a062`)
**Status:** issues_found (info only)

## Summary

I found no blocker and no warning. What I checked:

- **Edge Functions lint fixes.** I read each of the 11 `func-style` rewrites, in `deploymentChecks.ts`, `mailTemplates.ts` (×3), `account-access/index.ts`, `deploymentChecks.test.ts` (×2) and `addressConfirmation.test.ts` (×4). Each keeps its body, uses no `this` or `arguments`, and is only called after its declaration, so hoisting changes nothing. No new name shadows a parameter. The `T[]` → `Array<T>` changes affect types only. I also checked the reordered imports: no module under `functions/` runs a top-level side effect (no top-level `requireEnv`, `Deno.env` or client construction), so the new evaluation order is harmless. `yarn workspace @openvaa/supabase lint` exits 0, and vitest passes 43 files and 1797 tests.
- **Merge `19b74a062`, `e2e-run.sh`.** All three conflict hunks are comment-only, and the resolution keeps both sides. The merged file still has our `RESTORE`, `--no-restore` parse, `restore_wanted`, the `restore=on|skipped` posture line, `config_workers` and `expected_workers`. It also has akita's `stack_slot_export`, `STACK_PROJECT_ID`, and the `stack_slot_port` 5273/8777/9443. No "shared stack" wording is left. `bash -n` passes, and `e2eRunRestore` and `e2eRunPosture` pass (22 tests). `LONG_SERIAL_FIRST` is in `playwright.config.ts`, which auto-merged. Akita's opt-in VoiceOver projects sit inside `BASE_PROJECTS`, so the `QUEUED_PROJECTS` length check still holds.
- **dev-seed portraits.** `writtenExternalIds` reads the snake_case `external_id` that every generator emits. The filter keeps the order of the selection, so `i % N` is unchanged on a clean database. The new tests compare real portrait bytes by index (portrait-01 and portrait-02 differ), so they are not vacuous.
- **Anon RLS guard.** Each read's error is now asserted. `get_nominations` returns the nomination `id`, so matching by id is sound. An empty seeded set fails the `> 0` assertions rather than passing.
- **supabaseDataWriter.** The organization branch omits `firstName`/`lastName`/`order` and gives `subtype: ''` in place of `null`. The application never writes `subtype` (the column-grant comment says so), so no write sends `''` back.
- **closedReasonOf.** Both former inline rules are reproduced exactly (`find` and `some` are equivalent here), and it is called synchronously inside each `$derived` scope. Neither caller destructures a context accessor, and `dataRoot` is read through `ctx.dataRoot` in `listedElections`' callers.
- **E2E helpers.** The required-badge selector matches both `Input.svelte` render sites (lines 672 and 941–943, direct children). The negative control in 253-01-SUMMARY shows the new assertion fails where the old one passed.
- **Comment hygiene.** I grepped the added lines for planning ids, `phase`, `previously` and `used to`: nothing.

## Info

### IN-01: `closedReason.ts` restates types it already has or imports elsewhere

**File:** `apps/frontend/src/lib/contestant/tasks/closedReason.ts:10-24`
**Issue:**
- `ClosedReasonKey` is exported but used nowhere, in this file or in any other.
- `ClosedReason` writes out the same three key literals again instead of using it.
- `ClosedReasonEntityType` restates `ServedEntityType` from `@openvaa/app-shared` (`['candidate', 'organization']`). If a served type is added, the two lists must be edited together. Typecheck would catch it at the callers, but it is still two lists.

**Fix:**
```ts
import type { ServedEntityType } from '@openvaa/app-shared';
export type ClosedReason =
  | { reason: 'noNomination'; key: `contestantApp.common.closedReason.noNomination.${ServedEntityType}` }
  | { reason: 'previewNotReady'; key: 'contestantApp.common.closedReason.preview' | 'contestantApp.common.closedReason.previewNoQuestions' };
export type ClosedReasonKey = ClosedReason['key']; // or drop it
```

### IN-02: `getEntityUserData` maps four columns by hand, bypassing the column map

**File:** `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts:578-585`
**Issue:** `sort_order → order`, `first_name → firstName` and `last_name → lastName` are written out as literals. They duplicate what `mapRow`/`COLUMN_MAP` already encodes, and the checklist says row mapping goes through that map (§ Supabase Adapter). If the map changes, these properties go out of step without any warning. The behaviour today is correct, and the null-handling reason for the change is legitimate.
**Fix:** Keep the null handling, but take the property names from the shared map, e.g. `COLUMN_MAP.sort_order`. Or add a test that pins the hand-written names to `mapRow`'s output for a non-null row.

### IN-03: The reach predicates match `/contestant` anywhere in the pathname

**File:** `tests/tests/utils/contestantReachUrl.ts:8-10`
**Issue:** `/\/contestant(\/|$)/` and `/\/contestant\/login(\/|$)/` are unanchored. Any pathname that contains a `/contestant/` segment at any depth counts as inside the Contestant App. One real route does this: `/api/contestant/identity-provider/...`. The doc says only "with or without a locale prefix". This looseness is inherited from the old full-URL regexes, but this phase rewrote the predicates to make them exact.
**Fix:** Anchor to an optional single locale segment, and add `/api/contestant/x` as a negative case in `contestantReachUrl.test.ts`:
```ts
const CONTESTANT_APP_PATH = /^(?:\/[a-z]{2}(?:-[A-Za-z]+)?)?\/contestant(?:\/|$)/;
const CONTESTANT_LOGIN_PATH = /^(?:\/[a-z]{2}(?:-[A-Za-z]+)?)?\/contestant\/login(?:\/|$)/;
```

### IN-04: No `listedElections` test applies both filters with a non-empty result

**File:** `apps/frontend/src/lib/routes/selectionOrder.test.ts:524-554`
**Issue:** The nomination elections step calls `listedElections` with both `constituencies` and `elections: admissible` under a group-first setting. The only test of that combination expects `[]` (national and municipal given, region-1 chosen). An implementation that returned `[]` whenever `elections` is given would pass it. A small related redundancy: the voter `/elections` page still computes `constituencyFirst` through `usesSingleConstituencyGroup`, and `listedElections` calls the same function again.
**Fix:** Add a case such as `elections: electionsOf(dataRoot, 'regional', 'municipal')` with region-1 under `REGIONS_FIRST`, expecting `electionsOf(dataRoot, 'regional')`.

---

_Reviewed: 2026-12-14T15:22:38Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: deep_
