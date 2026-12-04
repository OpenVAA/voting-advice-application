---
phase: 209-admin-nomination-review-and-party-confirmation
plan: 04
subsystem: edge-functions
tags: [supabase, edge-function, contestant-admin, mail, i18n, notices]
requires:
  - phase: 208
    provides: contestant-admin function, its gate, renderAddressChangeNotice and the per-recipient send pattern
  - phase: 209-03 (contract only)
    provides: the answer shape of public.admin_request_notice_claim (built against a mocked RPC here)
provides:
  - REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES (seven locales, frozen) and renderRequestOutcomeNotice in _shared/mailTemplates.ts
  - RequestOutcomeNotice / RequestOutcomeValues / RequestOutcomeSentences types
  - contestant-admin `notify` operation: { operation, project_id, batch_id } -> { mailed, failed }
  - NotifyRequest and ContestantNotifyResult in contestant-admin/contract.ts
affects: [209-03, 209-07, 209-09, 209-10, 209-14, 206 (native review of fi/sv)]
tech-stack:
  added: []
  patterns:
    - "One-pass placeholder replacement (`/\\{(appName|requested|party|reason)\\}/g` with a replacer), so an inserted value is never scanned again"
    - "An operation that names no entity type is parsed in its own branch before the base entity-type check"
key-files:
  created: []
  modified:
    - apps/supabase/supabase/functions/_shared/mailTemplates.ts
    - apps/supabase/supabase/functions/_shared/mailTemplates.test.ts
    - apps/supabase/supabase/functions/contestant-admin/contract.ts
    - apps/supabase/supabase/functions/contestant-admin/contract.test.ts
    - apps/supabase/supabase/functions/contestant-admin/operations.ts
    - apps/supabase/supabase/functions/contestant-admin/operations.test.ts
key-decisions:
  - "notify answers { mailed, failed }: mailed counts sends the transport accepted, failed those it refused; nothing is retried (the claim has already marked the notices mailed)"
  - "A claim refusal ({ refused }) is passed through; a thrown claim RPC is the internal error; a claim of any other shape is the internal error and sends nothing"
  - "A recipient listed twice for one contestant (case-insensitive address) gets one mail"
  - "A claim whose entries all have no recipient answers { mailed: 0, failed: 0 } without reading the mail settings"
  - "Reason sentence only for a rejected or removed outcome with a non-blank reason; the reason paragraph follows its outcome sentence"
  - "Missing values: {requested} falls back to the party name and {party} to the requested name; a party name is read in the rendered locale, then the project default, then any locale with non-blank text"
  - "Html part: every paragraph escaped, line breaks rendered as <br>; subject carries only {appName}"
requirements-completed: []
duration: 25min
completed: 2026-12-04
---

# Phase 209 Plan 04: Request-outcome notice mail and the contestant-admin `notify` operation Summary

**The outcome mail for resolved requests now exists in all seven mail locales: link, add, reject or remove a parent, and approve or reject a name change. It carries the app name and no link. User-supplied names and reasons appear as written in the text part and escaped in the html part. A new `contestant-admin` `notify` operation claims a batch through `admin_request_notice_claim` as the verified caller and mails each editor of each claimed contestant once, in that editor's own locale. It answers `{ mailed, failed }`, and a failed send never undoes the resolution. Unit tests pass (1622/1622), `deno check` is green, and the targeted `admin-contestants` run is green with delta 0.**

## Performance

- **Duration:** about 25 min (19:35 to 20:00 UTC), of which about 6 min was the E2E run
- **Started:** 2026-12-04T19:35Z
- **Completed:** 2026-12-04T20:00Z
- **Tasks:** 2 (both TDD)
- **Files:** 0 created, 6 modified

## Accomplishments

- `REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES` is frozen per locale. Each locale has `subject` (`{appName}` only), `parentLinked`, `parentCreated`, `parentRejected`, `parentRemoved`, `nameApproved`, `nameRejected`, `reason` and `closing`.
- `renderRequestOutcomeNotice({ locale, defaultLocale, notices, settings })` writes one paragraph per notice in the order given. A notice's reason paragraph follows it only for a rejection or a removal with a non-blank reason, and the closing comes last. Every placeholder is filled in one pass by a replacer function. The html part is wrapped in `<div lang>` and escaped, with line breaks rendered as `<br>`.
- Contract: `notify` `{ project_id, batch_id }` is parsed in its own branch before the entity-type check, so it needs no `entity_type` and ignores one if present. `NotifyRequest`, `ContestantNotifyResult` and `ContestantAdminResults.notify` are added.
- Operation: the order is claim RPC, then refusal passthrough, then a strict shape check of the claim, then `readMailSettings`, then one render and one send per recipient. A failed send is counted, logged with a fixed message plus `describeFailure`, and the remaining sends continue. A duplicate address within one contestant is mailed once. A claim whose entries have no recipients answers `{0, 0}` without reading settings.
- `contestant-admin/index.ts` is unchanged (`git diff a4569c417 -- …/index.ts | wc -l` = 0). The gate and the actor (the verified user id) stay as they were.

## Task Commits

1. **Task 1 RED:** `a7fe78aec` (test): request-outcome notice tests
2. **Task 1 GREEN:** `c6ebfa583` (feat): templates and renderer
3. **Task 2 RED:** `417003015` (test): `notify` contract and operation tests
4. **Task 2 GREEN:** `90501d23a` (feat): `notify` contract and operation

## Evidence

**RED (Task 1):** `yarn workspace @openvaa/supabase test:unit`: 50 failed, all in `_shared/mailTemplates.test.ts` (the renderer and templates did not exist). Every other test passed.
**GREEN (Task 1):** 1596/1596 passed.
**RED (Task 2):** 20 failed: 3 in `contract.test.ts` (the seven-operations list, the notify parse, the ignored entity type) and 17 in `operations.test.ts` (every `notify` case). The batch-id refusal cases already passed, because `notify` was an unknown operation at that point.
**GREEN (Task 2):** 1622/1622 passed.

Gates, all at `90501d23a`:
- `yarn workspace @openvaa/supabase typecheck` (`cd supabase/functions && deno check .`, the pinned Deno 2.9.6): exit 0.
- `yarn assert:edge-function-env`: 0 violations.
- `yarn assert:comment-hygiene`: 0 violations.
- `yarn assert:project-scoped-queries`: 0 violations.

Acceptance greps:
- `grep -c "renderRequestOutcomeNotice" …/_shared/mailTemplates.ts` → 1.
- Locale keys inside `REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES`, counted with `awk '/^export const REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES/{f=1} f&&/^  }\);/{f=0} f' … | grep -cE "^\s+(da|en|et|fi|fr|lb|sv): "` → **7**.
- `grep -c "'notify'" …/contestant-admin/contract.ts` → 3.
- `grep -c "admin_request_notice_claim" …/contestant-admin/operations.ts` → 2.
- `operations.test.ts` has "counts a send that fails, logs it without an address, and still mails the others". In it, one of two sends throws and the answer is `{ mailed: 1, failed: 1 }`.
- `mailTemplates.test.ts` has the `<script>` escaping test ("inserts <script> and every other markup character as written in the text part and escaped in the html part") and the `$&` replacer test ("inserts a value holding $& or a placeholder literally, never as a replacement pattern"). Both pass.

**Targeted E2E.** The run started on a clean `git status --porcelain -- apps packages tests`, with no red window open. Command as run:
`flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up; bash tests/e2e-runs/209-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-04-admin-contestants --no-db-reset --no-watch --project admin-contestants'`
Result: **wrapper exit 0, non-void (no `VOID-host-suspend.txt`), HEAD `90501d23a`, 48 passed in 5.6 min.** 0 failed, 0 flaky, 0 skipped, 0 did not run. Restore ok.

| Project | 208.1-full | 209-04-admin-contestants | Delta |
|---|---|---|---|
| admin-contestants | 46 | 46 | 0 |
| data-setup-base + data-teardown-base (closure) | 2 | 2 | 0 |

The 46 `admin-contestants` titles are byte-identical to `208.1-full`'s (sorted file and title list compared with `diff`). No test was renamed. `admin-account-flows` is not in this project's closure, so the deferred `admin-account-flows.spec.ts:161` item was not exercised here and did not recur.

## Files Created/Modified

- `apps/supabase/supabase/functions/_shared/mailTemplates.ts`: the types `RequestOutcomeSentences`, `RequestOutcomeNotice` and `RequestOutcomeValues`, plus `REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES`, `renderRequestOutcomeNotice` and the private helpers `outcomeSentence` and `localizedName`. The module header now names the new notice.
- `apps/supabase/supabase/functions/_shared/mailTemplates.test.ts`: the `the request-outcome notice` block (completeness, its own subject, every outcome × locale, reasons, escaping, replacer, party-name fallback, order, unknown locale, app-name override).
- `apps/supabase/supabase/functions/contestant-admin/contract.ts`: `'notify'`, `NotifyRequest`, `ContestantNotifyResult` and the parser branch. The header sentence now reads "every operation carries `operation` and `project_id`, every operation but `notify` also `entity_type`".
- `apps/supabase/supabase/functions/contestant-admin/contract.test.ts`: the operations list (seven) and the `notify` parse block.
- `apps/supabase/supabase/functions/contestant-admin/operations.ts`: `admin_request_notice_claim` in `ContestantAdminRpc`, the dispatcher case, `notify`, `claimedContestants`, `outcomeNotice`, and the header (seven operations, the notice order, no name or reason in the log).
- `apps/supabase/supabase/functions/contestant-admin/operations.test.ts`: the `notify` block (17 cases: seven tests and ten malformed-claim cases).

## Decisions Made

See the frontmatter's `key-decisions`. Wording: en is authoritative. The fi and sv sentences of `REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES` are best drafts and **join Phase 206's native-review list**, as 208's address-change notice did. da, et, fr and lb are machine-quality, as those catalogues are for other keys.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] An existing contract test enumerates the operations**
- **Found during:** Task 2 RED
- **Issue:** the plan says every existing test stays unchanged, but `contract.test.ts` "names the six operations" pins the list exactly. Appending `'notify'` necessarily changes it.
- **Fix:** the test is now "names the seven operations", with `'notify'` appended. No other existing test changed: every existing refusal test, including the entity-type refusals of `list` and `account`, is unchanged and green.
- **Commit:** `417003015`

**2. [Rule 1 - Type tightening] `parent_name` members typed `unknown`**
- **Found during:** Task 2 GREEN
- **Issue:** the claim's `parent_name` reaches the renderer from untyped JSON. A `Record<string, string>` type would have needed a cast in `operations.ts`.
- **Fix:** `RequestOutcomeValues.parent_name` is `Readonly<Record<string, unknown>> | null`. `localizedName` already reads only non-blank string members, so the cast is gone. The change is in the Task 2 GREEN commit.
- **Commit:** `90501d23a`

**3. Verification command:** the plan's `npx deno check .` resolved a Deno binary that has no `node_modules` wiring (`Could not find a matching package for 'npm:nodemailer@10.6.1'`). That is an environment issue, not a code issue. The workspace script `yarn workspace @openvaa/supabase typecheck` runs the same `deno check .` with the pinned Deno and is green. Use it in later plans.

**Lint note (out of scope, not fixed):** `apps/supabase` has no `lint` script, so `yarn lint:check` does not lint the functions. A direct `eslint` run on `mailTemplates.ts` reports one pre-existing `func-style` error in `render` (line 455 at HEAD~4). The code this plan added is eslint-clean.

## Issues Encountered

None. Both RED runs failed as expected, and the targeted run was green on its first attempt.

## Known Stubs

None. `notify` has no caller yet: plan 07 adds `notifyOutcome` to the admin writer, and plans 09/10 call it from the form actions. This is the planned order, not a stub.

## Threat Flags

None. Every surface is in the plan's register:
- **T-209-20:** `index.ts` is unchanged, and the actor is `actorId`, pinned by `flowConformance.test.ts`'s `p_actor: actorId`.
- **T-209-21:** the escaping and replacer tests.
- **T-209-22:** the subject is `{appName}` only, asserted per locale.
- **T-209-23:** fixed log message, and the test asserts no address, name, reason or entity id appears in any log line.
- **T-209-24:** relies on plan 03's claim.
- **T-209-24a:** accepted, `failed` counted.

## TDD Gate Compliance

Task 1: RED `a7fe78aec` (`test(209-04)`) precedes GREEN `c6ebfa583` (`feat(209-04)`). Task 2: RED `417003015` precedes GREEN `90501d23a`. No refactor commits.

## Next Phase Readiness

- **Plan 03** must return exactly the claim shape `notify` checks. Every entry has string `entity_type` and `entity_id`, an array `recipients` whose `email` values are non-empty strings (placeholder addresses left out, not nulled) and whose `preferred_locale` is a string or null, and a **non-empty** `notices` array. Each notice is `kind` `parent` with `outcome` `linked|created|rejected|removed`, or `kind` `name` with `approved|rejected`, and has `requested` and `reason` as string or null and `parent_name` as object or null. Any other shape makes `notify` answer `{ error: 'internal' }` and send nothing, even though the claim has already marked the rows mailed. An entity with `recipients: []` is fine.
- **Plan 07:** `contestantAdminResult.schema.ts` (app-shared) still describes "the six answers" and needs a `notify` result schema (`{ mailed: int, failed: int }`). The wire body is `{ operation: 'notify', project_id, batch_id }`, with no `entity_type`. `#invokeContestantAdmin` must not require one.
- **Docs:** the header of `contestant-admin/index.ts` still says "the six operations". The plan pins `index.ts` unchanged (gate diff = 0), so the update is left for a plan that may touch it, or for the phase's ship review.
- **Phase 206 native review:** add the fi and sv sentences of `REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES`.

## Self-Check: PASSED

- All six modified files exist, as does `tests/e2e-runs/209-04-admin-contestants/results.json`.
- Commits `a7fe78aec`, `c6ebfa583`, `417003015` and `90501d23a` are in `git log`.
- No tracked file was deleted between `a7fe78aec~1` and `HEAD`.
