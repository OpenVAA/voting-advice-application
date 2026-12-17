---
phase: 253-tech-debt-test-hardening-and-close
plan: 06
subsystem: milestone close (base update, gates, full E2E run, todo ledger)
tags: [merge, akita, gates, e2e, full-run, todo-ledger]
requires: [253-05]
provides:
  - the branch holding origin/akita-ship-wip at cf200e601, by merge 19b74a062
  - every repository gate green at 19b74a062
  - a reference run (253-rebased-ref) and the milestone's full run (253-final), both 1034/1034
  - the v2.22 milestone todo ledger (phases 250-253)
affects: [tests/scripts/e2e-run.sh, yarn.lock, .planning/todos]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/todos/pending/2026-12-14-prospective-task-state-built-twice.md
  modified:
    - tests/scripts/e2e-run.sh (merge resolution)
    - tests/tests/utils/e2eRunRestore.test.ts (merge resolution, header comment)
    - yarn.lock (merge resolution)
    - .planning/todos/completed/ (eight todos moved from pending)
    - .planning/todos/pending/2026-10-03-remove-bindable-no-useless-assignment-disables.md
    - .planning/todos/pending/ (three needs_decision todos noted)
decisions:
  - "akita moved (12 commits, stack slots and the opt-in VoiceOver project); it was merged with --no-ff, never rebased"
  - "e2e-run.sh keeps both sides: akita's stack-slot ports and its 'checkout's stack' wording, this branch's --no-restore and restore_wanted; the two --no-restore lines take akita's wording too"
  - "yarn.lock: akita's taken, then yarn install and yarn dedupe (the dedupe gate needs it); three patch versions rise: graceful-fs 4.2.12, semver 7.8.6, undici 8.14.0"
  - "akita changed files under tests/, so 253-rebased-ref was made as the reference; its title multiset equals the default --list at the tip"
  - "The voter selectable-flags todo is closed as not reproducible on 253-05's measurement"
  - "STATE.md and ROADMAP.md were not updated (orchestrator instruction); the base and the run are recorded here"
metrics:
  started: 2026-12-14T12:55Z
  completed: 2026-12-14T15:25Z
  duration: ~150 min (of which the two full runs took 61 min each)
  tasks: 3
  commits: 2 + this SUMMARY
requirements-completed: [SC-1, SC-2, SC-3, SC-4]
---

# Phase 253 Plan 06: Milestone close Summary

The branch now holds the current `origin/akita-ship-wip` (`cf200e601`), merged in `19b74a062`. All twelve gates are green there. The reference run `253-rebased-ref` and the milestone's full run `253-final` are both green: wrapper exit 0, not void, and 1034/1034 tests expected, each with one result. `253-final`'s title multiset equals the reference's exactly, and it equals `252-final-2` plus exactly the one invitation-landing title from the 252 review fixes. Eight todos are closed with `resolves_phase: 253`. One is split off, one is deferred, and three `needs_decision` todos are noted as left pending.

## Commits

| Task | Commit | What |
|---|---|---|
| 1 | `19b74a062` | Merge `origin/akita-ship-wip` (`cf200e601`) into `feat/test-speed-and-debt` |
| 3 | `bf51269ff` | docs(253-06): the milestone's todo ledger (planning files only) |
| — | this SUMMARY | |

## Task 1: base update and gates

**The base.** `git fetch` showed that `origin/akita-ship-wip` had moved to `cf200e601`. `git merge-base --is-ancestor` was false, with 12 commits not in HEAD: `4c43b4865` (stack slots), `3db81339f` (skill freshness docs), and the VoiceOver merge `cf200e601` with its 9 commits. The pre-merge HEAD was `84a640fce`. `git merge --no-ff origin/akita-ship-wip` stopped on two conflicts:

- **`tests/scripts/e2e-run.sh`**, 3 hunks, every one a comment or the restore block. The resolution keeps both sides:
  - from akita, the stack-slot port sentence and the "checkout's stack" wording;
  - from this branch, the `--no-restore` clause in the header and in status 9's text, plus the `restore_wanted` function, which `cleanup` calls.
  
  Two more lines were brought into akita's wording: the `--no-restore` usage line and its teardown message, along with the header comment of `e2eRunRestore.test.ts`. `bash -n` is clean. Every other akita hunk in the file merged automatically, including the slot ports, `stack_slot_port` and the env export.
- **`yarn.lock`**: akita's version was taken, then `yarn install` ran. That also drops the `@vitest/browser*` entries this branch had already removed from `apps/frontend`. `yarn dedupe --check` then reported 18 dedupable packages, so `yarn dedupe` was run. Against the pre-merge lockfile, the only changes are the guidepup packages (VoiceOver) and three patch rises: graceful-fs 4.2.11 to 4.2.12, semver 7.8.5 to 7.8.6, and undici 8.13.1 to 8.14.0.

After resolving, the tests that pin the wrapper passed: `yarn test:unit:tests` 593/593 (`e2eRunPosture`, `e2eRunRestore` and the rest), and `npx vitest run scripts/tests` 368 passed, 1 skipped (including akita's `stackSlot.test.ts`).

**No new migrations.** `git diff --name-only 84a640fce 19b74a062 -- apps/supabase/supabase/migrations` is empty, so no `db:reset` was needed.

**Stack slots.** A checkout uses its own stack only when it has a gitignored `.stack-slot` file. This checkout has none, so the default project `openvaa-local` and the `config.toml` ports apply, and container names are unchanged (`supabase_edge_runtime_openvaa-local` and the rest). The stack was already up, and `openvaa-stack-up` needed no change. Both full runs' preflights and IdP preparation passed, and every project driving the four Edge Functions was green, so all four functions answered.

**Gates at `19b74a062`** (`git status --short -- ':!.planning'` empty, stack up):

| Command | Exit | Duration |
|---|---|---|
| `yarn install --immutable` | 0 | 2 s |
| `yarn dedupe --check` | 0 | 0 s |
| `yarn build` | 0 | 37 s |
| `yarn format:check` | 0 | 48 s |
| `yarn typecheck` | 0 | 48 s |
| `yarn lint:check` | 0 | 65 s (includes `@openvaa/supabase#lint` from 253-04) |
| `yarn test:unit` | 0 | 203 s (frontend 12235 passed / 33 skipped, supabase 1797, dev-seed 1365, repo-gates 368 / 1 skipped, tests 593, infra 1047, …) |
| `yarn workspace @openvaa/frontend check` | 0 | 33 s |
| `yarn workspace @openvaa/supabase typecheck` (deno check) | 0 | 1 s |
| `yarn workspace @openvaa/supabase test:db` | 0 | 31 s (87 files, 3934 tests) |
| `yarn db:lint:sql` | 0 | 4 s |
| `yarn lint:workflows` | 0 | 2 s |

**Comment hygiene.** `hygiene-grep-report.sh --assert-clean` exits 1 over the whole tree at the tip, at the phase base `e6d79ebb2` and at `origin/akita-ship-wip`, each measured in a temporary detached worktree. Every row at the tip equals one of the other two:
- section-anchor is 197/35 at the tip, against 193/33 at the base. Akita also has 197/35, so the +4 is akita's.
- phase-ref (51/31) and planning-path (20/14) equal the base. Akita has one fewer of each, so these rows come from this branch, and they are present at the base.

So phases 252-review and 253 add no planning reference. I read every comment line added in `git diff e6d79ebb2..84a640fce -- apps packages tests infra` (152 lines: 253-01..04 and the 252 review fixes). None narrates history, cites planning material or addresses a reviewer. `yarn assert:comment-hygiene` is part of `lint:check` and passes.

**Akita's test changes, by `--list`.** `npx playwright test -c tests/playwright.config.ts --list` before the merge (`84a640fce`) and after it (`19b74a062`): 1037 tests in 159 files in both, and identical after the line:column numbers are normalised. The VoiceOver project is opt-in and not listed. Akita's edits to `a11y-smoke.spec.ts`, `mailedLink.ts`, `playwright.config.ts` and `global-setup.ts` change no title. **Akita's delta: 0.**

**Cross-check against 252-final-2.** The default list without `@probe` (1034), compared with 252-final-2's results.json titles (1033) by project and title chain, differs only by `invitation-landing › a mailed link on the confirm page › when the page scripts fail to load, Continue posts the form itself and signs in`. That is WR-01's case (`f4c544358`, 252-REVIEW Fixes). IN-03 (`6009b7d66`) kept its title.

**Summed deltas against 252-final-2:**
- 252 review fixes: +1 (invitation-landing)
- akita: 0
- 253-01..05: 0 each, as each SUMMARY records

Total: **+1 → 1034**.

**The reference run `tests/e2e-runs/253-rebased-ref`** (head `bf51269ff`, which differs from the merge `19b74a062` in `.planning/` only, 13:14:35-14:15:55Z): wrapper-exit 0, no `VOID-host-suspend.txt`, worktree-status empty, restore ok. `e2e-evidence.mjs`: total 1034, passed 1034, failed 0, flaky 0, skipped 0, didNotRun 0, each test with one result. Against 252-final-2: 139 projects in both. The symmetric difference of the (project, file, describes, title) multiset is exactly the one invitation-landing title (10 to 11). That matches the summed delta.

## Task 2: the full run `tests/e2e-runs/253-final`

| | 253-final | 253-rebased-ref | 252-final-2 |
|---|---|---|---|
| head | `bf51269ff` | `bf51269ff` | `6b3445e76` |
| wrapper-exit | 0 | 0 | 0 |
| void marker | none | none | none |
| worktree-status | empty | empty | empty |
| total / expected | 1034 / 1034 | 1034 / 1034 | 1033 / 1033 |
| unexpected, flaky, skipped, did-not-run | 0, 0, 0, 0 | 0, 0, 0, 0 | 0, 0, 0, 0 |
| projects | 139 | 139 | 139 |
| Playwright | 60.4 min | 60.7 min | 49.0 min |
| wrapper wall | 61.0 min (14:16:01-15:17:01Z) | 61.3 min | 49.6 min |

The head equals the gate tip `19b74a062` in every file outside `.planning/`.

**Verdict.** Against `253-rebased-ref`, which already holds every delta: the title multiset's symmetric difference is empty, and every per-project count is equal. Against `252-final-2`, with the summed deltas applied: 1034 = 1033 + 1, and the only difference is the invitation-landing title (10 to 11). **Green, and judged against the reference with the summed deltas.**

**Timing (reported, not a criterion).** Both runs of this plan are about 11 min slower than 252-final-2, with `env-posture.txt` equal apart from host times (same worker posture). The slowdown predates the merge. Phase 253's pre-merge full-chain runs took 58.4 min (`253-01-perm-closed-project-2`) and 59.0 min (`253-04-perm-closed-project`), and that chain is all 139 projects, the same as a full run. Akita did not cause it. It appeared on this host from the morning's container restart onward (253-01 recorded the restart at 08:24Z), and no phase-253 change sits on a timed path. `e2e-timing.mjs` against the reference: not void, deps changed 0, reloading 0, cold-reopen 0, 0-150 s median ratio 0.98, 3 slots, 65 % utilisation.

## Task 3: the milestone ledger (phases 250-253)

**Phase 253.** Each closed todo was moved with `git mv`, given `resolves_phase: 253`, kept its `triage:` block and gained `## Resolution (phase 253, 2026-12-14)`.

| Todo | Phase | Outcome | Plan | Proof or reason |
|---|---|---|---|---|
| 2026-08-27-147-reach-proof-login-url-matched-against-full-url | 253 | closed | 01 `a77c9cabc`, `75dcea5f9` | 8 unit cases, 3 red then green; a11y counts equal |
| 2026-08-27-147-soft-required-badge-assertion-left-in-place | 253 | closed | 01 `931cccaee` | negative control: new red, old green on `Not required` |
| 2026-08-26-146-e2e-base-empty-external-id-prefix | 253 | closed (hazard closed in the writer; prefix stays `''`, D-05) | 02 `dcdd00ad6`, `7a4242ffc` | 3 writer cases red, then 37/37 |
| 2026-08-24-harden-anon-rls-guard-scope-and-error-handling | 253 | closed | 02 `58060daa6` | two negative controls, old green / new red |
| 2026-09-03-datawriter-row-erasure-absorbs-rpc-nullability | 253 | closed | 03 `deda41596`, `fe6dbe3f7` | organization-row case red, then 345/345 |
| 2026-10-09-176-rules-and-helpers-written-twice | 253 | closed (items 1, 3-9); item 2 split | 01 `773219904`; 03 `24e222425`, `d197070ef`, `07a74ae09`, `8f8627c6d`, `e3d22eae3` | items 3, 4, 6, 9 done at HEAD by grep; 1, 5, 7, 8 fixed red-first |
| 2026-12-14-account-access-eslint-errors-and-functions-lint-scope | 253 | closed | 04 `0de41f77a` | `lint` red with 33 errors, then 0; negative control |
| 2026-12-14-voter-context-selectable-flags-stale-after-document-load | 253 | closed, not reproducible | 05 (measurement) | menu case green at HEAD; the diag runs show the flags update after hydration |
| 2026-12-14-prospective-task-state-built-twice | 253 | new, pending (split, item 2) | — | v2.20 changes the question page and `taskState.ts`; take it after the v2.20 restack |
| 2026-10-03-remove-bindable-no-useless-assignment-disables | 253 | deferred, `## Deferred by phase 253 (2026-12-14)` | — | fix in svelte-eslint-parser 1.10.1 (#986), installed 1.8.1; four disables; bump `yarn.lock` after the v2.20 restack; `files:` and `re_check_trigger` updated |
| 2026-12-14-expired-session-refresh-lost-after-response | 252 (review WR-02) | pending, `needs_decision: yes`, note added | — | WR-02 note (`6d167643a`) plus `## Left pending by phase 253` |
| 2026-08-29-153-pre-commit-eslint-red-on-mjs-and-apps-docs | 251 | pending, `needs_decision: yes`, note added | — | 251 note plus `## Left pending by phase 253`; phase 253 touched no `.mjs` |
| 2026-11-28-voter-app-embeddable | 252 (review, `24030c6b2`) | pending, `needs_decision: yes`, note added | — | the confirm page's inline guard note plus `## Left pending by phase 253` |

**Phases 250-252, checked against the files.** Every todo the 250-06, 251-08 and 252-06 ledgers list as closed is in `completed/` with the `resolves_phase` of its phase. Every todo they list as kept or deferred is in `pending/` with its dated note:

| Phase | Closed (in completed/, resolves_phase) | Left pending, dated note |
|---|---|---|
| 250 | 4: env-posture-expected-workers, select-election-walk-path, 175-e2e-steps-missing-shared-step, 175-local-storage-volume (measured) | 1: voter-journey-category-intro-red-under-load (`Checked in phase 250 (2026-12-13)`) |
| 251 | 17 (as 251-08's table) | 3: 153-pre-commit-eslint (`Re-measured (phase 251, 2026-12-13)`), chain-d-n1-planning-reference-scan (same), e2e-visual-timeout-line (`Note (phase 251, 2026-12-13)`) |
| 252 | 10 (as 252-06's table) | 4 deferred (`Deferred by phase 252 (2026-12-14)`): election-date, con-prefix, getlinktext, icu-magic-numbers; 4 filed: lint-schema-database-url (split note), expired-session (WR-02 note), voter flags (closed here), functions lint scope (closed here) |

The todos the 252 review touched: WR-02's note is on expired-session, which stays pending. WR-05's note is on voter-flags, now closed in phase 253. `24030c6b2` added a note to voter-app-embeddable, which stays pending. `git log e6d79ebb2..HEAD -- .planning/todos` lists only `6d167643a`, `24030c6b2`, `84a640fce` (253-05's measurement) and this plan's ledger. No gap was found.

**Counts per outcome, milestone v2.22:**
- closed: 39 (250: 4, 251: 17, 252: 10, 253: 8)
- left pending with a dated note: 13
  - 250: 1
  - 251: 3, one of them also noted by 253
  - 252: 4 deferred, plus lint-schema and expired-session
  - 253: 1 deferred
  - noted by 253: voter-app-embeddable, plus expired-session and 153-pre-commit, which are counted above
- split off: 2 (252: lint-schema; 253: prospective task state)

`grep -l 'resolves_phase: 253' .planning/todos/completed/*.md | wc -l` = 8.

## Deviations from Plan

1. **STATE.md and ROADMAP.md were not updated.** The orchestrator's instruction overrides the plan's Task 1 step 1 and Task 3 step 6. The base (`cf200e601`, merge `19b74a062`), the gate tip, the runs and "phase 253 complete" are recorded here for the orchestrator to carry.
2. **[Rule 3] Merge-resolution edits beyond the conflict hunks.** Two `--no-restore` lines in `e2e-run.sh` and the header comment of `e2eRunRestore.test.ts` were moved to akita's "checkout's stack" wording, so the file uses one term. No behaviour changed, and the pinning tests are green.
3. **[Rule 3] `yarn dedupe` after the lockfile merge.** The CI dedupe gate requires it. Three patch versions rose (listed above).
4. **The reference and final runs share a head.** The ledger commit (`bf51269ff`, planning only) came before both runs, so the tree was clean for each. `253-rebased-ref` therefore ran at `bf51269ff`, not at the merge commit itself; the two differ in `.planning/` only.
5. **Three `needs_decision` todos got a short "left pending by phase 253" note** at the orchestrator's request. No decision was made.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND commits `19b74a062` and `bf51269ff`, both on `origin/feat/test-speed-and-debt`.
- FOUND `tests/e2e-runs/253-rebased-ref` and `tests/e2e-runs/253-final`: wrapper-exit 0, no void marker, restore ok, 1034/1034.
- FOUND 8 files with `resolves_phase: 253` in `.planning/todos/completed/`, `Deferred by phase 253` in the no-useless-assignment todo, and the new prospective-task-state todo in `pending/`.
- `git merge-base --is-ancestor origin/akita-ship-wip HEAD` is true.
