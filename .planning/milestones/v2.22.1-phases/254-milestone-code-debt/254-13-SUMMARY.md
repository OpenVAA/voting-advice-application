---
phase: 254-milestone-code-debt
plan: 13
subsystem: planning records, E2E verification
tags: [full-run, todo-ledger, requirements-completed, d1-d2, ci-check]
requires:
  - phase: 254-12
    provides: the running E2E expectation (1034 tests, 139 projects, deltas 0 from plans 01-12)
provides:
  - "requirements-completed on the 20 SUMMARYs of phases 250, 251 and 253; 250-VERIFICATION.md consistent (gap closed by 71568d138, 6/6)"
  - "the D1/D2 deferred item with the operator's several-test-projects option, in the 250 deferred items and in a pending todo re-checked after the multi-tenant milestone"
  - "the CI check: 0 GitHub Actions runs for the branch on 2026-12-15; 251's CI-only proofs stay owed"
  - "tests/e2e-runs/254-final: 1034/1034 in 139 projects, identities equal to 253-final, 60.9 min of Playwright time"
  - "the phase's todo ledger: 11 todos moved to completed with resolves_phase: 254"
affects: [255]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/todos/pending/2026-12-14-parallel-perm-projects-d1-d2.md
    - .planning/todos/pending/2026-12-15-inlang-plugins-without-the-cdn.md
    - .planning/workstreams/test-speed-debt/phases/254-milestone-code-debt/254-13-SUMMARY.md
  modified:
    - .planning/milestones/v2.22-phases/250-test-speed-measure-then-cut/deferred-items.md
    - .planning/milestones/v2.22-phases/250-test-speed-measure-then-cut/250-VERIFICATION.md
    - .planning/milestones/v2.22-phases/25[013]-*/*-SUMMARY.md (20 files)
    - .planning/todos/completed/ (11 todos moved from pending/)
    - .planning/workstreams/test-speed-debt/phases/254-milestone-code-debt/254-VALIDATION.md
    - .planning/workstreams/test-speed-debt/ROADMAP.md
    - .planning/workstreams/test-speed-debt/STATE.md
key-decisions:
  - "251 SC-1 and SC-3 stay out of requirements-completed while their CI proofs are owed, so 251-07 (SC-3 only) carries an empty list"
  - "origin/akita-ship-wip moved from cf200e601 to 6896a4cbf by a push; that commit is this branch's own 254-01 commit and an ancestor of HEAD, so there is nothing to integrate"
  - "The comment-hygiene report's assert-clean is red, but every one of its rows has the same count at 01b252c07 and at HEAD: the residue predates the phase and is phase 255's sweep"
  - "Plan 05's recorded inlang-CDN option is filed as a pending todo with needs_decision: yes"
requirements-completed: [SC-1, SC-2, SC-3, SC-4, SC-5, SC-6]
metrics:
  duration: "about 75 min (of which the full run took 61.7 min)"
  completed: 2026-12-15
---

# Phase 254 Plan 13: records, the full run and the todo ledger Summary

**The phase ends green. Every repository gate passes at `885457405`. The one full run, `tests/e2e-runs/254-final`, is 1034/1034 in 139 projects: wrapper exit 0, not void, every test expected with exactly one result, and its test identities (project, file, describes, title) are equal to `253-final`'s, which matches the summed deltas of plans 01-12 (all 0). The v2.22 archive's records are fixed: `requirements-completed` on the 20 SUMMARYs of 250, 251 and 253, and 250-VERIFICATION.md agrees with itself. D1/D2 carry the operator's several-test-projects option in a pending todo. GitHub Actions has 0 runs for the branch, so 251's CI-only proofs stay owed. Eleven todos are closed with `resolves_phase: 254`.**

## Tasks

| # | Task | Commit | Evidence |
|---|------|--------|----------|
| 1 | records, D1/D2, CI check | `885457405` | plan verify printed VERIFY-OK; `gh api` 0 runs |
| 2 | gates and the full run | (no code change) | gate table below; `254-final` |
| 3 | ledger, todos, STATE, ROADMAP | `47b9cafdd` (todos), then the closing docs commit | the plan's 11-todo check (TODOS-OK) |

## Task 1: the records

- **D1/D2 (item 16).** `250 deferred-items.md` gains a bullet with both candidates, their measured windows and bounds from `250-MEASUREMENT.md` (D1: the perm window of 1317 s, at most about half off with two lanes; D2: the big four at 1023.3 s, at most about 682 s off at 3 slots), why each was deferred, and the operator's ruling of 2026-12-14. `.planning/todos/pending/2026-12-14-parallel-perm-projects-d1-d2.md` carries the same, plus the option to generate several test projects and run them in parallel, each with its own project id. Its `re_check_trigger` is the completion of the multi-tenant milestone (`feat/multi-tenant-foundations`, phases 260-267), whose tenancy model decides how a test project is created and isolated. The two files link to each other.
- **requirements-completed (item 17).** Each SUMMARY gets its plan's `requirements:` minus 251 SC-1 and SC-3, whose CI proofs are owed. The audit rates every remaining criterion satisfied. 251-07 claims SC-3 only, so its list is empty. 20 of 20 SUMMARYs carry the field.

  | Phase | Plans and lists |
  |---|---|
  | 250 | 01 [SC-1, SC-2], 02 [SC-1, SC-2], 03 [SC-2, SC-4], 04 [SC-2, SC-5], 05 [SC-2], 06 [SC-1, SC-2, SC-3, SC-5] |
  | 251 | 01 [SC-4, SC-5], 02 [SC-4], 03 [SC-6], 04 [SC-4, SC-6], 05 [SC-4], 06 [SC-2], 07 [], 08 [SC-2, SC-4, SC-5, SC-6] |
  | 253 | 01 [SC-1, SC-2], 02 [SC-1], 03 [SC-2], 04 [SC-2], 05 [SC-2], 06 [SC-1, SC-2, SC-3, SC-4] |

- **250-VERIFICATION.md (item 17).** The closed gap moves from `gaps:` to `gaps_closed:` with `status: closed`, `closed_by: 71568d138` and `closed: 2026-12-13`. `score` is now 6/6 and `status: passed` is kept. The body's status line reads `passed (gap closed by 71568d138)`. The body's history (truth 6's FAILED row, the gaps summary and the gap-closure section) is unchanged.
- **CI check (item 18).** `gh api "repos/OpenVAA/voting-advice-application/actions/runs?branch=feat/test-speed-and-debt&per_page=20"` on 2026-12-15T03:24Z returned `total_count` 0. **0 runs, so 251's four CI-only proofs stay owed.** They are the four items of `251-VERIFICATION.md` § Human Verification Required: Yarn cache hits across two consecutive runs, the first green consolidated `sql-lint` run, e2e-visual green within its 15-minute limit with the `--no-restore` live check, and the dedupe and links steps green on the first PR run.

## Task 2: the gates

`origin/akita-ship-wip` moved from `cf200e601` to `6896a4cbf`. The reflog records it as "update by push". `6896a4cbf` is this branch's own `docs(254-01)` commit and an ancestor of HEAD. There is nothing to integrate, so there is no rebase. The operator may want to check that the push to akita was intended.

All gates ran at `885457405` on a clean tree, one after another:

| Gate | Exit | Time |
|---|---|---|
| `yarn install --immutable` | 0 | 7 s |
| `yarn dedupe --check` | 0 | 1 s |
| `yarn build` | 0 | cached (14/14) |
| `yarn format:check` | 0 | 43 s |
| `yarn typecheck` | 0 | 3 s |
| `yarn lint:check` | 0 | 26 s |
| `yarn test:unit` | 0 | 204 s (frontend 12259 passed, 33 skipped) |
| `yarn workspace @openvaa/frontend check` | 0 | 29 s |
| `yarn workspace @openvaa/supabase typecheck` | 0 | 1 s |
| `yarn workspace @openvaa/supabase test:db` | 0 | 29 s |
| `yarn db:lint:sql` | 0 | 3 s |
| `yarn lint:workflows` | 0 | 2 s |
| `hygiene-grep-report.sh --assert-clean` | 1 | 1 s, pre-existing residue, see below |

**Comment hygiene.** `yarn assert:comment-hygiene` (part of `lint:check`) is green. The ship-review-stack report's `--assert-clean` fails 9 rows. Its 10 patterns were counted with `git grep -P` over `apps/ packages/ tests/ infra/` at `01b252c07` and at HEAD, and they are equal, row for row: phase-ref 51/51, spike-ref 27/27, D-NN 106/106, `§` 197/197, `.planning/` 20/20, plan-number 1/1, task-id 211/211, alpha decision 8/8, phase-plan-id 145/145, long decision 0/0. This phase added no planning reference. The residue is the chain-d-n1 sweep, which is phase 255 (D-05). All 181 comment lines that `git diff 01b252c07..HEAD -- apps packages tests infra` adds were read. None tells history or addresses a reviewer, and none cites planning.

## Task 2: the full run `254-final`

`tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/254-final --no-db-reset --no-watch --vite-debug`, 2026-12-15T03:31:04Z to 04:32:44Z. Before the run, `clean-raw.sh` found no stale raw DROP rule. Nothing in the working tree was touched while the run was going.

| Check | Result |
|---|---|
| `wrapper-exit` | 0 |
| `VOID-host-suspend.txt` | absent |
| `head` | `885457405` (the gate tip; later commits touch `.planning/` only) |
| `worktree-status.txt` | empty |
| restore | ok (db:stop 13 s, db:start 12 s, four functions answer 200) |
| `e2e-evidence.mjs` | total 1034, passed 1034, failed 0, flaky 0, skipped 0, didNotRun 0 |
| results.json | 1034 tests, each `expected` with exactly one result |
| projects | 139; every project's total equal to `253-final`'s `byProject` |
| identities | the sorted (project, file, describes, title) list equals `253-final`'s, so the symmetric difference is empty |
| `--list` cross-check | `npx playwright test -c tests/playwright.config.ts --list` at the tip: 1037, of which 3 are `_probes` (`@probe`, excluded from a run). The other 1034 are equal to `254-final`'s identities |
| plan verify (D-16a loop, 139 projects) | D16a-OK |

**Expectation.** 253-final is 1034 tests in 139 projects. Plans 01-12 recorded per-project and title deltas of 0 each, so the sum is 0. The expected total is 1034 with an empty identity difference, and that is what the run shows. **Green, and judged against 253-final with the summed deltas.**

**Timing (reported, not a criterion).**

| | 254-final | 253-final | 252-final-2 |
|---|---|---|---|
| Playwright | 60.9 min | 60.4 min | 49.0 min |
| wrapper wall | 61.7 min | 61.0 min | 49.6 min |
| summed test busy time | 7186 s | 7047 s | 5577 s |

The median per-project busy-time ratio is 1.018 against 253-final (53 projects over 5 s, range 0.88-1.27) and 1.268 against 252-final-2 (range 0.61-1.59). The six busiest projects are within 0.96-1.08 of 253-final. `e2e-timing.mjs` against 253-final: not void, deps changed 0, reloading 0, cold-reopen 0, 0-150 s median ratio 1.01, 3 slots, 66 % utilisation, and one forced re-optimisation line. This agrees with plan 01's verdict: the run is as slow as 253-final, and the 49 → 61 min step belongs to the host, not the tree. The phase's changes moved nothing measurable.

## Task 3: the ledger

### The brief's items (1-18)

| # | Item | Plan | Outcome | Commits / evidence |
|---|---|---|---|---|
| 1 | 253 review IN-01..IN-04 | 04 | fixed | `5269442df`, `dce28299a`, `d483da192`, `26dc49800`; `254-04-perm-closed-project` 1034/1034 |
| 2 | lint-schema `DATABASE_URL` default | 03 | fixed | `880f93857`, `748ea37fd`; databaseUrl unit red, then green |
| 3a | typecheck of data/matching `examples/` and `tools/` | 03 | fixed | `0381e5605` |
| 3b | CI prints the run's functions log on failure | 03 | fixed (static; its CI proof is the next failing CI run) | `263c6a13a`; `main-e2e-workflow.test.ts` |
| 4 | Turbo paraglide cache entry | 05 | fixed (cause reproduced; guard) | `ca5b2d1c3`, `7b90f6d24`, `8b9d06c5f`; offline build exits 1 |
| 5 | dev-seed dates from `SEED_REF_DATE` (D-01) | 06 | fixed | `19b737444`, `7d4f25b14` |
| 6 | `con_` namespace | 06 | fixed | `5ccac1937`, `2c64ca5c5` |
| 7 | `e2e/base` literal prefix | 07 | fixed (rows byte-identical) | `6e1bc7586`, `a89deccea` |
| 8 | `getLinkText` public suffix and IDN (D-07) | 08 | fixed | `19c66f457`, `2e3dca165`, `ceb691e25` |
| 9 | ICU `TYPE` enum | 08 | fixed | `a2ef4337f`, `b9db41a11` |
| 10 | `no-useless-assignment` disables (D-08) | 09 | fixed | `c8c2f2d5a`, `77d053e90` |
| 11 | prospective task state built once | 10 | fixed | `034300def`, `832629660`, `f1e55291d`, `8c2a299ff` |
| 12 | WR-02, the late session refresh (D-02) | 11 | fixed | `88af2768a`, `4cfccfb80`, `5a7c1d868`; cold-entry E2E red, then green |
| 13 | pre-commit ESLint (D-03) | 12 | fixed (re-measured: disagree on scope; hook follows the scopes) | `ad77bfa43`, `2be587102`, `bb7130970`, `f916291c7` |
| 14 | full-run slowdown 49 → 61 min | 01 | ruled: the host (A-B-A on one host) | `6896a4cbf`; `254-final` agrees (1.02 per-project median against 253-final) |
| 15 | voter-journey category-intro red | 02 | ruled: not reproducible under load (5/5 green, 0 socket losses); the operator questions split into a new todo | `edfbaf640` |
| 16 | D1/D2 | 13 | recorded (deferred with the operator's option) | `885457405`; pending todo |
| 17 | archive records | 13 | fixed | `885457405` |
| 18 | 251 CI-only proofs | 13 | recorded (0 runs; owed) | `gh api` 2026-12-15 |

Counts: **fixed 14** (1, 2, 3a, 3b, 4-13, 17; 3a and 3b count as one item each), **ruled 2** (14, 15), **recorded 2** (16, 18).

### Todos

| Todo | Plan | Outcome |
|---|---|---|
| 2026-12-14-253-review-info-items | 04 | closed, completed/, `resolves_phase: 254` |
| 2026-12-13-lint-schema-silent-database-url-default | 03 | closed |
| 2026-08-28-dev-seed-hardcoded-election-date-is-in-the-past | 06 | closed |
| 2026-08-24-external-id-namespace-collision-con-prefix | 06 | closed |
| 2026-11-28-getlinktext-public-suffix-and-idn | 08 | closed |
| 2026-11-29-icu-element-types-magic-numbers | 08 | closed |
| 2026-10-03-remove-bindable-no-useless-assignment-disables | 09 | closed |
| 2026-12-14-prospective-task-state-built-twice | 10 | closed |
| 2026-12-14-expired-session-refresh-lost-after-response | 11 | closed |
| 2026-08-29-153-pre-commit-eslint-red-on-mjs-and-apps-docs | 12 | closed |
| 2026-10-10-voter-journey-category-intro-red-under-load-on-a-cold-server | 02 | closed (ruled; its open questions moved to the todo below) |
| 2026-12-14-voter-journey-reload-operator-questions | 02 (filed) | left pending: `needs_decision: yes`, four operator questions |
| 2026-12-14-parallel-perm-projects-d1-d2 | 13 (filed) | left pending: re-checked after the multi-tenant milestone (D-04) |
| 2026-12-15-inlang-plugins-without-the-cdn | 13 (filed, from 05's recorded option) | left pending: `needs_decision: yes`, vendoring or devDependencies |
| 2026-11-28-voter-app-embeddable | — | left pending by ruling D-06, not touched |

Each closed todo has `resolves_phase: 254`, keeps its `triage:`, and ends with a line naming `254-final`. The two links between the voter-journey todos were rewritten for the move (`../completed/`, `../pending/`). Counts: **closed 11, left pending 4** (3 filed by this phase).

Recorded without a todo: the two lint-schema notes in `254-milestone-code-debt/deferred-items.md` (the unquoted `DB_URL` in `execSync`, and 21 pre-existing ESLint errors in a file no lint scope covers). Both stay there because v2.21 and multi-tenant change the same file. Also recorded without a todo: the Turbo entry (05), the `e2e/base` prefix (07, whose source todo was already in `completed/`), the slowdown (01) and this plan's records and CI check.

## Deviations from Plan

**1. [Rule 2 - Record] Filed the inlang-CDN todo.** Plan 05 recorded the option and called it "worth a todo for the next milestone", but filed none. Without one, the ledger would lose the item. It is filed as `2026-12-15-inlang-plugins-without-the-cdn.md`, planning only, after the green run.

**2. [Rule 1 - Record] Rewrote the voter-journey todos' relative links.** The move to `completed/` broke the `./` links between the source todo and its split.

**3. [Plan detail] The hygiene report's `--assert-clean` is red.** The plan names it as a gate. It fails on residue that predates the phase: every row's count is equal at `01b252c07` and HEAD. D-05 assigns that residue to phase 255, so no commit was made. `yarn assert:comment-hygiene` is green.

**4. [Plan detail] Akita moved, but only to a commit of this branch.** See Task 2. Nothing to integrate.

Others: none. The pre-commit hook is not installed in this checkout (husky was never prepared, as plan 12 found), and it was not installed here.

## Known Stubs

None.

## Self-Check: PASSED

- `254-final/` has `wrapper-exit` 0, `summary.json` with the counts above, and no void marker.
- Commit `885457405` is on `feat/test-speed-and-debt`.
- `.planning/todos/pending/2026-12-14-parallel-perm-projects-d1-d2.md` and `2026-12-15-inlang-plugins-without-the-cdn.md` exist. The 11 closed todos are in `completed/` with `resolves_phase: 254`, and the plan's Task 3 check passes.
