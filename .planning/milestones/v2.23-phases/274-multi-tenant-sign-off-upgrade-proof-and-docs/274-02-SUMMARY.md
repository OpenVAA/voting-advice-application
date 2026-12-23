---
phase: 274-multi-tenant-sign-off-upgrade-proof-and-docs
plan: 02
subsystem: tests
tags: [e2e, opt-in, host-mode, downstream-fixture, canonical-move]
requires:
  - 274-01 (operator round answers applied at their ★)
provides:
  - four canonical opt-in projects: downstream-fixture, central-bank-id, central-recovery, two-project-isolation
  - three address prefixes in INVITATION_ADDRESS_PREFIXES
  - the tests README's Opt-in rows and host-mode run commands under the new names
affects:
  - 274-03 (fixture README, contract page and bank-authentication page run commands)
  - 274-06/274-07 (opt-in runs and plants use the new project names)
tech-stack:
  added: []
  patterns: [opt-in Playwright project behind an env guard, no key in E2E-EXPECTED.json]
key-files:
  created:
    - tests/tests/specs/admin/downstream-fixture.spec.ts (rename)
    - tests/tests/specs/host-mode/central-bank-id.spec.ts (rename)
    - tests/tests/specs/host-mode/central-recovery.spec.ts (rename)
    - tests/tests/specs/host-mode/two-project-isolation.spec.ts (rename)
  modified:
    - tests/playwright.config.ts
    - tests/tests/utils/invitationConstants.ts
    - tests/tests/utils/invitationConstants.test.ts
    - tests/tests/utils/e2eRunFrontendHostMode.test.ts
    - tests/README.md
    - tests/tests/specs/_scratch/README.md
    - tests/scripts/e2e-run.sh (line 28, comment only; line count 1864 unchanged)
    - tests/scripts/fixtures/support-throttle-clear.psql (line 11, comment only)
decisions:
  - "The three specs bind their imported prefix constant to the local name ADDRESS_PREFIX (import alias), so no body line changes"
  - "The three host-mode projects share one Opt-in row; downstream-fixture has its own"
  - "_scratch/README.md keeps a header-only table under 'None at present.'"
metrics:
  started: 2026-12-21T20:38Z
  completed: 2026-12-21T20:55Z
  duration: ~17 min
  tasks: 3
  files: 12
---

# Phase 274 Plan 02: The canonical move of the four scratch specs Summary

The milestone's four scratch specs are now canonical opt-in projects: `downstream-fixture` in `specs/admin/`, and `central-bank-id`, `central-recovery` and `two-project-isolation` in `specs/host-mode/`. They are the same tests: the four title lists are byte-equal before and after the move, and the default listing is byte-equal (1199 in 167 files). The three prefixes that invent addresses are members of the frozen list. Each project ran green once under its new name.

## Commits

| Task | Commit | Message |
|---|---|---|
| 1 | `0e756ce41` | test(274-02): address prefixes of the three opt-in specs join the frozen list |
| 1 | `68eb4e289` | test(274-02): the four scratch specs join the canonical suite as opt-in projects |
| 2 | `c647ed916` | docs(274-02): the four opt-in projects in the tests inventory and run commands |
| 3 | none | Every run was green, so no fix was needed |

## Task 1: the move, the config and the prefixes

- **Red first.** `invitationConstants.test.ts` gained `holds the prefixes of the opt-in downstream-fixture, central-recovery and two-project-isolation specs`. It was observed red with the three members missing (1 failed, 3 passed), then green (4 passed) after `DOWNSTREAM_FIXTURE_ADDRESS_PREFIX = 'downstream-fixture-'`, `CENTRAL_RECOVERY_ADDRESS_PREFIX = 'central-recovery-'` and `TWO_PROJECT_ISOLATION_ADDRESS_PREFIX = 'e2e-273-'` were appended. The existing pairwise check also passes with the three new members, so none is a prefix of another member.
- **Specs.** All four were moved with `git mv`. `git diff -M 0a33c32e9..HEAD` reports each as a rename: downstream 10 lines changed, bank-id 2, recovery 6, two-project 7. The only changes are header sentences and prefix lines:
  - Each header's "A throwaway, tightly scoped test …" sentence became one present-tense sentence. It names the opt-in project, its flag(s), and why no default run serves that posture.
  - The three specs that invent addresses import their constant as `ADDRESS_PREFIX`, in place of the local literal. The downstream value changed from `e2e-scratch-downstream-fixture-` to `downstream-fixture-`.
- **Config.** Project names no longer carry `scratch-`, and `grep -c "scratch-" tests/playwright.config.ts` = 0. Also changed:
  - `testDir`: `./tests/specs/admin` and `./tests/specs/host-mode`.
  - `testMatch`: `/<name>\.spec\.ts$/`.
  - The constants are renamed to `DOWNSTREAM_FIXTURE_PROJECTS` and `FRONTEND_HOST_MODE_PROJECTS`.
  - The three guard messages, the two comment blocks (now "canonical project … Opt-in table … no key in the expected-count file") and the header OPT-IN bullet use the new names.
- `e2eRunFrontendHostMode.test.ts:37` now passes `--project central-bank-id`.
- Gates passed: `yarn test:unit:tests invitationConstants e2eRunFrontendHostMode` (7 passed), `yarn typecheck:tests`, `yarn lint:check` and `yarn format:check`.

### Title pins (D-04)

These files are in `tmp/274-02-list/`, which is gitignored. Before and after are equal under `cmp`, with the `[project] › file:line:col ›` segment dropped and the lines sorted.

| Old project | New project | Listed (with deps) | Titles equal |
|---|---|---|---|
| `scratch-downstream-fixture` | `downstream-fixture` | 11 in 3 files | yes |
| `scratch-central-bank-id` | `central-bank-id` | 9 in 3 files | yes |
| `scratch-central-recovery` | `central-recovery` | 6 in 3 files | yes |
| `scratch-two-project-isolation` | `two-project-isolation` | 8 in 1 file | yes |
| default `--list --grep-invert @probe` | (same) | `Total: 1199 tests in 167 files` | `before-default.txt` and `after-default.txt` byte-equal; none of the four projects in it |

The eight titles of `two-project-isolation` are unchanged, so 274-07's plant verdicts still match them.

### Project test-count deltas against the last full run

- Canonical (default-run) projects: **0** across the board. `restack/E2E-EXPECTED.json` is unchanged (`git diff --quiet 0a33c32e9..HEAD`), with `total` 1199.
- The four opt-in projects are renamed with unchanged counts and no key: `downstream-fixture` 11, `central-bank-id` 9, `central-recovery` 6, `two-project-isolation` 8.

## Task 2: inventory rows, run commands, comments

- `tests/README.md` § The frontend in host mode calls the three host-mode projects opt-in projects, links `tests/tests/specs/host-mode/` and the Opt-in table, and its three run commands and the "config collects" bullet use the new names. The Opt-in table has two new rows:
  - `downstream-fixture`: `PLAYWRIGHT_DOWNSTREAM_FIXTURE=1`; `tests/specs/admin/downstream-fixture.spec.ts`; `data-setup-base`. Why opt-in: the overlay adds an Admin navigation entry, messages and a project selection that no other spec expects.
  - One shared row for `central-bank-id`, `central-recovery` and `two-project-isolation`:
    - Enable with: `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1`, plus `PLAYWRIGHT_EDGE_HOST_MODE=1` for the latter two.
    - Spec dir: `tests/specs/host-mode/`.
    - Depends on: `data-setup-base` for the first two, nothing for the third.
    - Why opt-in: the host-mode preflight requires a 404 on unmapped hosts, which every single-mode spec would fail. The row also says to run the throttle clear before `two-project-isolation`.
- README has no table listing the `specs/` directories, so there was no `host-mode/` entry to add.
- `_scratch/README.md`: the policy is kept in the present tense, and "Phase 274" became "at its milestone's close". The table now says "None at present." and keeps only its header. The run blocks use `<VARIABLE>` and `<project>` placeholders.
- Comment-only edits:
  - `e2e-run.sh:28` now says "the opt-in project `downstream-fixture`". It is a one-line edit, and the file still has 1864 lines.
  - `support-throttle-clear.psql:11` now says "The opt-in spec `two-project-isolation` … before each run of `two-project-isolation`".
  - `e2e-run.sh:32` and `:461` are left unchanged.
- `git grep` for the four old names and `.scratch.spec` under `tests/` finds nothing.
- All eight 273 patches (`P1`–`P5` and `W1`–`W3`) pass `git apply --check`. `yarn lint:check` and `yarn format:check` pass.

## Task 3: one green run per renamed project

Before the runs the stack was up, `yarn db:reset` was run at 20:45:55Z, and the support throttle was cleared before run 4 (`DELETE 0`). All runs were made one at a time on the tree at `406a0ef66` (the Task 2 commit before its amend, see Deviations).

| # | Run dir | Flags | `--project` | Load at start | Window (UTC) | Playwright ms | `wrapper-exit` | `exit` | preflight-failures | expected / unexpected / skipped | Posture | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `tests/e2e-runs/274-02-downstream-fixture` | `PLAYWRIGHT_DOWNSTREAM_FIXTURE=1` | `downstream-fixture` | 1.49 | 20:45:58–20:47:56 | 67095 | 0 | 0 | 0 | 11 / 0 / 0 | `instance=fixture`, `frontend_mode=single`, `edge_mode=single` | `VERDICT OK: 11 … passed 11` |
| 2 | `tests/e2e-runs/274-02-central-bank-id` | `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1` | `central-bank-id` | 3.96 (after a 12 s wait from 4.68) | 20:48:18–20:49:42 | 43985 | 0 | 0 | 0 | 9 / 0 / 0 | `frontend_mode=host`, `edge_mode=single` | `VERDICT OK: 9 … passed 9` |
| 3 | `tests/e2e-runs/274-02-central-recovery` | F + `PLAYWRIGHT_EDGE_HOST_MODE=1` | `central-recovery` | 3.17 | 20:49:51–20:51:07 | 39192 | 0 | 0 | 0 | 6 / 0 / 0 | `frontend_mode=host`, `edge_mode=host` | `VERDICT OK: 6 … passed 6` |
| 4 | `tests/e2e-runs/274-02-two-project-isolation` | F + `PLAYWRIGHT_EDGE_HOST_MODE=1` | `two-project-isolation` | 3.43 | 20:51:13–20:52:57 | 63505 | 0 | 0 | 0 | 8 / 0 / 0 | `frontend_mode=host`, `edge_mode=host` | `VERDICT OK: 8 … passed 8` |

- None of the runs is void: no `VOID-host-suspend.txt` in any of them.
- Each run's closing restore reported `restore: ok`.
- `node tests/scripts/e2e-spec-verdict.mjs <dir> --passed <new spec file>` returned 0 for each run.
- The plan's Task 3 automated verify printed `TASK3-VERIFY-OK`.

**The stack was clean after each host-mode run.** The same psql check gave the same result after runs 2, 3 and 4:
- `tenant_zone` = NULL, which equals each run's `tenant-zone-before.txt` (`NULL`).
- `project_domains` rows under `localhost`: 0.
- `test_project_subdomain_set` installed: 0.
- Project rows `…273a01`/`…273b01`: 0.
- Users matching `e2e-273-%`, `downstream-fixture-%` or `e2e-scratch-downstream-fixture-%`, or `central-recovery-%`: 0.

## Deviations from Plan

1. **[Rule 3 - Blocking] The commit split was repaired before anything else.** The staged `git mv` renames were swept into the first (prefix) commit. That commit then moved the spec files while the config still pointed at `_scratch/`, so it was not atomic. Both of my unpushed commits were undone with `git reset` (mixed, working tree kept) and re-made with the same messages. The prefix commit `0e756ce41` now holds only the two `invitationConstants` files, and the move commit `68eb4e289` holds the renames, the config and the test. No content changed.
2. **[Rule 1 - Bug] The `downstream-fixture` README row's spec cell was fixed.** It read `` `tests/specs/admin/` (`downstream-fixture.spec.ts`) ``, which fails the plan's Task 2 grep for `specs/admin/downstream-fixture.spec.ts`. It now reads `` `tests/specs/admin/downstream-fixture.spec.ts` ``. The fix was amended into the unpushed Task 2 commit: `406a0ef66` became `c647ed916`. It is a docs-only change made after the four runs, and the runs' tree differs from the tip only in that README cell.
3. **Header wording.** Each moved spec's header now says why no default run serves its posture. The plan asked for this (pitfall P14), and there is no history and no phase reference in the headers. The two config comment blocks and the docs say "canonical project", "opt-in", and "no key in the expected-count file".

There were no auth gates and no package installs.

## Known Stubs

None. `_scratch/README.md` has a header-only table by design (D-05).

## Handed back

**CLAUDE.md:52 (D-06).** The orchestrator applies this with the operator's consent. Verbatim:

> `PLAYWRIGHT_FRONTEND_HOST_MODE=1` (with `FRONTEND_PORT=5173` and a named `--project`) makes the wrapper serve the frontend in host mode on `*.localhost:5173` — the suite project on `e2e.localhost`, the central host `admin.localhost`, under a run-local `tenant_zone = 'localhost'` it restores — for the opt-in projects `central-bank-id`, `central-recovery` (the latter with `PLAYWRIGHT_EDGE_HOST_MODE=1` too) and `two-project-isolation` (both flags, its own two projects on `e2e-273-a.localhost` and `e2e-273-b.localhost`); `env-posture.txt` records `frontend_mode=`. See `tests/README.md` § The frontend in host mode.

**For 274-03.** These still carry the old wording, as planned:
- `tests/downstream-fixture/README.md:34`: "the fixture's own scratch project".
- The run command on the downstream-contract page.
- The run command on the bank-authentication page.

## Self-Check: PASSED

- The four renamed spec files exist under `specs/admin/` and `specs/host-mode/`, and `_scratch/` holds only `README.md`.
- The commits `0e756ce41`, `68eb4e289` and `c647ed916` are in `git log`.
- The four run directories exist with green verdicts.
- `CLAUDE.md` and `E2E-EXPECTED.json` are unchanged since `0a33c32e9`.
