---
phase: 254-milestone-code-debt
plan: 10
subsystem: frontend
tags: [contestant, task-state, context, svelte5, refactor]
requires:
  - phase: 254-09
    provides: the running E2E expectation (1034 tests, 139 projects, deltas 0)
provides:
  - "ContestantContext.taskStateWith(overrides): the prospective task state over the context's own input"
  - "TaskStateOverrides: the four input members a saving page's draft changes"
  - the profile and question pages pass only what their draft changes and infer no other input
affects: [254-13, v2.20 restack]
tech-stack:
  added: []
  patterns: [a private derived input shared by a reactive accessor and a method that overrides part of it]
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/contexts/contestant/contestantContext.svelte.ts
    - apps/frontend/src/lib/contexts/contestant/contestantContext.type.ts
    - apps/frontend/src/lib/contexts/contestant/contestantContext.svelte.test.ts
    - apps/frontend/src/lib/contexts/contestant/contestantContext.testUtils.svelte.ts
    - "apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/+page.svelte"
    - "apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/page.svelte.test.ts"
    - "apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/+page.svelte"
    - "apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/page.svelte.test.ts"
    - .planning/todos/pending/2026-12-14-prospective-task-state-built-twice.md
key-decisions:
  - "The context keeps the task state's input in one private derived, #taskStateInput; taskState is taskStateOf over it and taskStateWith(overrides) is taskStateOf over it with the overrides spread in"
  - "The question page reads the context's own requiredNameMissing instead of inferring it from the saved profile task: the profile is not edited on that page, so both give the saved value"
  - "The shared fakeContestantContext's taskStateWith throws; each page test supplies it in its members callback as taskStateOf({ ...inputOf(facts), ...overrides }), so taskStateWith({}) equals its taskState by construction"
  - "taskState.ts is unchanged (v2.20 changes it); the todo's optional-nominationsEditable loose end is left, since that type is in taskState.ts and has no such member at this checkout"
requirements-completed: [SC-3, SC-6]
metrics:
  started: 2026-12-15
  completed: 2026-12-15
---

# Phase 254 Plan 10: the prospective task state built once Summary

**The contestant context now assembles the task state's input in one place, `#taskStateInput`. `taskState` is `taskStateOf` over that input, and the new method `taskStateWith(overrides)` returns `taskStateOf` over the same input with the members a draft changes replaced. The profile page passes its shown required-info count and name flag. The question page passes the opinion count and first unanswered question without the question on the page. Neither page infers `entityKnown`, `questionsReady`, `hasNomination`, `nominationEntryOffered` or `requiredNameMissing`, and neither imports `taskStateOf`. The four context cases were red first. No test case of the two pages changed. `254-10-perm-closed-project-4` is 1034/1034 in 139 projects, with zero deltas and the same test identities as `253-final`.**

## Tasks

| Task | Name | Commits |
|------|------|---------|
| 1 | taskStateWith on the context, and the two pages use it | `034300def` (red), `832629660` (context), `f1e55291d` (pages and fakes), `8c2a299ff` (Prettier's wrap of the profile page's call) |
| 2 | targeted run and the todo | `35946b28e` (todo resolution); run `254-10-perm-closed-project-4` (no commit) |

## Red, then green

- `contestantContext.svelte.test.ts`, the new `contestantContext — taskStateWith` block has four cases:
  - With no overrides, the result equals `taskState`.
  - The questions task is done once no opinion question is unanswered.
  - The profile task is done once no required info is unanswered and no name is missing.
  - The state is not known while the entity is not known, whatever the overrides.
- All four were red at `034300def` (the method was missing) and are green from `832629660`.
- Frontend unit suite at `8c2a299ff`: 459 files passed and 1 skipped; 12255 tests passed and 33 skipped. That is 254-08's 12251 plus the four new cases.
- `yarn workspace @openvaa/frontend check` reports 0 errors and 0 warnings.
- `yarn lint:check` exits 0 with 17 warnings, equal to 254-09's baseline.
- `yarn format:check` is clean.
- The plan's members-only verify (both page tests compared with `4ee4f9106`, minus the `fakeContestantContext(...)` arguments, the `inputOf` lines and the imports) prints no change.

## Why the pages' new input equals the old

While `saved.known` is false, both pages still return the saved-state target, as before. Once it is known, `#taskStateInput` has `entityKnown` true and, where the entity has a nomination, `questionsReady` true. Those are the two constants the pages used to write. The context's `hasNomination`, `nominationEntryOffered` and opinion counts are the values the pages used to read from the same context.

The profile page overrides exactly the two members its draft changes. The question page overrides the two opinion members. The question page used to infer `requiredNameMissing` as "the saved profile task is incomplete and no required info question is unanswered". Since the profile is not edited on that page, that inference equals the context's own `#requiredNameMissing`, which the page now inherits.

## Lines touched in the pages (D-14: v2.20 changes both pages and `taskState.ts`)

Diff of `822cde6fc..8c2a299ff`, old lines to new lines:
- `profile/+page.svelte`:
  - Line 36: the `#lib/contestant/tasks/index.ts` import loses `hasNomination` and `taskStateOf`.
  - Lines 273 and 275-285 → 274-277: inside `prospectiveTarget`, the `unansweredOpinionQuestions` local and the `taskStateOf({...})` call become `contestantCtx.taskStateWith({ unansweredRequiredInfoCount: shownUnansweredRequiredInfoCount, requiredNameMissing })`.
- `questions/[questionId]/+page.svelte`:
  - Line 52: the import keeps only `questionContinueTarget`.
  - Lines 187-189 and 191-199 → 188: inside `prospectiveTarget`, the `unansweredRequiredInfoCount` and `profileIncomplete` locals and the `taskStateOf({...})` call become `contestantCtx.taskStateWith({ unansweredOpinionCount, firstUnansweredOpinionId })`.

`taskState.ts` and its tests are untouched. On the restack, redo these two `prospectiveTarget` blocks on v2.20's pages against v2.20's `TaskStateInput`, and extend `TaskStateOverrides` if v2.20 adds a member that a draft changes.

## E2E (D-15, D-16, D-16a)

**Mapping:** the two pages serve the profile save and the question pages' continue and return buttons. The specs that save a profile or walk the question pages are in these projects:
- `contestant-journey`
- `perm-candidate-editing` and `perm-organization-editing`
- `perm-contestant-nominations`
- `perm-unnominated-entities`, the entity without a nomination (the todo calls it `perm-no-nomination`, but no project has that name)
- the contestant entry projects
- the a11y scans of the contestant app

`perm-closed-project` pulls the whole chain of 139 projects, so one run covers them all.

| Run | Exit | Void | Total | Passed | Failed | Flaky | Skipped | Did not run | Duration | Head | Counted |
|-----|------|------|-------|--------|--------|-------|---------|-------------|----------|------|---------|
| `x-254-10-perm-closed-project` | killed | - | - | - | - | - | - | - | - | `f1e55291d` | no: a container restart killed it mid-run |
| `x-254-10-perm-closed-project-2-stopped-for-format` | 130 | no | - | - | - | - | - | - | about 10 min, stopped | `f1e55291d` | no: stopped by me (see Deviations) |
| `x-254-10-perm-closed-project-3-stale-raw-drop` | 1 | no | 1034 | 271 | 37 | 0 | 86 | 640 | 18.8 min | `8c2a299ff` | no: red, environmental (see below) |
| `254-10-perm-closed-project-4` | 0 | no | 1034 | 1034 | 0 | 0 | 0 | 0 | 51.6 min wall (2026-12-15T01:10:27Z to 02:02:38Z), restore ok | `8c2a299ff` | yes |

**Run 3: diagnosis of the red.** Every failure traced to one cause: mail was not handed over. For example, `the link request handed a mail over` received `not-sent`, and focus assertions failed on screens a mailed link leads to. The run's `idp-functions.log` holds 41 `ETIMEDOUT` lines from `account-access`, `contestant-admin` and `send-email`, and the stopped run 2 holds 22. The killed pre-restart run and `254-08` hold none.

From the edge runtime container, a TCP connection to `inbucket:1025` (172.18.0.7) hung, while `supabase_db` answered. `iptables -t raw -S PREROUTING` held a stale rule left over from the Docker bridge before the container restart: `-d 172.18.0.7/32 ! -i br-88474aea0f05 -j DROP`. That bridge no longer exists, so the rule dropped every packet to Mailpit's address, which the restarted stack had reused. This is the same failure phase 252 recorded after its restart.

`clean-raw.sh` deleted that one rule. Mailpit then answered `220 ... Mailpit ESMTP Service ready` from the edge container, and run 4 holds no `ETIMEDOUT` line. The tree was not at fault. Run 3 is kept under an `x-` name so the D-16a glob `254-10-*` counts only runs on the repaired host.

**D-16a check** (the plan's Task 2 verify loop): one counted directory, `wrapper-exit` 0, failed, flaky, skipped and did-not-run all 0. It prints OK, and the todo carries its resolution.

**Deltas against `253-final` plus the zero deltas of 254-01 to 254-09:**
- 139 projects in each run, and every project's total is equal: **delta 0**.
- Test identities (project, file, suite path, title) from `results.json`: 1034 in each run, every test with exactly one result, and the sorted lists are equal. **No title pins changed.**
- The running expectation stays at 1034 tests in 139 projects.

## Deviations from Plan

**1. [Rule 3 - Blocking] Prettier's wrap of the profile page's call (`8c2a299ff`)**
- **Found during:** resuming Task 1's checks
- **Issue:** `yarn format:check` flagged `profile/+page.svelte`. The one-line `taskStateWith({...})` call from `f1e55291d` was longer than the print width.
- **Fix:** `prettier --write` wrapped the call onto four lines; nothing else changed. Run 2 had started on `f1e55291d`. I stopped it with SIGINT; its wrapper restored the stack and exited 130. The run was then repeated on `8c2a299ff`, so the browser proof follows the last code commit (D-15).

**2. [Rule 3 - Blocking] Stale raw-table DROP rule after the container restart (host, no commit)**
- Run 3's red is described above. The rule was removed with `clean-raw.sh`, as the brief directed for this case, and the run was repeated as run 4.

**3. The todo's project name**
- The todo names `perm-no-nomination` as a covering project. No project has that name. The resolution note now names `perm-unnominated-entities`.

## Threat model

T-254-21 is mitigated as planned:
- one input is assembled in the context;
- the context cases were red first;
- no case of the two page tests changed (verified);
- the contestant projects are green.

T-254-22 is accepted: the same derived values reach the same pages. No new surface.

## Self-Check: PASSED

- Commits `034300def`, `832629660`, `f1e55291d`, `8c2a299ff` and `35946b28e` are on `feat/test-speed-and-debt`.
- `tests/e2e-runs/254-10-perm-closed-project-4/summary.json` exists with the counts above.
