# Phase 267 plan check: ISSUES FOUND

**Phase:** 267 Per-Project Settings and Admin Contact (workstream multi-tenant)
**Plans checked:** 9
**Issues:** 1 blocker, 8 warnings

The evidence comes from reading the tree at `7f6089c70` and the two baseline runs' `results.json`. Two things were executed: `gsd-sdk query verify.plan-structure` on each plan, and a `tsc --strict` reproduction (in the scratchpad) of the settings type that plan 01 Task 2 writes. No stack, SQL, pgTAP, unit test or E2E run was made. Where a finding predicts a test outcome, it says what the prediction is based on.

## Blocker (must fix)

### 1. [task_completeness / scope] The `admin` member of `DynamicSettings` makes the frontend typecheck red in six test files outside plan 01 (267-01, Task 2; operator round P3)

Plan 01 adds `admin?: { email?: string; copyTo?: Array<string> }` to `DynamicSettings`. `AppSettings = StaticSettings & DynamicSettings` (`apps/frontend/src/lib/types/global.d.ts:60`), and `StaticSettings.admin` is `{ readonly email: string }`. A spread `{ ...staticSettings, ...dynamicSettings }` gives `admin` the type `{ email: string } | { email?: string; copyTo?: string[] }`, which cannot be assigned to `AppSettings` (TS2322, "Type 'string | undefined' is not assignable to type 'string'"). This was reproduced with `tsc --strict`.

Six frontend test files are typed that way. `svelte-check` checks them (`apps/frontend/tsconfig.json` includes `src`, and plan 01 itself relies on svelte-check checking `.test.ts` files):
- `apps/frontend/src/lib/routes/selectionOrder.test.ts:57`
- `apps/frontend/src/lib/routes/impliedParams.test.ts:45`
- `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/stepLoads.test.ts:999`
- `.../nominations/(edit)/details/afterSave.svelte.test.ts:61`
- `.../nominations/(edit)/details/page.svelte.test.ts:144`
- `.../nominations/(edit)/constituencies/page.svelte.test.ts:85`

Task 2's `yarn typecheck` (turbo, which includes the frontend's svelte-check) fails. The action then tells the executor to hand back, because the files are outside the plan. If the executor did not hand back, Task 3's `yarn workspace @openvaa/frontend typecheck` would still be red. As written, the plan stalls at Task 2.

Fix (recommended, no new files): make the resolved contact's address required, `admin?: { email: string; copyTo?: Array<string> }`. This matches the resolver: whenever plan 03 answers an object, `email` is set, and plan 08 sets `admin` only from a valid answer with a string `email`. With that type the spread compiles (also reproduced). Then:
- Plan 01 Task 3: the parity line becomes `expectTypeOf<NonNullable<StoredSettings['admin']>>().toEqualTypeOf<Partial<Omit<NonNullable<DynamicSettings['admin']>, 'copyTo'>>>()`. The interfaces block and must_haves truth 3 change to match.
- Operator round P3: the ★ text changes to `admin?: { email: string; copyTo?: Array<string> }`.
- Plan 08's interfaces block: the same change.

The other fix is to add the six files to plan 01's `files_modified` and Task 2 `<files>`, each with a typed cast. That costs six edits in files that Phase 265 and the rebase base also touch, so the type change is better.

Also add to Task 2's acceptance criteria: `yarn workspace @openvaa/frontend typecheck` is green at this task's commit. Today only Task 3 checks it.

## Warnings (should fix)

### W1. [CLAUDE.md E2E rule] Plan 04 skips the project that tests the function it re-issues (267-04, Task 2)

`candidate-mail` (3 tests) asserts that "the `account-access` recovery mail carries the project's app name and translation overrides" (the `tests/playwright.config.ts` comment at about line 718). Those values are read through `account_access_mail_settings`, which plan 04 re-issues. `invitation-contract` (16) drives the same function's sign-in mails, and the 266 precedent ran both. The ruling requires a run of every project whose tests drive a route or helper the change serves. Add `candidate-mail` (3) and `invitation-contract` (16) to the table, with pins taken from `266-full`.

### W2. [CLAUDE.md E2E rule] Plan 08 skips a project that drives the Feedback component (267-08, Task 2)

`contestant-journey.spec.ts:138,148` drives "Send feedback" in the Contestant App, and plan 08 changes `Feedback.svelte`. Add `contestant-journey` (3) to the table.

### W3. [verification soundness] A slow first settings read silently drops the first pageview (267-05 Task 3, 267-07 Task 1)

Research Pitfall 2 settles `voter-pageview-only` by awaiting the memo's first read. The plan adds `firstReadTimeoutMs: 2000`, and a first read slower than that answers `undefined`, which the relay drops (operator round A10). On this 4-CPU host, under three E2E workers, that turns into an intermittent red in a one-test project that reads the dev-server log, which is exactly what the cardinal rule forbids. Raise the first-read bound well above the relay's worst case (for example 10 s; the browser's batch does not wait on the relay's answer). Alternatively, state in A10 that a timed-out first read is treated like a failed one, and add a unit case at the bound. In either case, name the trade-off in operator round A10.

### W4. [privacy / consent] An opt-in survives revocation, so a re-granted admin is published again without consenting again (267-03, Task 2)

The resolver hides a revoked admin through the live-grant join (Pitfall 8), but the `admin_contact_opt_ins` row stays. If the same user is later given a `(project, admin)` grant on that project again, their address is published, and copied on contact mail, without a new opt-in. Pick one and state it in operator round A4 or A6:
- (a) Delete the opt-in when the last direct `(project, admin)` grant of that user on that project is deleted (an AFTER DELETE trigger on `public.grants`, or the same statement in `admin_revoke_grant`, which plan 03 forbids re-issuing; the trigger is cleaner), and pin it in `89` with a re-grant assertion.
- (b) Accept it explicitly as "consent persists across re-grant".

### W5. [fixture check soundness] Plan 09's "no fixture change" diff is not scoped to Phase 267 (267-09, Task 1)

`git diff --stat 976329ec6..HEAD -- tests/tests tests/playwright.config.ts packages/dev-seed/src/templates` covers every commit since the research. That includes wave-B siblings (265 and 268) merged into the same tip, which may legitimately change specs or fixtures. The check then fails on their work, or a reader takes their changes for 267's. Restrict the check to 267's commits, for example `git log --format=%H 976329ec6..HEAD --grep='(267-' | xargs -r git show --stat --format= -- tests/tests tests/playwright.config.ts packages/dev-seed/src/templates` is empty. Record the other phases' fixture changes and deltas separately in the summed-delta judgement.

### W6. [test count] The consent-free baseline count mixes two meanings (267-07 Task 2, 267-09 Task 2)

In `266-full-consent-free`, `analytics-consent-free` has 5 tests; 7 is the run's total with `data-setup-analytics-standalone` and its teardown. The execution constraints compare "the project's own test count", and the plan-07 table says 7. Write "7 in the run (5 in the project, plus setup and teardown)" in both places so the executor does not see a false delta.

### W7. [gate order] The new page loads run beside the admin layout's gate, not after it (267-06, Task 2)

SvelteKit runs a `+page.server.ts` load in parallel with its layouts' loads unless it awaits `parent()`. So for a GET from a signed-out or non-admin caller, `featureEnabled` makes a `project_features` call under that caller's session while the `(protected)` layout is turning them away. Nothing is disclosed (a refusal becomes `unknown`, and the load returns `{}`), but T-267-52's "the admin gate runs first" does not hold for the loads. Add `await parent()` as the first line of each new `load`, and a case asserting that no `project_features` call is made when the parent rejects. Alternatively, narrow T-267-52's wording to the actions.

### W8. [small correctness items] Three one-line gaps

- **267-08 Task 2, `getEmailUrl`.** The existing trim loop (`while (!mailto || mailto.length > 1900)`) never ends once `start` + `cc` + metadata alone exceed 1900 characters: the description is already empty, and trimming it again changes nothing. A long `cc` list makes that reachable. Add a termination guard (stop when the description is empty) and a unit case with a `cc` list long enough to need it. The truth "the `cc` is whole" stays.
- **267-05 or 267-08, `scripts/assert-project-scoped-queries.mjs:219`.** The docblock says `get_public_app_settings` "returns four stored settings values". After plan 04 it answers seven. Plan 08 already edits this docblock, so add that sentence to Task 1's action.
- **267-03 Task 2, the leak test.** `v_addr` is held in a temp table that the owner creates. `anon` and `authenticated` can read it only with a `GRANT SELECT` on that table (or with `__tcache__`, as the helpers use). Name the grant in the behaviour block, so a 42501 on the temp table is not mistaken for the assertion going red.

## Operator-round items that narrow a requirement's own words

These are not defects under this project's convention (plans are written at the ★). Each narrowing is stated explicitly, and plan 09 writes it into REQUIREMENTS.md and the SUMMARY:

- **Q1** narrows criterion 1 (the display name is stored, validated and answered to every mail function's read through `account_access_mail_settings`, but no mail carries it yet; the sender stays `SMTP_FROM`). It also narrows criterion 3 (the reply-to is answered as `adminContact` but not set on a message). Both are carried by EDGE-03 in Phase 270. Stated in operator round Q1, plan 04's objective and success criteria, and plan 09 Task 2.
- **Q5** narrows criterion 4's "test reading the anon-visible settings and responses" to pgTAP `89` (as `anon` and as an editor, with a planted resolver seen red) plus plan 08's data-provider unit test, with no E2E spec. Stated in Q5 and plan 09 Task 2.
- **Q2** makes an opted-in admin's address public by design (as `cc=` on `mailto:`). This is consistent with STATIC-01's "unless it is the published contact" only if being copied counts as being published. The operator round says so; the operator confirms it by leaving the ★.
- **CFG-02's fifth bullet** (`instance/` texts) is met by CONFIG-AUDIT § 4's finding that none remain. It appears only in the operator round's informational list. Plan 09's REQUIREMENTS.md entry for CFG-02 should cite it too (one clause).

## Checked and sound

- **Coverage.** CFG-02: plans 01 (keys), 04 (SQL answers, two-project test of bank-ID modes and overrides, docs), 05 (browser), 07 (relay, docs). CFG-03: plans 01 (parity test with two controls), 05 and 07 ("nothing stored = default" unit cases), 09 (full run, no fixture change). CFG-04: plans 01, 04, 05 and 07 (relay on/off with the body unread, removed-gate control, client errors). CFG-05: plans 01 (vocabulary, pattern-based keyword, so a new keyword needs no schema change), 02 (column outside the UPDATE grant, writer as `account.manage_projects`, reader as `project.read_structure`, default `{llm}`, audit, authority and default controls) and 06 (typed methods, server gate before `formData()`, removed-check control). STATIC-01: plans 03 (order, live grant, confirmed and non-placeholder addresses, leak test with planted resolver), 04 (`adminContact` for mail), 06 (opt-in method, no UI) and 08 (settings, `cc`). Every requirement id is in at least one plan's frontmatter, and every roadmap criterion (1, 1a, 1b, 2, 3, 4) reaches a task with a negative control.
- **Structure.** `verify.plan-structure` reports all nine valid, with no errors or warnings; task counts are 3, 2, 2, 2, 3, 2, 2, 2, 2. Every auto task has files, action, an `<automated>` verify, acceptance criteria and done. Plan 09's two tasks are orchestrator-owned `checkpoint:human-action`, `autonomous: false`, as in 266-07.
- **Dependencies and waves.** The graph is acyclic with no forward references: 01→02→03→04; 05 after 01 and 04; 06 after 01 to 03 (wave 5, one later than the minimum, which is harmless); 07 after 05; 08 after 03, 05 and 06; 09 after all. Same-wave plans share no file (05 and 06; 07 and 08), checked by comparing the `files_modified` lists. `supabaseDataProvider.ts` (05, then 08) and the scoped-query guard (06, then 08) are each edited in later waves only.
- **Phase 265 ownership.** No plan lists `hooks.server.ts`, `routes/+layout.server.ts`, `routes/+layout.ts`, `lib/api/dataProvider.ts`, `supabaseAdapter.ts`, `stamp.ts` or `lib/server/i18n/*`. `supabaseDataProvider.ts` is limited to named hunks (`storedPublicSettings`, the new method, the body of `_getAppSettings`), with acceptance criteria that the constructor and the project id are untouched. `projectAnalytics.ts` imports `dataProvider.ts` read-only, as `projectDefaultLocale.ts` does, never reads `PUBLIC_PROJECT_ID`, and keys every field by project from the start, with an interleave control.
- **Anchors and facts.** These were read in the tree: migrations end at `00031`; the next pgTAP numbers are 88 to 90; `private.deployment_settings` has a singleton row (seed and `109` insert it), so the default control is meaningful; `projects` has a table-level UPDATE revoke and a column grant of `(name, default_locale, open_for_voters)` (`303-column-grants.sql` 240 to 245); `record_project_audit` and its trigger `record_audit` are at `511` 60 to 102; only the second audit constraint needs the two actions, because the first admits any entity-less row; `account_access_mail_settings` is invoker, service role only, and `parseMailSettings` ignores unknown members; `identity_provider_entity_types` and `registration_mode_allowed_in` exist with the signatures plan 04 uses; `createAdminWriter`, `rpcRefusalOf` (with 23514 mapped to locales) and `setProjectStatus` exist where plan 06 says; the LLM spend happens only inside the two form actions (`/api/admin/jobs/start` writes a job record and calls no model); `07-rpc-security`'s anon and authenticated censuses are the lists plans 02 and 03 extend.
- **Targeted runs.** All 23 project names and title pins exist in `266-full` (or `266-full-consent-free`), and each count matches the project's count there, except the consent-free 5-or-7 wording in W6. The baseline is 1034 at `487fa2765`, which matches `266-full/head`.
- **Standing rules.** One migration (`00032`, provisional) is created in 02 and extended in 03 and 04, with the sha refreshed each time; the number is re-checked in 09. There is no new user-facing string (A11; the 404 is SvelteKit's own). The axe gate covers the two touched consumers (`contestant-a11y-scan`, `a11y-smoke`). Comment hygiene and the destructuring rule are in every plan's constraints. Docs are updated beside each surface. The v2.20 and v2.21 key check is in 01 Task 1. No file under `apps/supabase/supabase/functions/` changes.
- **Architectural tier.** Every capability sits in the tier the research map assigns: analytics enforcement in the relay, `llm` enforcement in the server actions, the address read only in `private.project_admin_contact`, and the feature-list authority in the database.
- **Not applicable here, by the workstream's convention:** no VALIDATION.md (the Validation Architecture is in the research), no CONTEXT.md, PATTERNS.md or UI-SPEC. The research's Open Questions carry no RESOLVED marker; the operator round answers each at the ★.

## Notes (no revision needed)

- **N1, plan sizes.** Plan 02 lists 14 files and plans 01, 03, 04 and 06 list 11 to 13. Most of them are the migration, manifest, generated types, pgTAP and docs files that recur in every SQL plan. As in 266's N5, have the executor write each red output and control into the SUMMARY as it is produced.
- **N2, two validators of the explicit contact.** The stored `admin.email` is checked by zod's address schema in the browser parse and by a regex in `private.project_admin_contact`. An address one accepts and the other refuses gives two answers. On an open project the resolver's answer is applied last (plan 08), so the visible result follows SQL. Name the rule in the resolver's header so the two can be compared.

## Coverage

| Requirement | Plans | Status |
|---|---|---|
| CFG-02 | 01, 04, 05, 07, 09 | covered at the ★ (Q1 narrowing named) |
| CFG-03 | 01, 05, 07, 08, 09 | covered once blocker 1 is fixed |
| CFG-04 | 01, 04, 05, 07, 09 | covered |
| CFG-05 | 01, 02, 06, 09 | covered |
| STATIC-01 | 01, 03, 04, 06, 08, 09 | covered at the ★ (Q1, Q2 and Q5 named) |

| Plan | Tasks | Files | Wave | Status |
|---|---|---|---|---|
| 01 | 3 | 13 | 1 | blocker 1 |
| 02 | 2 | 14 | 2 | valid |
| 03 | 2 | 12 | 3 | W4, W8 |
| 04 | 2 | 12 | 4 | W1 |
| 05 | 3 | 8 | 5 | W3 |
| 06 | 2 | 11 | 5 | W7 |
| 07 | 2 | 9 | 6 | W3, W6 |
| 08 | 2 | 10 | 6 | W2, W8 |
| 09 | 2 | 4 | 7 | W5, W6 |

## Structured issues

```yaml
issues:
  - plan: "267-01"
    dimension: task_completeness
    severity: blocker
    task: 2
    description: "DynamicSettings.admin?: { email?: string; copyTo? } makes { ...staticSettings, ...dynamicSettings } unassignable to AppSettings (TS2322, reproduced). Six svelte-checked test files outside the plan break (selectionOrder.test.ts:57, impliedParams.test.ts:45, stepLoads.test.ts:999, afterSave.svelte.test.ts:61, details/page.svelte.test.ts:144, constituencies/page.svelte.test.ts:85); Task 2 hands back on the red yarn typecheck."
    fix_hint: "Type it admin?: { email: string; copyTo?: Array<string> }; the parity line becomes Partial<Omit<NonNullable<DynamicSettings['admin']>, 'copyTo'>>; update operator round P3 and plan 08's interfaces; add the frontend typecheck to Task 2's acceptance criteria."
  - plan: "267-04"
    dimension: claude_md_compliance
    severity: warning
    task: 2
    description: "candidate-mail (which asserts the overrides read through account_access_mail_settings) and invitation-contract are not in the targeted runs, although the plan re-issues that function."
    fix_hint: "Add candidate-mail (3) and invitation-contract (16) with pins from 266-full."
  - plan: "267-08"
    dimension: claude_md_compliance
    severity: warning
    task: 2
    description: "contestant-journey drives the Contestant App's Feedback ('Send feedback'), which the plan changes, and is not run."
    fix_hint: "Add contestant-journey (3) to the targeted runs."
  - plan: "267-05"
    dimension: verification_derivation
    severity: warning
    task: 3
    description: "firstReadTimeoutMs 2000 plus A10 drops a pageview whenever the first settings read is slow: a possible intermittent red in voter-pageview-only on this host, contrary to research Pitfall 2."
    fix_hint: "Raise the first-read bound (for example 10 s) or name the trade-off in A10 with a unit case at the bound; the same in plan 07's relay notes."
  - plan: "267-03"
    dimension: context_compliance
    severity: warning
    task: 2
    description: "An opt-in row outlives revocation; a re-granted project admin is republished and copied without opting in again."
    fix_hint: "Delete the opt-in when the user's last direct (project, admin) grant on the project is deleted (trigger on public.grants) with an 89 re-grant assertion, or accept it explicitly in operator round A4 or A6."
  - plan: "267-09"
    dimension: verification_derivation
    severity: warning
    task: 1
    description: "The fixture-diff check covers every commit since 976329ec6, including wave-B siblings merged into the same tip."
    fix_hint: "Restrict it to commits whose subject carries (267-; record other phases' fixture changes and deltas separately."
  - plan: "267-07"
    dimension: verification_derivation
    severity: warning
    task: 2
    description: "analytics-consent-free has 5 tests in 266-full-consent-free; 7 is the run total with setup and teardown, while the constraints compare the project's own count."
    fix_hint: "Write '7 in the run (5 in the project)' in plans 07 and 09."
  - plan: "267-06"
    dimension: key_links_planned
    severity: warning
    task: 2
    description: "The new page loads run in parallel with the (protected) layout's admin gate, so a non-admin GET makes a project_features call; T-267-52's 'admin gate first' holds only for the actions."
    fix_hint: "await parent() first in each load and assert no project_features call when the parent rejects, or narrow T-267-52's wording."
  - plan: "267-08"
    dimension: task_completeness
    severity: warning
    task: 2
    description: "getEmailUrl's trim loop never ends once the start, the cc and the metadata exceed 1900 characters; the guard docblock still says get_public_app_settings returns four values; plan 03's leak test reads a temp table as anon without naming its grant."
    fix_hint: "Add a termination guard and a long-cc unit case; update scripts/assert-project-scoped-queries.mjs:219 in plan 08 Task 1; name GRANT SELECT on the temp table (or __tcache__) in plan 03 Task 2."
```

## Recommendation

One blocker requires revision. It is a type-shape edit in plan 01, in its interfaces block and parity line, in operator round P3 and in plan 08's interfaces block; no re-planning is needed. The warnings are text edits in plans 03 to 09.

## Round 2

**Result: VERIFICATION PASSED.** Plans checked: 9, at `408551914` (the revision; `git diff 42a1e7aef 408551914` over the phase directory). 0 blockers, 0 warnings, 3 notes that need no revision by the planner.

I read the revised plans and the tree. Three things were executed: `gsd-sdk query verify.plan-structure` on each plan (all 9 valid; task counts 3, 2, 2, 2, 3, 2, 2, 2, 2), the per-wave `files_modified` overlap check, and the title-pin check against `266-full`. No stack, SQL, pgTAP or unit test was run.

### The nine earlier issues

| Issue | Closed | What was checked |
|---|---|---|
| Blocker 1, `admin` type | yes | Every place states the type as `admin?: { email: string; copyTo?: Array<string> }`: plan 01's interfaces, truth 3 and Task 2 action, plan 08's interfaces and operator round P3. Round 1's `tsc --strict` reproduction showed this shape keeps `{ ...staticSettings, ...dynamicSettings }` assignable to `AppSettings`. The parity line is `Partial<Omit<NonNullable<DynamicSettings['admin']>, 'copyTo'>>`, which equals the stored `{ email?: string }`. Task 2's `<automated>` and acceptance criteria now include `yarn workspace @openvaa/frontend typecheck` and name the six test files, plus a grep for the exact type line. |
| W1, plan 04 runs | yes | `candidate-mail` (3) and `invitation-contract` (16) are in the table, the `<automated>` loop, the acceptance criteria ("six runs, counts 22, 17, 6, 47, 3, 16"), the verification list and the SUMMARY list. Both pins exist in `266-full`. |
| W2, plan 08 runs | yes | `contestant-journey` (3) is in the table, the loop and the criteria ("seven runs"); its pin exists in `266-full`. |
| W3, first-read bound | yes | The default is `firstReadTimeoutMs` 10 000 in plan 05's interfaces, with unit cases at 9 999 ms (answered) and 10 001 ms (`undefined`, the late value served next). The trade-off is in operator round A10 and the memo's TSDoc. Plan 07's relay-order constraint says the first batch is delayed, not dropped. |
| W4, consent after revocation | yes (closed with a trigger) | Operator round A13 (★: deleted with the grant; the other box is a located change). Plan 03 adds truth 7, the trigger interface, the re-grant and editor-grant assertions in `89`, a re-grant control (drop only the trigger) beside a revoke control that now drops both, an acceptance grep, T-267-27, and "four controls" in the verification and SUMMARY lists. |
| W5, fixture diff | yes | The check is restricted to commits whose subject carries `(267-`, in Task 1's action, `<automated>`, acceptance criteria, truth 2 and T-267-82. Sibling phases' fixture changes are attributed with their deltas for Task 2's summed-delta judgement. |
| W6, consent-free count | yes | "5 in the project, 7 in the run" in plan 07's table and criteria and in plan 09's judgement and criteria. |
| W7, load gate order | yes | `load({ fetch, locals, parent })` with `await parent();` first, a TSDoc on why, a case where a rejecting `parent()` leads to no `project_features` call, an acceptance criterion on the first statement, and T-267-52 reworded for actions and loads. |
| W8, three gaps | yes | Plan 08: a termination guard on the trim loop, with a unit case under a short `it` timeout and an interfaces note; the guard docblock's "four stored values" is corrected in Task 1 (the file is already plan 08's). Plan 03: the leak test's temp table is `__leak_addr` with `GRANT SELECT ... TO anon, authenticated` (or `__tcache__`), and a 42501 there is named as a set-up error. The CFG-02 `instance/` clause is in plan 09's REQUIREMENTS.md entry. |

### What the revision added, checked for new defects

- **The trigger on `public.grants` (plan 03), checked against file ownership.**
  - It is defined in `512-project-settings-rpcs.sql`, Phase 267's own new file, which is already in Task 2's `<files>` and in `files_modified`. The schema files sort `112` (the opt-in table) before `300` (`grants`) before `512`, so both objects exist when the trigger is created, as `record_audit` in `511` is created on a table from `100`.
  - `300-auth-tables.sql` and `cleanup_grants_on_delete` are declared not edited. `admin_revoke_grant` (Phase 266) is added to the not-re-issued list, so 266's objects stay untouched.
  - Today no trigger exists on `public.grants` (only the two policies and two indexes in `300`), so nothing competes on ordering.
  - No other wave-B phase owns `public.grants`: Phase 265 is request resolution, and Phase 268 is locales.
- **Checked against the authority maps.**
  - Grants are deleted by `admin_revoke_grant` (definer), by the service role directly (the policy `service_role_manage_grants`, used by E2E fixtures), and by cascades from `auth.users` and from `cleanup_grants_on_delete` on a project's deletion. The trigger is `SECURITY DEFINER` with `search_path = ''` and EXECUTE revoked from the API roles (the form of `record_project_audit`), so it can delete from the private table on every one of those paths. No API role gains a new path to `private.admin_contact_opt_ins`.
  - In a cascade, deleting an opt-in row that its own foreign key is already removing is harmless.
  - The `07` censuses exclude trigger functions, so no census edit is needed. `60-function-hardening` covers the `search_path`.
  - The "no other grant" branch can never be true for a second admin row: `grants_user_scope_target_role_key` is unique `NULLS NOT DISTINCT`, as the plan itself notes. Deleting an editor grant is the right pin for the role filter.
- **Same-wave overlap.** No plan's `files_modified` changed, and no file appears twice in one wave (05 with 06; 07 with 08).
- **New tasks.** None were added. The edits extend existing tasks, which keep their `read_first`, `<automated>` verify, acceptance criteria and done.

### Notes (no revision needed; each can go to the executor as one line)

- **N3, an opt-in ended by the trigger writes no `contact.opt_in` row.** Operator round A7 says the opt-in's changes are audited. The revocation that ends it is already recorded as `grant.revoke` by 266's writer when it goes through `admin_revoke_grant`, but a service-role or cascade delete leaves no row about the opt-in. If the operator wants every end of consent in the log, the trigger can call `private.audit_append(NULL, OLD.target_id, NULL, 'contact.opt_in', '{}', '{"opted_in": false}', OLD.user_id)`. Otherwise, say in the trigger's header that it is not audited.
- **N4, trigger naming.** The checklist names `set_updated_at`, `validate_{thing}` and `enforce_{constraint}`; `end_admin_contact_opt_in` is outside that list, as is the existing `record_audit`. Not worth a rename.
- **N5, a wording slip.** Plan 03 Task 2's action still says "List both in the Functions header" while three objects are added (the resolver, the trigger function, the reader). The executor should list all three.

```yaml
issues: []
```

## Round 3

**Result: ISSUES FOUND, 0 blockers and 2 warnings.** Both warnings are text or roadmap edits; neither stops execution. Plans checked: 9, at `5b16a7d3d` (the operator's Q2 answer; `git diff 784769656 5b16a7d3d` over the phase directory and ROADMAP.md).

Executed: `verify.plan-structure` on each plan (all 9 valid, task counts 3, 2, 2, 2, 3, 2, 2, 2, 2) and the per-wave `files_modified` overlap check (no file shared within a wave). Everything else was read from the plans and the tree: the committed 266 fixes `66e0e15c8` and `67509d58c`, and the in-progress, uncommitted edits to `511`, `86` and `00031` in the working tree. Nothing was run against a database.

### Q2's narrowing is explicit

- **The operator round.** Q2 marks the research's ★ box as replaced and ticks the operator's box. It quotes criterion 3's and STATIC-01's own words (step 2, and "copied to every project admin who has opted in") and says what holds instead: the public contact is the explicit `admin.email`, else the static one, and the opt-in only marks a recipient for support-ticket notifications.
- **Plan 01 Task 1** says the ticked non-★ box is the operator's answer, not a stop, so the executor does not hand back on it.
- **Plan 09 Task 2** writes the narrowing into STATIC-01's REQUIREMENTS.md entry, the SUMMARY and the STATE.md hand-over, naming `private.project_contact_recipients` as the support-ticket phase's recipient list.
- **The cascade.** A4, A5, A6, A13 and P3 are reworded to match. The ROADMAP plan lines for 03, 04 and 08 are updated.
- **Q1** is still consistent: the reply-to that Phase 270 sets is the public contact. Plan 04 tells Phase 270 that a null `adminContact` means the static `admin.email`.

### Plan 03: the recipients are unreachable by API roles

- `private.project_contact_recipients` is defined in `512`, which sorts after `301-auth-functions.sql:916`'s blanket `GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA private`, so that grant does not reach it. Its EXECUTE is also revoked by name from `PUBLIC, anon, authenticated, service_role`. `private` is not an exposed schema, so PostgREST cannot reach it either way.
- No function of the phase calls it. `public.project_admin_contact` reads `app_settings` only, and an acceptance grep checks that it names neither `project_contact_recipients` nor `auth.users`. The address gate places every `auth.users` read inside the recipients function. Neither `07` census lists it (the plan asserts this).
- The API roles hold USAGE on `private` (`301:50`), so the privilege control's `GRANT EXECUTE ... TO anon` does make the refused call succeed. The control is therefore a real negative control; the plan's "USAGE only if needed" hedge will not be needed.
- **Leak test.** It runs with two admins opted in, as `anon` and as `project_editor_a`, over the readable `app_settings` rows, `get_public_app_settings`, and `project_admin_contact` with and without an explicit contact. The recipients call and `admin_project_people` are refused. The temp table carries its own grant.
- **Controls.** The planted reader (a public contact that answers recipient 1) turns red both the "does not contain" assertions and the "still NULL with admins opted in" one. The privilege, revoke and re-grant controls each name the assertion they turn red. All five are listed in the verification section and the SUMMARY list.
- **Opt-out on revoke.** The A13 trigger is unchanged, and it is sound with the in-progress `admin_revoke_grant` edit. A self-revocation that raises OV106 rolls back the whole statement, so the trigger's delete of the opt-in rolls back with it.

### No leftover `copyTo` / `cc`

A grep of the nine plans and the operator round finds `copyTo` only where it is refused or absent:
- plan 01's schema case refusing `admin.copyTo` as an unknown key;
- acceptance greps that require 0 code hits in `dynamicSettings.type.ts`, `storedSettings.schema.ts` and `supabaseDataProvider.ts`;
- plan 01 Task 1's v2.20/v2.21 key check;
- plan 08's unit case asserting that an extra `copyTo` in an answer is not copied;
- the research references, which are explicitly overridden;
- the unticked ★ box of Q2.

No `cc` parameter, `getEmailUrl` change or component change remains. Plan 08 has an acceptance criterion that `email.ts`, `feedback/` and `contactSupport/` are untouched. The parity line is `Partial<NonNullable<DynamicSettings['admin']>>` against `admin?: { email: string }`, which keeps blocker 1's fix (a required `email`).

### Plan 08's dropped runs

`voter-journey-mobile` and `contestant-journey` were added in round 2 for the `Feedback.svelte` change, which this revision drops. The plan says so. What remains is the data-provider call that feeds every page and the two consumers of `admin.email`, which are unchanged. That is covered by `voter-journey`, `perm-show-feedback-survey` (the feedback form), `perm-closed-project` (the closed branch, and contact support on both logins) and the two axe projects. The justification holds under the ruling.

Task 2 is now docs only (`type="auto"`, no tdd). It keeps `read_first`, an `<automated>` verify, acceptance criteria and done. The targeted runs still follow Task 1's code commit.

### Waves and file ownership

- **Waves.** Unchanged: 1, 2, 3, 4, 5, 5, 6, 6, 7. No same-wave overlap. Plan 08 dropped five files and added none. Plan 07's `developers-guide/configuration/app-settings` and plan 08's `publishers-guide/app-settings` are different pages.
- **Phase 265's files** are still untouched.
- **Plan 04's `90`** inserts an opt-in row as the owner and asserts that `adminContact` stays null and the address is absent from the whole mail answer. Plan 03, which creates that table, precedes it.

### Phase 266 code fix: anchors in the 267 plans

No anchor goes stale in a way that misleads the executor. Every reference below is by function or constraint name, and the line ranges are still right today.

- **`110-admin-audit-log.sql`.** `domain.verify` and `domain.unverify` are inserted into the second constraint, between `domain.primary` and `domain.delete`. Plans 02 and 03 append after the last name and re-state the constraint by `DROP`/`ADD` in `00032`, so the executor must copy the full current list, including the two new names. Nothing in the plans names the list's length. Note N6 below.
- **`511-access-rpcs.sql`.** `record_project_audit` and its trigger, which plan 02 re-issues, are unchanged by both commits and by the in-progress edit; they are now at 63 to 101, inside plan 02's "lines 60 to 110". `admin_project_people` keeps its signature `(uuid, grant_scope_type, integer, integer)` and its `project.manage_editors` authority, so plan 03's refused-call assertions (anon has no EXECUTE; the editor gets 42501) still hold. The new `expired` member and the dropped entity-scope admin grants touch nothing 267 asserts. The in-progress `admin_revoke_grant` edit (P0002 to three arms) does not touch 267.
- **`506-invitation-rpcs.sql` 925 to 940** (plan 03's read-only pattern source) is unchanged at this point (`private.email_holds_grant_in_project`). If the in-progress `claim_invitations` fix moves it, the pattern is found by that function's name.
- **`supabaseAdminWriter.ts`.** `ADMIN_RPC_CODES` at 107 (`invalidLocales: '23514'` at 127), `setProjectStatus` at 1023, `listMyProjects` at 1035, `listProjectPeople` at 1051 and `rpcRefusalOf` at 1216 are all inside plan 06's ranges. The committed fix changed only TSDoc wording. If the in-progress error-mapping change moves `rpcRefusalOf` or changes what 23514 maps to, plan 06 Task 1 already maps 23514 and 22023 before it, and its rebase note covers a move to `utils/refusalCodes.ts`.
- **`83-audit-scope.test.sql`** grew by 127 lines. Plans 02 and 03 each add one assertion and keep `plan(n)` right, by reading the file as it is.
- **`00031`** was edited in place with its manifest sha refreshed. `00032` stays next, and plan 09 re-checks the number.

### Warnings

**W9. [requirement tracking] The narrowed half of STATIC-01 has no owner in the roadmap.** The operator round and plan 09 hand mail to opted-in admins to "the support-ticket phase … number to be set". No phase, requirement or STATE.md todo exists in `ROADMAP.md`, `REQUIREMENTS.md` or `STATE.md` (grep "support ticket": only the 267-03 plan line). Unlike Q1, whose carrier is EDGE-03 in Phase 270, Q2's carrier is untracked, so STATIC-01 would close Complete with its copy-to-opted-in-admins half owned by nothing. Before plan 09 runs, the orchestrator or the operator adds a requirement and a roadmap phase (or at least a STATE.md pending todo naming `private.project_contact_recipients` as its input). Plan 09 Task 2 should then cite that id instead of its fallback wording.

**W10. [verification wording] Plan 03 overstates the leak guarantee.** The `<done>` says "no opted-in admin's address reaches an anonymous or signed-in client", and the success criteria say "no project admin's address, opted in or not, reaches an anonymous or signed-in client". A signed-in project, account or global admin does read the project's admins' addresses through `admin_project_people` (ACC-02, Phase 266, by design), and the leak test covers `anon` and a project editor only. Reword both to "an anonymous client or a project editor, through any public answer" (truth 6 already says this), so the phase verifier does not measure 267 against a claim 266 contradicts.

### Notes (no revision needed)

- **N6, plan 02 Task 2 / plan 03 Task 1.** When re-stating `admin_audit_log_scope_action_check` in `00032`, copy the list from `schema/110` as it stands at execution, `domain.verify` and `domain.unverify` included. The schema-equivalence check would catch a dropped name, but only after a reset.
- **N7, plan 03.** "List them in the Functions header" now covers four objects: the writer, the recipients, the public reader and the trigger function.
- **N8, the support-ticket sender.** The recipients are callable only by definer code. If the later phase sends from an Edge Function as the service role, it needs a service-role definer wrapper there. That is that phase's design; it is recorded here so the A4 to A6 rules are not reopened.

```yaml
issues:
  - plan: "267-09"
    dimension: requirement_coverage
    severity: warning
    task: 2
    description: "Q2 narrows STATIC-01 (no publication or copying to opted-in admins) and hands it to a support-ticket phase that exists in no ROADMAP, REQUIREMENTS or STATE entry; STATIC-01 would close Complete with that half untracked."
    fix_hint: "Orchestrator or operator adds a requirement and a roadmap phase (or a STATE.md pending todo) for support-ticket notifications fed by private.project_contact_recipients; plan 09 cites its id."
  - plan: "267-03"
    dimension: verification_derivation
    severity: warning
    task: 2
    description: "<done> and success criteria claim no admin address reaches a signed-in client, but admin_project_people (266, ACC-02) shows admins' addresses to project, account and global admins; the leak test covers anon and a project editor only."
    fix_hint: "Reword to 'an anonymous client or a project editor, through any public answer', as truth 6 already does."
```
