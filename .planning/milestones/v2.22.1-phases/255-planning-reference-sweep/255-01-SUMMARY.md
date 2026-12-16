---
phase: 255-planning-reference-sweep
plan: 01
subsystem: planning tools (census and comments-only proof)
tags: [census, comments-only, hygiene, tooling, self-test]
requires:
  - phase: 254
    provides: the phase base `04b6fd763` and the full run `254-final`
provides:
  - "tools/census.mjs: every match of CONTEXT D-23's canonical rows classified comment, non-comment, markdown, allowlisted or report-only; --list, --assert-zero, --tsv, --by-tree, --citations [--check <base>], --self-test"
  - "tools/comments-only.mjs: the D-06/D-25 proof, --pair, git mode with --nonempty and --expect-files N, --self-test"
  - "255-census-base.tsv (every occurrence at the base) and 255-baseline.tsv (hygiene-grep-report.sh --save-baseline)"
affects: [255-02, 255-03, 255-04, 255-05, 255-06, 255-07, 255-08, 255-09, 255-10]
tech-stack:
  added: []
  patterns:
    - "planning tools resolve typescript, svelte/compiler and yaml from the repository root with createRequire and import scripts/lib/comment-spans.mjs dynamically"
    - "self-tests that need git history build a throwaway repository in the OS temp directory"
key-files:
  created:
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/tools/census.mjs
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/tools/comments-only.mjs
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/tools/fixtures/census/ (tree/, clean/, tree.expected.tsv)
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/tools/fixtures/comments-only/ (32 pairs, manifest.tsv)
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/255-census-base.tsv
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/255-baseline.tsv
  modified:
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/255-VALIDATION.md
    - .planning/workstreams/test-speed-debt/ROADMAP.md
    - .planning/workstreams/test-speed-debt/STATE.md
key-decisions:
  - "The census uses the shared classifier exactly (plus toml as the hash family and the D-25 opener rule), so its numbers are the research's; comments-only uses its own string-aware scanners for shell, TOML, SQL, HCL and CSS, because the proof must be stricter than the census"
  - "The directive multiset keys each directive by the code line it applies to, and next-line directives also by their distance, so a moved directive and a comment inserted between a next-line directive and its line both fail, while a rewritten doc block above a file-level directive does not"
  - "--pair always runs the full method, even on identical files, so the equal-copy Svelte check really compiles both versions"
requirements-completed: [SC-1, SC-2]
metrics:
  duration: "about 25 min"
  completed: 2026-12-15
---

# Phase 255 Plan 01: the census and the comments-only proof Summary

**The two instruments every sweep plan uses exist, are self-tested after reds with exit status exactly 1, and reproduce the research. `census.mjs` measures, at the base, 363 gate-row occurrences in comments (361 genuine in 87 files, 2 `UTF-16` allowlisted), 168 non-comment and 194 Markdown, and 355 escape-row hits in comments (251 genuine on 162 lines in 64 files, 104 allowlisted): every number equals RESEARCH § 2 and § 2a. `comments-only.mjs` passes all 32 fixture pairs and 11 git-mode cases, calls each of the three real `.svelte` files equal to an identical copy and different after a planted markup word, and accepts all 107 files of the sweep set after a simulated sweep that blanks every genuine comment occurrence.**

## Tasks

| # | Task | Commit | Evidence |
|---|------|--------|----------|
| 1 | the census | `871ebed3f` | red: stub self-test exit 1 (63 failures); green: `--self-test` exit 0; totals below; plan verify printed VERIFY-OK |
| 2 | the comments-only proof | `def5ee986` | red: stub self-test exit 1 (22 failures); green: `--self-test` exit 0; Svelte, clean-tree and planted-edit results below |

## Task 1: the census

**Red first.** The fixtures and `tree.expected.tsv` were written by hand first; with `lineSpans`/`scanText` stubbed to find nothing, `--self-test` exited 1 (63 failures: 61 missing fixture rows and the `--assert-zero` exit on the fixture tree; the canonical-table check already passed). With the scanner in place it exited 0.

**What the self-test checks.**
- `ROWS` against CONTEXT D-23: the 19 lines `- <id> · <row> · <scope> · ` + regex literal are parsed, and every entry's `source`, `flags`, name and scope must be equal, with no row missing on either side (D-36).
- The fixture tree (`ts`, `svelte`, `sql`, `sh`, `toml`, `yml`, `mjs`, `md`): one comment occurrence of every gate row G1-G10 and of every escape row E1-E8 (E1 as `158-ADMIN-BASELINE.md` and `157.1-OVER-DISCLOSURE-AUDIT`, E5 as `finding F9` and `correction **C-4`, E8 as `C5(b)`, the dotted `157.2-08` as G10). `see phase 12` (`.ts`) and `see spike 3` (`.sh`) are not counted. The same shapes in a string, a test title, a pgTAP description, a quoted shell string, Svelte markup text and a template literal holding `//` are `non-comment`. In the `.sh` fixture, `if [ $# -ge 3 ]; then # D-08` gives one comment occurrence and `"${x#D-08}"` and `y=${z#D-43}` give none. `UTF-16`, `UTF-8`, `TEST-NET-3`, `AA-1`, `CG-2`, `CA-BA-1` and `item 2` in the path-scoped `reorder.ts` are `allowlisted`; `item 2` elsewhere is a comment occurrence; `v1.63` is `report-only`; the README's shapes are `markdown`.
- `--assert-zero` exits 1 on the fixture tree and 0 on `fixtures/census/clean/` (strings, a `see` survivor, `UTF-16`, a version and the allowlisted `item 2` only).
- `--citations --check HEAD` in a throwaway repository: exit 0 when the cited block keeps its line count, exit 1 when it grows by one line, exit 0 when it grows and the citation is updated in the same change.

**Measured at the base** (HEAD `a49779aba`; planning-only commits since `04b6fd763`), `node tools/census.mjs`:

| Measure | census.mjs | RESEARCH | |
| --- | --- | --- | --- |
| gate rows in comments | 363 in 89 files | 363 (89 files) | equal |
| of which genuine / allowlisted `UTF-16` | 361 in 87 files / 2 | 361 in 87 / 2 | equal |
| gate rows non-comment | 168 in 54 files | 168 (54 files) | equal |
| gate rows Markdown | 194 in 20 files | 194 (20 files) | equal |
| gate rows total | 725 in 143 files | 725 (143 files) | equal |
| per gate row (comment / non-comment / Markdown) | G1 19/2/6, G2 9/1/0, G3 0, G4 54/51/1, G5 26/2/169, G6 10/5/5, G7 1/0/0, G8 105/96/10, G9 7/1/0, G10 132/10/3 | § 2 table | equal |
| milestone-ver (report only) | 7 / 6 / 6 | 7 / 6 / 6 | equal |
| escape rows in comments | 355 | 355 | equal |
| of which genuine | 251 on 162 lines in 64 files | 251 on 162 lines in 64 files | equal |
| allowlisted | 104 | 104 | equal |
| genuine per escape row | E1 45, E2 2, E3 1, E4 17, E5 120, E6 35, E7 8, E8 23 | § 2a table | equal |
| allowlisted per escape row | E5 10, E6 6, E7 88 | 10, 6, 88 | equal |
| escape files with no genuine gate-row occurrence | 20 | 20 | equal |

Union of genuine comment occurrences, gate and escape rows: 612 on 358 lines in 107 files (RESEARCH's 108 batch files are these 107 plus `(located)/+layout.server.ts`, which carries only the milestone tag).

`255-census-base.tsv` holds all 1635 occurrences (path, line, column, row, name, scope, class, text, allowlist reason). `255-baseline.tsv` is `hygiene-grep-report.sh --save-baseline`: phase-ref 51/31, spike-ref 27/19, decision-id-long 0, decision-id-bare 106/23, section-anchor 197/35, planning-path 20/14, plan-number 1/1, milestone-ver 19/14, task-id 211/71, decision-id-alpha 8/6, phase-plan-id 145/31 (RESEARCH § 2's raw counts; report totals 421 and 364, union 172 files, 9 gate rows failing).

Plan verify: `--self-test` exit 0, `--assert-zero -- apps/frontend/src/lib/_guards` exit 1, `--assert-zero -- apps/docs` exit 0, the baseline non-empty.

## Task 2: the comments-only proof

**Red first.** With `compareContents` stubbed to call every pair equal, `--self-test` exited 1 (22 failures: every `different` fixture and the git-mode cases that expect a difference). With the implementation it exited 0.

**Fixtures** (`fixtures/comments-only/manifest.tsv`, expected verdict in brackets): ts comment rewrite and deletion [equal]; ts string literal, test title, code token beside a trailing comment, `//` line inside a template literal [different]; eslint-disable rule list [different], only the ` -- ` description [equal]; removed `@ts-expect-error`, directive moved to another line, comment inserted between a next-line directive and its line [different]; mjs JSDoc `{type}` [different], JSDoc prose with a shebang [equal]; svelte script, markup and style comments [equal], markup text, `svelte-ignore` code list [different]; sql comments [equal], pgTAP description, `--` line in a multi-line string, `--` line in a `$$` body, trailing comment after code [different]; sh comments in a file using `$#` [equal], quoted string, `if [ $# -ge 3 ]`, `"${URL#*/}"`, `${z#D-43}`, `#` line in a heredoc, trailing comment after code [different]; toml comments [equal], `#` line in a `"""` string [different]; yml comments with `$#` in a value [equal], a value, `#` line in a block scalar [different]. The two trailing-comment fixtures are the cases where the whole-line rule itself decides (the stripped text is equal).

**Git mode** (throwaway repository): clean tree exit 0; clean with `--nonempty` 1; one comment edit with `--nonempty --expect-files 1` 0, with `--expect-files 2` 1; added file, deleted file, `.md`, `.json`, migration comment edit, path outside the four trees, mode change: each 1.

**The three real Svelte files** (`--pair` against a scratch copy):

| File | identical copy | planted markup word |
| --- | --- | --- |
| `apps/frontend/src/lib/admin/components/jobs/FeatureJobs.svelte` | equal, exit 0 | `Planted` after line 64's `<div>`: DIFFERENT (svelte client js), exit 1 |
| `apps/frontend/src/routes/(voters)/(located)/+layout.svelte` | equal, exit 0 | `Planted` after line 166's `<p>`: DIFFERENT (svelte client js), exit 1 |
| `apps/frontend/src/routes/admin/(protected)/jobs/+page.svelte` | equal, exit 0 | `Planted` after line 54's `<div>`: DIFFERENT (svelte client js), exit 1 |

**The real tree.** `--base HEAD -- apps packages tests infra` on the clean tree: 0 files, exit 0; `--base HEAD --nonempty -- apps`: exit 1. A scratch edit of the string `'a constituency'` in `apps/frontend/src/lib/contexts/utils/questionRollup.ts:157`: `DIFFERENT ... typescript`, exit 1; a scratch edit of the docblock on line 47: equal, exit 0; both restored with `git checkout --`.

**Simulated sweep.** Every genuine comment occurrence of `255-census-base.tsv` was replaced by one character in scratch copies of its 107 files, and each copy was compared with `--pair`: 107 equal, 0 different (35 s). The proof raises no false difference on the real sweep set.

## Command reference

`T=.planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/tools`

- `node $T/census.mjs [-- <paths>]`: tables per row and class, gate and escape totals, per tree, every allowlisted hit with its reason. `--by-tree` adds per-file counts; `--tsv <file>` writes every occurrence.
- `node $T/census.mjs --list -- <paths>`: the batch work queue, `path:line  row name  text`, one line per genuine comment occurrence.
- `node $T/census.mjs --assert-zero -- <paths>`: exit 1 if any genuine comment occurrence of a G or E row is left (census-only rows included), else 0.
- `node $T/census.mjs --citations [--check <base>]`: every `path:line[-line]` and `basename:line` citation in tracked files under `apps packages tests infra scripts` and tracked Markdown outside `.planning`, `.claude`, `.agents` and `CLAUDE.md`; with `--check`, each citation present at `<base>` whose target changed is mapped through `git diff -U0`, and the run exits 1 when a cited line was deleted or moved and the citing text was not updated to match.
- `node $T/comments-only.mjs --base <ref> [--head <ref>] --nonempty --expect-files N -- <paths>`: one line per file (`equal`, `DIFFERENT <path>: <method>: <excerpt>`, `REFUSED <path>: <why>`), then a summary; exit 0 only when every file is equal and the counts hold.
- `node $T/comments-only.mjs --pair <before> <after> [--as <ext>]`.
- Both tools: `--self-test`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical functionality] Stricter scanners in the proof than in the shared classifier**
- **Found during:** Task 2
- **Issue:** the shared classifier resets quotes at each line and knows no heredocs, TOML `"""` strings or SQL dollar quotes, so a `#` or `--` line inside such a string would read as a comment and pass both the stripped-text compare and the whole-line rule.
- **Fix:** `comments-only.mjs` has its own scanners: shell (quotes carried across lines, `$'...'`, heredocs, the D-25 opener rule), TOML (basic, literal and multi-line strings), SQL (`''`/`""` strings, dollar quotes, nested block comments), HCL (heredocs, `#`, `//`, `/* */`) and CSS (`/* */` only, so `url(https://...)` is not a comment). YAML uses the shared classifier with the D-25 rule, backed by the deep-equal parse. Fixtures `sh-heredoc`, `sql-dollar` and `sql-string-dashdash` pin them. The census keeps the shared classifier so its numbers stay the research's.
- **Commit:** `def5ee986`

**2. [Rule 2] Two fixtures beyond the plan's list**
- **Issue:** every planned hash/SQL red fixture is caught by the stripped-text compare before the whole-line rule runs, so nothing proved the rule itself.
- **Fix:** `sql-trailing` and `sh-trailing` (a trailing comment after code), equal after stripping, different by the whole-line rule. A `ts-directive-gap` fixture also pins the next-line distance.
- **Commit:** `def5ee986`

**3. [Rule 1] No shortcut for identical inputs**
- **Issue:** a first draft returned `equal` for byte-identical inputs without compiling, which would have made the identical-copy Svelte checks vacuous.
- **Fix:** removed before the real-file checks; every comparison runs the full method.
- **Commit:** `def5ee986`

### Notes

- **"Exactly one comment occurrence of each row"** in the census fixtures holds for every row except E1, E5 (two instances each, as the plan's own examples require) and E6, which also matches the `D3` inside the E2 example `D3-C2` (any `D<n>-C<n>` id matches both rows), beside its own `D12b` example. `tree.expected.tsv` records every overlap.
- **RESEARCH § 4 does not reproduce.** It counts 50 citations of `e2e-run.sh` by line; `census.mjs --citations` finds none in the D-26 source set (`git grep -E 'e2e-run\.sh:[0-9]'` agrees: every such citation is under `.planning/`, which D-26 excludes). The other basenames agree within one (`+layout.svelte` 7). In total the tool lists 210 citations into 117 tracked files. Not an acceptance number; recorded for plan 08, whose `e2e-run.sh` line-count check therefore guards no live citation.
- The pre-commit hook is not installed and was not installed. No E2E run: the plan changes no served file, so per-project and title deltas against `254-final` are 0 and the expectation stays 1034 in 139 projects.

## Known Stubs

None. The red-step stubs were replaced before each task's commit.

## Self-Check: PASSED

- FOUND: tools/census.mjs, tools/comments-only.mjs, tools/fixtures/census/tree.expected.tsv, tools/fixtures/comments-only/manifest.tsv, 255-census-base.tsv, 255-baseline.tsv
- FOUND: commits `871ebed3f`, `def5ee986`
