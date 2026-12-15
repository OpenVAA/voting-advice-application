---
phase: 255-planning-reference-sweep
plan: 02
subsystem: planning tools (the rewrite ledger)
tags: [ledger, replay, restack, merge, tooling, self-test]
requires:
  - phase: 255
    plan: 01
    provides: "tools/comments-only.mjs (--pair, git mode)"
provides:
  - "tools/ledger.mjs: extract, replay, resolve, simulate, verify, --self-test [--only <groups>]"
  - "tools/fixtures/ledger/: the self-test's base, sweep and branch trees"
  - "ledger/.gitkeep: the directory the sweep plans write ledger/255-NN.json into"
affects: [255-03, 255-04, 255-05, 255-06, 255-07, 255-08, 255-10]
tech-stack:
  added: []
  patterns:
    - "ledger entries are read from the base and head blobs at the -U0 hunk headers' line numbers, never from diff bodies, so CRLF and missing final newlines need no diff-marker parsing"
    - "the merge base is normalised only with the entries that applied on the branch side, so a swept block the branch edited still conflicts"
key-files:
  created:
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/tools/ledger.mjs
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/tools/fixtures/ledger/ (base/, sweep/, branch-next/, branch-same/, branch-none/, code-change/, migration/)
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/ledger/.gitkeep
  modified:
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/255-VALIDATION.md
    - .planning/workstreams/test-speed-debt/ROADMAP.md
    - .planning/workstreams/test-speed-debt/STATE.md
key-decisions:
  - "resolve and simulate apply the ledger to the merge base only for the entries that applied (or were already in place) on the branch side; applying it to the base unconditionally, as the plan's research note reads, makes a branch edit of a swept comment merge silently over the sweep"
  - "replay applies plan by plan in plan order and, within a plan, locates every match on the plan's input before writing bottom-up, so one entry never shifts or masks another and a later plan's entries see the earlier plan's output"
  - "already wins over applied only with strictly more agreeing context lines, which keeps a widened insertion (old = its preceding line) idempotent"
  - "replay exits 1 when any entry is drifted, ambiguous or missing-file or a file was restored; verify exits 1 on an empty ledger set"
requirements-completed: [SC-2]
metrics:
  duration: "about 15 min"
  completed: 2026-12-15
---

# Phase 255 Plan 02: the rewrite ledger Summary

**`tools/ledger.mjs` turns a sweep plan's commits into content-addressed entries and replays, resolves, measures and verifies them. The self-test builds a throwaway repository in the OS temp directory and passes 50 checks over all five modes. Both tasks were red first with exit status exactly 1 (21 and 11 assertion failures, no crash). `simulate` runs against the three origin refs with an empty ledger and gives zero rows.**

## Tasks

| # | Task | Commit | Evidence |
|---|------|--------|----------|
| 1 | extract and replay | `3b5c29362` | red: stub modes, `--self-test --only extract,replay` exit 1 (21 failures); green: exit 0, 30 checks; `git status --porcelain -- apps packages tests infra` empty |
| 2 | resolve, simulate and verify | `2d07e6352` | red: stub modes, `--self-test` exit 1 (11 failures); green: exit 0, 50 checks; simulate on the three origin refs, zero rows; `ledger/.gitkeep` |

## The self-test

It runs in a throwaway repository (`git init -b main` in `mkdtemp(os.tmpdir())`, global and system git config off, removed afterwards). The base commit holds `fixtures/ledger/base/` plus two generated files: `crlf.ts` (CRLF) and `nofinal.ts` (no final newline). Five branches fork from the base: `br-next` edits the code line right below a swept comment, `br-same` edits the swept comment itself, `br-none` edits only an unswept file, `code-change` changes code, and `migration` edits a migration comment. The sweep commit on `main` rewrites comments in six files and edits `.planning/notes.md`.

**extract (15 checks).**
- The sweep gives 10 entries in the 6 swept files: `main.ts` 3, `multi.ts` 2, `adjacent.ts` 2, and 1 each in `crlf.ts`, `nofinal.ts` and `dup.ts`. `.planning/` and the untouched file are ignored.
- In `main.ts` the old and new lines, the base context and the file order are exact.
- Several runs in one `-U3` hunk (`multi.ts`, two comments one line apart) give 2 entries with overlapping context.
- Adjacent `-U0` hunks one unchanged line apart (`adjacent.ts`) give 2 entries: a pure deletion with `new: []`, and an insertion widened by its preceding line on both sides.
- CRLF records `eol: crlf` and stores the lines without `\r`. A missing final newline records `finalNewline: false`.
- Exit 1 with no file written for each refusal: a code-changing range (refused by comments-only), a range touching a migration, an explicit `-- .planning` path, and an explicit migrations path. A missing `--plan` exits 2.

**replay (15 checks).**
- `--apply` on the base content applies all 10 entries, and every file equals the sweep byte for byte, CRLF and the missing final newline included.
- `dup.ts`: the block occurs twice, and replay rewrites only the occurrence whose context matches.
- A second replay reports 10 `already` and writes nothing.
- Replay on the swept repository reports 10 `already` and leaves `git status` clean.
- On `br-same`'s `main.ts`, line 1 is `drifted` and the other two entries apply (exit 1). The branch's comment is left as the branch wrote it.
- Without `--apply`, entries report `applied` and nothing is written.
- Two windows with equal context give `ambiguous`, and nothing is written.
- An absent file gives `missing-file`.
- A tampered entry whose `new` changes code is written, rejected by `comments-only --pair`, and the file is restored (exit 1).

**simulate (7 checks).**
- `br-next`: raw > 0, normalised 0.
- `br-same`: raw 1, normalised 1.
- `br-none`: no row.
- The totals line is printed, an empty ledger gives zero rows, and the repository is unchanged.

**resolve (9 checks).**
- Rebasing `br-next` onto the sweep stops on `main.ts`. `resolve` writes the sweep's content with the branch's `a = 10`, and stages it. `rebase --continue` then lands that content.
- The same branch merging the sweep in (the stages the other way round) also resolves and stages.
- Rebasing `br-same` stops, and `resolve` exits 1. The file stays unmerged, with one marked conflict between the branch's comment and the swept one, while the other two rewrites are applied.
- `br-none` rebases without a stop.
- `resolve` on a path with no conflict stop exits 1.

**verify (4 checks).**
- base..sweep passes.
- Tampering with one entry's `new` lines gives `MISMATCH`, exit 1.
- Tampering with one entry's `old` lines gives `drifted`, exit 1.
- The repository stays clean, with no worktree added.

## Real refs

`git fetch origin` for the three branches: `origin/feat/voter-production-readiness` `6d773006b` (merge base `990f5f4ee`, 423 changed files in the four trees), `origin/feat/admin-content-editing` `93b14db25` (`42560169a`, 314), `origin/feat/multi-tenant-foundations` `4a95dcd7c` (`146c14b1d`, 250). `simulate` with an empty ledger (`[]`) against all three, `--tsv`: exit 0, `total: 0 ledger path(s), 0 changed by the branch, raw 0 conflict hunk(s), normalised 0` for each, and a TSV of the header only.

As an extra plumbing check, a one-entry scratch ledger on `supabaseDataProvider.test.ts` ran `simulate` on real blobs. Its `old` and `new` lines were equal, so it measured nothing about the sweep. It gave raw 3 and normalised 3 on the voter branch, no row on the admin branch, and raw 6 and normalised 6 on the multi-tenant branch. **Reading simulate:** raw counts every conflict between the branch and HEAD in that file, including conflicts that come from this branch's earlier phases. The sweep's own share in a file is the raw count minus the normalised count. Plans 03-08 should record both counts per batch, not raw alone.

## Command reference for plans 03-10

`T=.planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/tools`, `L=.planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/ledger`; `<B>` is the plan's base (the commit before its first style commit), `NN` its number.

- **Extract** (after the plan's style commits): `node $T/ledger.mjs extract --base <B> --head HEAD --plan 255-NN --out $L/255-NN.json -- <the plan's paths>`.
  - It runs `comments-only.mjs --base <B> --head HEAD` over the same paths first, and writes nothing if that run fails.
  - Without paths it covers `apps packages tests infra`, so the plan's own `.planning` commits in the range are ignored.
  - It prints `extract: N entries in M file(s)`.
- **Verify** (each sweep plan's Task 2): `node $T/ledger.mjs verify --ledger $L/255-NN.json --base <B> --head HEAD`. Exit 0 and `verify: OK` require every entry `applied` on the `git archive` export of `<B>`, and every ledger path byte-identical to HEAD.
- **Verify, whole phase** (plan 10): `node $T/ledger.mjs verify --ledger $L/255-*.json --base 04b6fd763 --head HEAD`. Plans are applied in plan order per file, so a file two plans touched replays correctly.
- **Simulate** (per batch and at the end): `node $T/ledger.mjs simulate --ledger $L/255-NN.json --branch origin/feat/voter-production-readiness --branch origin/feat/admin-content-editing --branch origin/feat/multi-tenant-foundations --tsv <scratch>/255-NN-simulate.tsv`. Run `git fetch origin` for the three branches first, and run it with HEAD at the sweep tip.
- **Replay dry run** (plan 10, D-28): `git archive <origin tip> -- <ledger paths> | tar -x -C <scratch>`, then `node $T/ledger.mjs replay --ledger $L/255-*.json --root <scratch>`. Record the `applied`, `already`, `drifted` and `ambiguous` counts from the last line. Exit 1 only signals that some entry did not apply.
- **Restack recipe** (for plan 10's SUMMARY):
  1. At each conflict stop, run `node $T/ledger.mjs resolve --ledger $L/255-*.json <conflicted paths>`. It stages what merges cleanly and leaves genuine conflicts marked, with exit 1.
  2. After the restack, run `node $T/ledger.mjs replay --ledger $L/255-*.json --apply`.
  3. Run the census on the branch's own tip.
- `node $T/ledger.mjs --self-test [--only extract,replay,simulate,resolve,verify]`.

Ledger entry: `{ plan, path, line, before, old, new, after, eol, finalNewline }`. The research note's shape plus `line`, the 1-based base line of `old[0]`, which replay prints for entries that did not apply.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The merge base is normalised only where the branch side took the entry**
- **Found during:** Task 2
- **Issue:** the research note applies the ledger to stage 1 unconditionally. When upstream is the sweep, the normalised base then equals upstream, so every merge is clean. A branch that edited the swept comment would have its version staged silently, and the sweep's rewrite would be lost. That contradicts the plan's own behaviors: `resolve` should leave that conflict marked with exit 1, and `simulate` should report 1 normalised conflict for that branch. Measured with the literal formula: both of those self-test checks fail. `resolve` exits 0 and stages `// Demo module, edited on the branch (D-08).`
- **Fix:** `normalise()` applies the ledger to the branch side first. It then applies to the merge base only the entries that came back `applied` or `already` there. `resolve` and `simulate` share that function.
- **Files modified:** `tools/ledger.mjs`
- **Commit:** `2d07e6352`

**2. [Rule 2 - Missing critical functionality] resolve proves its own normalisations**
- **Found during:** Task 2
- **Issue:** T-255-04 asks that the ledger never write code. `resolve` writes a merge built from two in-memory replays that the `replay` path's check does not cover.
- **Fix:** each normalised side that changed is checked with `comments-only --pair` against its stage blob. A failure leaves the file untouched, with exit 1.
- **Commit:** `2d07e6352`

**3. [Rule 2] Cherry-pick stops and the resolve argument form**
- **Issue:** a cherry-pick stop orders its stages like a rebase, but the research note only detects `rebase-merge` and `rebase-apply`. Separately, the `--ledger <file...> <path...>` form gives no boundary between the two lists.
- **Fix:** `CHERRY_PICK_HEAD` also selects the rebase ordering. `resolve` takes the `.json` arguments as ledgers and the rest as paths.
- **Commit:** `2d07e6352`

### Notes

- The self-test's fixture trees hold planning-reference shapes (`D-08`, `123-04-PLAN.md`) by design. They live under `.planning/`, which the census, rule 3 and the hygiene guard do not scan.
- The pre-commit hook is not installed and was not installed. There was no E2E run: the plan changes no served file, so per-project and title deltas against `254-final` are 0, and the expectation stays 1034 in 139 projects.

## Known Stubs

None. The red-step stub modes were replaced before each task's commit.

## Self-Check: PASSED

- FOUND: tools/ledger.mjs, tools/fixtures/ledger/base/apps/demo/main.ts, tools/fixtures/ledger/sweep/apps/demo/main.ts, ledger/.gitkeep
- FOUND: commits `3b5c29362`, `2d07e6352`
