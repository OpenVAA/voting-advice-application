---
phase: 252-low-attention-bug-fixes
plan: 06
subsystem: phase close
tags: [gates, e2e, full-run, todos]
requires: [252-05]
provides:
  - "every repository gate green at tip bc8eb002a"
  - "one green full E2E run (tests/e2e-runs/252-final-2), judged against 251-final with the summed deltas"
  - "the phase's todo ledger"
affects: [.planning/todos]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/workstreams/test-speed-debt/phases/252-low-attention-bug-fixes/252-06-SUMMARY.md
    - .planning/todos/pending/2026-12-13-lint-schema-silent-database-url-default.md
    - .planning/todos/pending/2026-12-14-expired-session-refresh-lost-after-response.md
    - .planning/todos/pending/2026-12-14-voter-context-selectable-flags-stale-after-document-load.md
    - .planning/todos/pending/2026-12-14-account-access-eslint-errors-and-functions-lint-scope.md
  modified:
    - .planning/todos/completed/ (ten todos moved from pending)
    - .planning/todos/pending/ (four deferred todos with dated notes)
    - .planning/workstreams/test-speed-debt/phases/250-test-speed-measure-then-cut/deferred-items.md
decisions:
  - "The ledger was committed before the full run, so the run's tree was clean; the run's head 6b3445e76 differs from the gate tip bc8eb002a in planning files only"
  - "The first full run (252-final) is not judged: it was red because this executor wrote a scratch file into the Edge Functions tree during the run; the full run was repeated under 252-final-2"
metrics:
  duration: ~140 min (the two full runs took 23 and 50 min)
  completed: 2026-12-14
  tasks: 3
  commits: 1 + this SUMMARY
---

# Phase 252 Plan 06: Phase close Summary

All twelve gates are green at the tip `bc8eb002a` without a fix. The phase's full E2E run `tests/e2e-runs/252-final-2` is green: wrapper exit 0, not void, 1033/1033 expected, each with exactly one result. Its title multiset equals 251-final's plus exactly the four pinned titles, and only two projects have a count delta, cold-entry-dataroot +2 and invitation-landing +2. Ten todos are closed with `resolves_phase: 252`. Four are deferred with dated notes, one is split off, and three new ones are filed.

## Commits

- `6b3445e76`: docs(252-06): the phase's todo ledger
- this SUMMARY

## Task 1: gates at the tip `bc8eb002a`

The tree was clean (`git status --short -- ':!.planning'` empty) and the stack was up.

| Command | Exit | Duration |
| ------- | ---- | -------- |
| `yarn install --immutable` | 0 | 2 s |
| `yarn dedupe --check` | 0 | 1 s |
| `yarn build` | 0 | 15 s (Turbo cache) |
| `yarn format:check` | 0 | 44 s |
| `yarn typecheck` | 0 | 0 s (Turbo cache replay; `lint:check` and the frontend check below typecheck again) |
| `yarn lint:check` | 0 | 24 s |
| `yarn test:unit` | 0 | 166 s (frontend 12215 passed / 33 skipped, supabase 1806, dev-seed 1360, data 341, …) |
| `yarn workspace @openvaa/frontend check` | 0 | 27 s |
| `yarn workspace @openvaa/supabase typecheck` (deno check) | 0 | 1 s |
| `yarn workspace @openvaa/supabase test:db` | 0 | 25 s (87 files, 3934 tests) |
| `yarn db:lint:sql` | 0 | 3 s |
| `yarn lint:workflows` | 0 | 2 s |

**Comment hygiene.** `hygiene-grep-report.sh --assert-clean` exits 1 over the whole tree, but every row is identical at the phase base `bbf217057` (measured in a temporary detached worktree): for example phase-ref 51/27 bare, task-id 211 and phase-plan-id 145 at both. So the phase adds no planning reference, and the tree-wide residue predates it. `yarn assert:comment-hygiene`, part of `lint:check`, passes. I read every comment line added in `git diff bbf217057..HEAD -- apps packages tests infra`. None narrates history, cites planning material or addresses a reviewer.

## Task 2: the full run, judged against 251-final

| | 252-final-2 | 251-final |
|---|---|---|
| wrapper-exit / exit | 0 / 0 | 0 / 0 |
| VOID-host-suspend.txt | absent | absent |
| head | 6b3445e76 (gate tip + the planning-only ledger commit) | 9e6d4e383 |
| worktree-status.txt | empty | empty |
| tests: expected / unexpected / flaky / skipped / did not run | 1033 / 0 / 0 / 0 / 0 | 1029 / 0 / 0 / 0 / 0 |
| tests without exactly one result | 0 | 0 |
| title multiset (project › file › describes › title): only in this run | the 4 pinned titles below | — |
| only in 251-final | 0 | — |
| projects with a count delta (139 projects) | cold-entry-dataroot 3 → 5 (+2), invitation-landing 8 → 10 (+2) | — |
| Playwright duration | 49.0 min | 48.2 min |
| wrapper wall (`started` to `ended`) | 49.6 min | 48.8 min |
| identity provider prepare / restore; closing stack restore | ok / ok; ok (stop 13 s, start 11 s) | ok |

`e2e-evidence.mjs` exits 0. The summed deltas from the SUMMARYs are 252-04 +1 cold-entry-dataroot, 252-05 +1 cold-entry-dataroot and +2 invitation-landing, and 0 for every other project in 252-01..03. The observed deltas are exactly these. The four new titles are exactly the pinned ones:

- cold-entry-dataroot: `a data request carrying an expired session leaves the server answering` (252-04)
- cold-entry-dataroot: `the intro step list is shown once, with the same steps on a client-side entry as on a document load` (252-05)
- invitation-landing: `a mailed link on the confirm page › a press of Continue before the page has hydrated posts nothing, and a press once it has signs in` (252-05)
- invitation-landing: `a mailed link on the confirm page › in a browser without JavaScript › the page shows one Continue, and pressing it signs in` (252-05)

### The first full run, `252-final` (red, not judged, kept)

`252-final` (head `bc8eb002a`) exited 1. One test failed: admin-contestants `refusal: the contestant-admin function answers 401 without a token …` got 502 for 401 at 04:31:21.67. The run then stopped, leaving 527 tests not run. The cause was my own action, not the tree. At 04:31:13 I wrote a scratch copy of the base version of `functions/account-access/index.ts` into the functions tree as `zz-base-check.ts`, to lint it for the new todo below, and then deleted it. `idp-functions.log` shows the served runtime's file watcher picking up the change and restarting the Edge Functions runtime ("File change detected … zz-base-check.ts", "Serving functions on …" at 04:31:22). The request landed in that restart window. No code changed between the runs. The rerun `252-final-2` was made only after the working tree was untouched again, and that test is green in it. The directory is kept as evidence.

## Task 3: todo ledger

| Todo | Outcome | Plan | Proof or reason |
|---|---|---|---|
| 2026-08-28-dev-seed-whitespace-only-external-id-accepted | closed, `resolves_phase: 252` | 252-01 `fe07ed313` | 2 unit cases red, then green; flip test |
| 2026-08-24-emitter-multichoice-selection-constraints | closed | 252-01 `03ae30e93` | 16 unit cases red, then green; only `default`'s `seed_q_025` output changes |
| 2026-08-29-dev-seed-silent-supabase-url-defaults | closed (SUPABASE_URL part) | 252-01 `fe07ed313` | 5 unit cases red, then green; DATABASE_URL site split off |
| 2026-10-07-174-account-access-log-does-not-name-an-unset-variable | closed | 252-02 `ed55e7685` | 12 vitest cases red, then green; deno check 0 |
| 2026-11-28-constituency-selector-respect-sort-order | closed | 252-03 `a4fe1028f` | sorting + selector unit tests red, then green |
| 2026-11-28-drawer-open-on-mount-only-if-isopen | closed | 252-03 `eee6ec4ed` | 2 component cases red, then green |
| 2026-11-29-broken-translation-override-logged-at-debug | closed | 252-03 `eee6ec4ed` | 3 unit cases red, then green; ICU validation on save left as a note |
| 2026-08-24-cold-results-navigation-crashes-dev-server | closed (fixed) | 252-04 `1d252b210`, `6f3a77759` | E2E red (`252-04-red`), green (`252-04-cold-entry-dataroot`, `252-final-2`) |
| 2026-08-09-intro-step-list-renders-before-data-ready | closed | 252-05 `37d9873a0`, `0e389a69f` | E2E red (`252-05-intro-red`), green (`252-05-intro-green`, `252-final-2`) |
| 2026-12-11-210-confirm-page-press-before-hydration | closed | 252-05 `655787cd1`, `d70a3cec0` | E2E early-press case red, then green (`252-05-invitation-landing`, `252-final-2`) |
| 2026-08-28-dev-seed-hardcoded-election-date-is-in-the-past | deferred, dated note | — | v2.20 changes default.ts, e2e/base.ts, perm-question-video.ts; value decision open |
| 2026-08-24-external-id-namespace-collision-con-prefix | deferred | — | v2.20 changes default.ts |
| 2026-11-28-getlinktext-public-suffix-and-idn | deferred | — | needs a dependency choice and package.json/yarn.lock, which v2.20 changes |
| 2026-11-29-icu-element-types-magic-numbers | deferred | — | needs @formatjs/icu-messageformat-parser in apps/frontend/package.json, which v2.20 changes |
| 2026-12-13-lint-schema-silent-database-url-default | new, pending (split) | — | v2.21 changes lint-schema.mjs |
| 2026-12-14-expired-session-refresh-lost-after-response | new, pending, `needs_decision: yes` | 252-04 residue | await the session in supabaseHandle, or accept |
| 2026-12-14-voter-context-selectable-flags-stale-after-document-load | new, pending, bug | 252-05 deferred item | VoterNav reads the flags ungated; suspected dataRoot read-alias trap |
| 2026-12-14-account-access-eslint-errors-and-functions-lint-scope | new, pending, ci-tooling | — | 3 ESLint errors, identical at `bbf217057`; `lint:check` does not lint the functions tree |

Phase 250's `deferred-items.md` marks pgTAP test 79 as resolved by 252-02 (`8001257c1`).

## Deviations from Plan

**1. [Own error] The first full run was made red by my own action (not a void: no marker) and was repeated.** See above. `252-final` is not judged. The judged run is `252-final-2`, as the plan names for a rerun. Lesson: during a run that serves Edge Functions, write nothing into `apps/supabase/supabase/functions/`.

**2. The ledger commit precedes the judged run.** Staged ledger files would have made `worktree-status.txt` dirty, and the stash is forbidden. So the ledger was committed (`6b3445e76`, planning files only) before `252-final-2`. The run's head is that commit, which equals the gate tip `bc8eb002a` in every file outside `.planning/`. The gates were not rerun for it.

**3. Dates.** The ledger headings say `2026-12-14`, the day they were written, rather than the plan's `2026-12-13`. The split todo keeps the plan's file name `2026-12-13-…`.

**4. Three new todos** were filed at the orchestrator's request: the expired-session refresh, the stale voter-context flags and the account-access lint scope.

## Known Stubs

None.

## Self-Check: PASSED

The commit `6b3445e76` is in `git log`. `tests/e2e-runs/252-final-2/{wrapper-exit,results.json,summary.json}` exist, and `wrapper-exit` is 0. `grep -l 'resolves_phase: 252' .planning/todos/completed/*.md` gives 10. All four new pending todos exist.
