---
phase: 255-planning-reference-sweep
plan: 10
subsystem: planning records, phase close (no source change)
tags: [comment-hygiene, ledger, replay, restack, full-run, close]
requires:
  - phase: 255
    plan: 09
    provides: "rule 3 (`yarn report:planning-refs`) at 0 findings"
  - phase: 255
    plan: 08
    provides: "the census at zero over the four trees; the last sweep ledger"
provides:
  - "the whole-range proof: six ledgers replay byte-identically, 122 files comments-only"
  - "replay dry runs against the three origin tips and the restack recipe"
  - "the classified residue of hygiene-grep-report.sh --assert-clean"
  - "the full run 255-final: 1034/1034 in 139 projects, titles equal to 254-final"
  - "tools/run-titles.mjs and the two title artefacts"
  - "both phase todos closed; three follow-up todos filed"
affects: [v2.20 restack, v2.21 restack, multi-tenant restack, milestone v2.22.1 audit]
tech-stack:
  added: []
  patterns:
    - "a run's title multiset as sorted `<project> › <spec> › <title path>` lines, compared with diff"
key-files:
  created:
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/tools/run-titles.mjs
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/artefacts/254-final-titles.txt
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/artefacts/255-final-titles.txt
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/artefacts/255-10-gate-tip.txt
    - .planning/todos/pending/2026-12-15-enforce-planning-reference-check-after-restacks.md
    - .planning/todos/pending/2026-12-15-hygiene-report-comments-only-mode.md
    - .planning/todos/pending/2026-12-15-planning-references-found-after-close.md
  modified:
    - .planning/todos/completed/2026-09-02-chain-d-n1-planning-reference-scan.md (moved from pending)
    - .planning/todos/completed/comment-hygiene-whole-tree-pass.md (moved from pending)
    - .planning/workstreams/test-speed-debt/STATE.md
    - .planning/workstreams/test-speed-debt/ROADMAP.md
key-decisions:
  - "The optional rebase rehearsal was skipped: each branch is hundreds of commits from this tip, and its rebase would stop on conflicts from phases 248-254 that no ledger addresses; simulate and the replay dry runs measure the sweep's share (3 hunks in 3 files, A and M)"
  - "No gate was red, so there is no style(255-10) fix and no ledger/255-10.json (D-34 not triggered)"
  - "The full run kept the plan's --vite-debug, as 254-final had, so e2e-timing.mjs compares like with like"
requirements-completed: [SC-1, SC-2]
metrics:
  duration: "about 80 min (55 min of it the full run)"
  completed: 2026-12-15
---

# Phase 255 Plan 10: Proof, rehearsal, full run and close Summary

**The six sweep ledgers replay onto the phase's base tree and reproduce all 122 swept files byte for byte. The whole range is comments-only. The replay dry runs against the three parallel tips apply 555-560 of 562 entries, and the 3 sweep-caused conflicts are blocks those branches rewrote themselves. Every gate is green at `a756d6f87`. The full run `255-final` is 1034/1034 in 139 projects, with a title multiset equal to `254-final`'s, in 54.8 min against 60.9. Both phase todos are closed and three follow-ups filed.**

## Tasks

| Task | Name | Commit |
|---|---|---|
| 1 | Ledger verification, replay dry runs, final overlap, hygiene record, restack recipe | recorded in this SUMMARY (`docs(255-10): record the gates and the full run`) |
| 2 | Every gate, then the phase's full E2E run | `a756d6f87` (tool and 254-final titles), `e7033ba1a` (gate tip), and the docs commit |
| 3 | Todos, follow-ups, STATE, ROADMAP, akita | `docs(255-10): close phase 255` and the akita record |

## Task 1: the whole sweep, proven and rehearsed

Symbols: `T`, `P`, `A` are the phase's `tools/`, the phase directory and `artefacts/`. `PB` is `634b0053d`, the first `style(255-` commit (`style(255-03): drop planning references from the frontend guard and API comments`). The base tree is `PB^`, and `git diff --name-only 04b6fd763 PB^` outside `.planning` is empty.

### Untouched trees

`git diff --quiet 04b6fd763 HEAD -- .claude .agents CLAUDE.md apps/supabase/supabase/migrations` exits 0. The exempt trees and the frozen migrations did not change in the phase.

### The sweep in numbers

At `04b6fd763` the census counted 361 comment occurrences of the ten gate rows and 251 genuine escape-row hits: 612 genuine comment hits in all. Every batch started from its own census, and each found exactly the files RESEARCH listed.

| Batch | Scope | Gate before | Escape before | Files in the batch list | Files changed (with reading) | Lines in / out | After |
|---|---|---|---|---|---|---|---|
| 03 | `apps/frontend/src/lib/_guards`, `lib/api` | 76 | 127 (66 lines) | 14 + the boundary guard | 15 | 146 / 146 | 0 |
| 04 | the rest of `apps/frontend` | 35 | 47 (26 lines), 1 milestone tag | 30 | 30 | 86 / 86 | 0 |
| 05 | Supabase functions, scripts, `config.toml` | 50 | 21 (20 lines) | 7 | 7 | 58 / 58 | 0 |
| 06 | pgTAP | 87 | 8 (7 lines) | 13 | 13 | 94 / 87 | 0 |
| 07 | `packages` | 74 | 18 (14 lines) | 23 | 32 (9 by reading) | 107 / 107 | 0 |
| 08 | `tests`, `infra` | 39 | 30 | 21 | 25 (4 by reading) | 100 / 100 | 0 |
| **Total** | | **361** | **251** | **109** | **122** | **591 / 584** | **0** |

Plan 08's split of its 69 hits into gate and escape rows is the remainder of the phase totals (361 − 322 and 251 − 221).

Per row, now (`census.mjs -- apps packages tests infra`), every comment column is 0:

| Row | Comment | Allowlisted | Report-only | Non-comment | Markdown |
|---|---|---|---|---|---|
| G1 phase-ref | 0 | 0 | 0 | 2 | 6 |
| G2 spike-ref | 0 | 0 | 0 | 1 | 0 |
| G3 decision-id-long | 0 | 0 | 0 | 0 | 0 |
| G4 decision-id-bare | 0 | 0 | 0 | 51 | 1 |
| G5 section-anchor | 0 | 0 | 0 | 2 | 169 |
| G6 planning-path | 0 | 0 | 0 | 5 | 5 |
| G7 plan-number | 0 | 0 | 0 | 0 | 0 |
| G8 task-id | 0 | 2 | 0 | 96 | 10 |
| G9 decision-id-alpha | 0 | 0 | 0 | 1 | 0 |
| G10 phase-plan-id | 0 | 0 | 0 | 10 | 3 |
| R1 milestone-ver | 0 | 0 | 6 | 6 | 6 |
| E1 doc-name | 0 | 0 | 0 | 4 | 1 |
| E2 criterion-id | 0 | 0 | 0 | 8 | 0 |
| E3 decision-1digit | 0 | 0 | 0 | 0 | 0 |
| E4 threat-id | 0 | 0 | 0 | 0 | 0 |
| E5 ruling-word | 0 | 10 | 0 | 193 | 223 |
| E6 decision-nodash | 0 | 8 | 0 | 33 | 0 |
| E7 task-1digit | 0 | 88 | 0 | 72 | 1 |
| E8 lettered-id | 0 | 0 | 0 | 1 | 0 |

### Rewrite patterns used

The batch SUMMARYs give before-and-after examples for each. In short:

1. **An id that stood for a constraint becomes the constraint.** `the ADAPTER-SINGLETON ESLint guard (criterion **C6**, decisions **D1(a)** and **D2(a)**, requirement **D11**)` became `the ADAPTER-SINGLETON ESLint guard: no adapter instance shared across requests, and no two-step init construction protocol on an adapter class` (03).
2. **A measurement keeps its numbers and loses where it was taken.** `(spike 030 measured 768 of 36,056 rows swapped for duplicates)` became `(measured: 768 of 36,056 rows swapped for duplicates)` (03). The `see spike N` pointer was dropped when the number already states the evidence.
3. **History becomes a present-tense statement or a conditional.** `157.2-06 gave each job its own writer and 157.2-07 deleted the singleton, so the window no longer exists` became `A shared admin writer would be the worst-consequence instance ... so each job gets its own writer` (03). The pgTAP narrative blocks and the `used to` sentences of 04 to 08 got the same treatment.
4. **A planning-path pointer gives way to the open issue or the evidence itself** (D-03 e): `See .planning/debug/resolved/idura-bank-auth-empty-client.md, finding 2.` was removed, and the observed log line before it stays (03).
5. **A repository-documentation pointer stays, without `§`** (D-03 i): `CLAUDE.md § "Instance Checks"` became `the Instance Checks note of CLAUDE.md` (03). `tests/scripts/e2e-run.sh`'s README pointer is the same case (08).
6. **A stage marker that is not a citation is reworded** (D-03 f), and **the planning directory named as something the code handles stays named** (D-03 j: `build-push-image.sh`, 08).
7. **Blocks that held only planning content were deleted**, such as the three pgTAP blocks of 06.
8. **Stale claims found while reading were corrected**: `config.toml`'s `max_rows` (05), the factions/alliances grant section of `15-visibility-flags` (06), `Inbucket` to `Mailpit` and `all 19 perm setups` to `every perm setup` (08).

### The allowlist as it ended

`census.mjs`'s escape allowlist: `UTF-8`/`UTF-16`; `TEST-NET-1/2/3`; the dev-seed names `AA-n`, `EL-n`, `CG-n`, `MULTITEXT-n` and `BA-1`/`SW-1` in seed ids; `D3` (d3.js) under the argument-condensation visualisation; `D8` in `assets.test.ts`; `D5` in `apps/frontend/eslint.config.mjs`; `D1`..`D5` in `eslint-adapter-singleton-guard.test.ts` (added by plan 03, path-scoped, its own commit); and the path-scoped ruling-word entries `item 2`, `Question(s) 1`, `question 294`, `QUESTIONS q1` and `question-10`. At the tip it excuses 108 hits, all printed by the census. Rule 3's allowlist has one entry, `UTF-16`, with 2 hits (`batchBuilder.test.ts:216`, `compareIds.ts:2`). No batch other than 03 added an entry. Plan 04 reworded `item 4` to `point 4` instead of allowlisting it.

### Found by reading (D-35)

Every batch read each flagged block in context (D-29). The batch SUMMARYs list what reading found and rewrote, file by file, under "Found by reading". In brief:

- **03:** `ledger row 4`, `research scored`/`measured`, `fact 5`, `Fact 7`, `Wave 0`, `wave 6`, `plans 04 through 06` (G7 caught only one of the two spellings), and `162-07b` (G10 misses the letter suffix). Also the narrative of the transcription check and of four `supabaseDataProvider.test.ts` tests, and the boundary guard (read in full, D-30). Nothing outside the batch's files.
- **04:** `research **C-2**`, `facts 11 and 12`, `157 review, Lot C`, `L-2`, `the operator's a+ ruling`, and the history in `hooks.client.ts`, `getUserData.ts`, `server.test.ts`, `adminJobsAuthorization.test.ts`, the `(located)` layout pair and the admin layouts. The three whole-tree todo files were read in full. Nothing outside the batch's files.
- **05:** `the operator's ruling of 2026-09-16`, `since 162-07b`, `S-4`/`S-3`, `Task 2 Q2`, `evidence/162-18/...`, and the narrative in `send-email/index.ts`, `templateVars*`, `verificationLogPrivacy.test.ts` and `flowConformance.test.ts`. Nothing outside the batch's files.
- **06:** `Added by 162-14:` (G10's lookahead excludes the colon), `162-07b`, `section 11.x`/`3.3`, `D-11c`/`D-12a`-style ids, `fact 34`, `wave 4`, `P-3(a)`, `V-6(A)`, `(M8)`, `Control K2`, and the narrative of seven pgTAP files. Nothing outside the batch's files.
- **07:** nine files edited only because reading found something: `S-5`, three `per —` remnants, `enforcement (.3):`, `162-07b` (four files), `the phase-164 cast census`, `W2 lock`, and the legacy-workaround history. Inside the batch, `PERMFU-04/05`, `WINDOWS.md 268`, the `projectScopingGate.test.ts` review narrative and the `permittedKeys.test.ts` history.
- **08:** four files edited only because reading found something: `DEF-133-01`, `NAVA11Y-02` (G8 misses a digit inside the letters), `F2-BOGUS-RED`/`F3-BOGUS-GREEN`, and a `per —` remnant. Inside the batch, the `navigation.ts`, `assertTeardown.ts`, probe and `eperm07` narrative.
- **Seen and left, outside every block read:** `packages/dev-seed/src/template/collectionNames.ts:17` (`MOVED here from ...`, 07) and `tests/tests/specs/voter/cold-entry-dataroot.spec.ts:6` (`pre-fix (aliased) source`, 08). Both are carried by the found-after-close todo.

### Whole-range proof

| Check | Result |
|---|---|
| `ledger.mjs verify --ledger $P/ledger/*.json --base "$PB^" --head HEAD` (six ledgers, 255-03 to 255-08) | 562 entries in 122 files: applied 562, already 0, drifted 0, ambiguous 0, missing-file 0; 122 identical, 0 mismatched; `verify: OK` (42 s) |
| `comments-only.mjs --base "$PB^" --nonempty -- apps packages tests infra` | `122 file(s): 122 equal, 0 different, 0 refused` |
| `census.mjs --assert-zero -- apps packages tests infra` | `0 comment occurrence(s) of gate or escape rows` |
| `yarn report:planning-refs` (rule 3) | `planning-reference report: 0 findings`, 2968 files scanned, `UTF-16` ×2 allowlisted, 2 vendored files and 32 migrations excluded |

Rule 3 and the census agree: both are at zero in comments, and the two `UTF-16` hits are the only gate-row comment hits either of them excuses.

### Overlap with the parallel branches (final simulate)

`git fetch` at the start of the plan: V `origin/feat/voter-production-readiness` `5916471a9` (merge base `990f5f4ee`), A `origin/feat/admin-content-editing` `06ed76e2d` (merge base `42560169a`), M `origin/feat/multi-tenant-foundations` `4a95dcd7c` (merge base `146c14b1d`). `ledger.mjs simulate --ledger $P/ledger/*.json --branch <each>` ran at `fd7ab7002`. "Pre-sweep" is the same `git merge-file` count with `PB^` as our side, so the difference between it and "normalised" is the sweep's own share.

| Branch | Ledger paths the branch changed | Raw conflict hunks | Ledger-normalised | Pre-sweep | Files with a conflict the sweep causes |
|---|---|---|---|---|---|
| V | 14 of 122 | 14 | 13 | 13 | none |
| A | 11 of 122 | 2 | 2 | 0 | `LanguageSelector.svelte` (1), `admin/(protected)/jobs/+page.svelte` (1) |
| M | 7 of 122 | 11 | 11 | 10 | `supabaseAdapter.concurrency.test.ts` (1) |

Files with a ledger-normalised conflict, per branch:
- V: `supabaseDataProvider.test.ts` 3, `(located)/+layout.svelte` 1, `storedSettings.schema.test.ts` 1, `storedSettings.schema.ts` 1, `perm-closed-project.ts` 1 (raw 2), `writer.ts` 2, `a11y-smoke.spec.ts` 4. All 13 exist before the sweep, against this branch's earlier phases. Normalisation removes one raw hunk in `perm-closed-project.ts`.
- A: the two hunks above. In both, the branch rewrote the same block itself: `LanguageSelector.svelte` replaced the `<Select>` markup that carries the swept `bind: keep` comment with a `<FormField>`, and `jobs/+page.svelte` rewrote the same `activeJobsByFeature` comment in its own words.
- M: `supabaseDataProvider.test.ts` 6, `config.toml` 1, `storedSettings.schema.test.ts` 1, `storedSettings.schema.ts` 2 (all pre-sweep), and `supabaseAdapter.concurrency.test.ts` 1, where the branch reworded the same docblock line (`plus .single()` / `, .single()`).

The three conflicts the sweep causes are all "both sides rewrote the same comment". They are resolved by keeping the branch's wording and then sweeping it if the census flags it.

### Replay dry runs against the origin tips (D-28)

For each ref, `git archive <ref> -- <every ledger path the ref holds>` was extracted into a scratch directory, then `ledger.mjs replay --ledger $P/ledger/*.json --root <dir>` ran without `--apply`:

| Branch | Ledger paths held | Applied | Already | Drifted | Ambiguous | Missing-file | Exit |
|---|---|---|---|---|---|---|---|
| V `5916471a9` | 122 / 122 | 556 | 0 | 6 | 0 | 0 | 1 |
| A `06ed76e2d` | 122 / 122 | 560 | 0 | 2 | 0 | 0 | 1 |
| M `4a95dcd7c` | 122 / 122 | 555 | 0 | 7 | 0 | 0 | 1 |

Exit 1 is the tool's "a non-applied entry" status. The drifted entries:
- A: `LanguageSelector.svelte:47` and `jobs/+page.svelte:22` (255-04), the two blocks the branch rewrote itself (above).
- M: `supabaseAdapter.concurrency.test.ts:85` (255-03, the branch's own rewording), plus the six entries shared with V.
- V and M both: `parseOutcome.type.ts:41` (255-03), `adminJobLifetime.test.ts:276`, `requireAdminIdentity.ts:55`, `adminJobsAuthorization.test.ts:10` (255-04), `lint-schema.mjs:57` (255-05) and `clustering.integration.test.ts:160` (255-07). Their merge bases predate phase-254 edits to the context of these blocks. A rebase brings this branch's version of the block in, so after the restack `replay --apply` reports them `already` or `applied`. They are not branch conflicts.

### Rebase rehearsal (optional): skipped

Each branch is far from this tip: V is 204 commits ahead and 619 behind, A 389 ahead and 283 behind, M 253 ahead and 433 behind. A rebase would stop on conflicts from phases 248-254 that no ledger addresses, and only each branch's owner can resolve those. The simulate and the replay dry runs measure the sweep's share without it: 3 genuine hunks in 3 files, all on A and M.

### The raw report (`--assert-clean`) and its classified residue

`bash .claude/skills/ship-review-stack/sources/hygiene-grep-report.sh --assert-clean $P/255-baseline.tsv` was run read-only. It **exits 1 as expected** (D-12, D-19): `Gate rows failing: 8`, because its raw `git grep` counts strings, test titles and documentation.

| Row | occ (base → now) | bare | Classification of what is left | Sums |
|---|---|---|---|---|
| phase-ref | 51 → 32 | 8 | 24 `see phase N` survivors (the authorised form; 9 in Markdown); bare 8 = non-comment 2 + Markdown 6 | 24 + 8 = 32 |
| spike-ref | 27 → 18 | 1 | 17 `see spike N` survivors (1 in Markdown); bare 1 = non-comment 1 | 17 + 1 = 18 |
| decision-id-long | 0 → 0 | | | 0 |
| decision-id-bare | 106 → 52 | | non-comment 51, Markdown 1 | 52 |
| section-anchor | 197 → 171 | | non-comment 2, Markdown 169 | 171 |
| planning-path | 20 → 10 | | non-comment 5, Markdown 5 | 10 |
| plan-number | 1 → 0 | | | 0 |
| milestone-ver (report-only) | 19 → 18 | | report-only comments 6 (tool and image versions), non-comment 6, Markdown 6 | 18 |
| task-id | 211 → 108 | | allowlisted `UTF-16` 2, non-comment 96, Markdown 10 | 108 |
| decision-id-alpha | 8 → 1 | | non-comment 1 | 1 |
| phase-plan-id | 145 → 13 | | non-comment 10, Markdown 3 | 13 |

Every row's residue adds up to the report's own number. None of it is a genuine comment occurrence. "Non-comment" covers string literals, test titles, pgTAP descriptions and messages (D-02). The per-occurrence classification is `census.mjs --tsv` (1024 rows over gate, escape and report-only rows).

## Restack recipe

For `feat/voter-production-readiness`, `feat/admin-content-editing` and `feat/multi-tenant-foundations`, after this branch is their new base. `P` is `.planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep`. The tools are in the branch's own `.planning` once it carries this phase.

1. **Measure first.** From a checkout of `feat/test-speed-and-debt` (the tool takes the merge base against its own HEAD):
   ```bash
   git fetch origin <branch>
   node $P/tools/ledger.mjs simulate --ledger $P/ledger/*.json --branch origin/<branch>
   ```
   It lists the ledger paths the branch changed and the conflict hunks left after normalisation. At this plan the sweep's own share is V 0, A 2 and M 1 hunks.
2. **Restack**, the branch's usual way (rebase or merge onto `origin/feat/test-speed-and-debt`). At each conflict stop, for each conflicted path the ledger lists:
   ```bash
   node $P/tools/ledger.mjs resolve --ledger $P/ledger/*.json <path...>
   ```
   This re-merges the file with the ledger applied to the merge base and to the branch side, so only genuine conflicts stay marked. For a genuine one, where both sides rewrote the same comment, keep the branch's wording and sweep it in step 5. Resolve every non-comment conflict as the branch owner normally would. Then `git add` and continue.
3. **Replay at the new tip:**
   ```bash
   node $P/tools/ledger.mjs replay --ledger $P/ledger/*.json            # dry run: applied / already / drifted / ambiguous / missing-file
   node $P/tools/ledger.mjs replay --ledger $P/ledger/*.json --apply    # writes matched blocks only; checks every written file with comments-only
   ```
   After a rebase most entries report `already`. `drifted` means the branch changed that block; read it and sweep it by hand in step 5. `ambiguous` means the old block occurs more than once; restrict with `-- <path>` and edit by hand.
4. **Prove comments only** over every path the replay wrote:
   ```bash
   node $P/tools/comments-only.mjs --base HEAD --nonempty -- <paths written by step 3>
   ```
   Commit as `style(<branch's phase>): replay the planning-reference sweep`.
5. **Sweep the branch's own references:**
   ```bash
   node $P/tools/census.mjs --list -- apps packages tests infra
   ```
   Rewrite each by CONTEXT D-03 (255-CONTEXT.md): the comment keeps its meaning and loses the reference, history becomes present tense, a planning path becomes the open issue, and a README pointer stays without `§`. Read every flagged block in context and rewrite what reading finds too. Prove it with `comments-only.mjs --base <commit before the sweep> --nonempty -- <files>`, keep cited line counts with `census.mjs --citations --check <that commit>`, and end at `census.mjs --assert-zero -- apps packages tests infra`.
6. **Before pushing:** `yarn report:planning-refs` must print `planning-reference report: 0 findings`, then the branch's usual gates and E2E.
7. **Never edit `apps/supabase/supabase/migrations/`.** The tools refuse it, and `assert:migrations-frozen` pins each file. A reference in the branch's own migrations stays and is reported.

Once all three branches have done this, the enforcing todo (`2026-12-15-enforce-planning-reference-check-after-restacks.md`) applies.

## Task 2: the gates

They ran one after another at `a756d6f87` on a clean tree, 2026-12-15 from 07:27Z. `artefacts/255-10-gate-tip.txt` records the tip.

| Gate | Exit | Time |
|---|---|---|
| `yarn install --immutable` | 0 | 2 s |
| `yarn dedupe --check` | 0 | 1 s |
| `yarn build` | 0 | cached (14/14, FULL TURBO) |
| `yarn format:check` | 0 | 45 s |
| `yarn typecheck` | 0 | 3 s |
| `yarn lint:check` (includes `assert:comment-hygiene`) | 0 | 27 s |
| `yarn test:unit` | 0 | 168 s: turbo 27/27; frontend 12259 passed and 33 skipped, supabase 1802, dev-seed 1376, repo-gates 379 passed and 1 skipped, tests 599, infra 1050 |
| `yarn workspace @openvaa/frontend check` | 0 | 30 s |
| `yarn workspace @openvaa/supabase typecheck` | 0 | 1 s |
| `yarn workspace @openvaa/supabase test:db` | 0 | 24 s: 87 files, 3934 tests, PASS (equal to `255-06-pgtap-base.txt`) |
| `yarn db:lint:sql` | 0 | 3 s |
| `yarn lint:workflows` | 0 | 1 s |
| `yarn report:planning-refs` | 0 | 1 s, 0 findings |
| `census.mjs --self-test` | 0 | 1 s |
| `comments-only.mjs --self-test` | 0 | 3 s |
| `ledger.mjs --self-test` | 0 | 12 s |
| `report-planning-refs.mjs --self-test` | 0 | <1 s |
| `hygiene-grep-report.sh --assert-clean` | 1 (expected, D-12/D-19) | 1 s; residue classified in Task 1 |

No gate was red, so there is no `style(255-10)` fix, no `ledger/255-10.json`, and D-34 did not apply.

## Task 2: the full run `255-final`

`tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/255-final --no-db-reset --no-watch --vite-debug`, 2026-12-15T07:32:47Z to 08:28:16Z. Before it, Docker and the stack were up (13 containers), `clean-raw.sh` found no stale raw DROP rule, and `format:check` and `lint:check` were green as gates. Nothing in the working tree was touched while the run was going: this SUMMARY and the todos were drafted in the session scratchpad and moved in afterwards.

| Check (D-14, D-32) | Result |
|---|---|
| directory | `tests/e2e-runs/255-final`, the first and only full run; no `255-final-rN` |
| `wrapper-exit` | 0 |
| `VOID-host-suspend.txt` | absent |
| `head` | `e7033ba1a`, the gate-tip record commit; `git diff --quiet e7033ba1a a756d6f87 -- . ':!.planning'` holds |
| `worktree-status.txt` | empty (0 bytes) |
| `e2e-evidence.mjs` | total 1034, passed 1034, failed 0, flaky 0, skipped 0, didNotRun 0 |
| projects | 139; every project's count equal to `254-final`'s `byProject` (0 differing) |
| titles | `run-titles.mjs` gives 1034 lines; `diff -q artefacts/255-final-titles.txt artefacts/254-final-titles.txt` reports no difference |
| `--list` cross-check | `npx playwright test -c tests/playwright.config.ts --list`: 1037 tests in 159 files, of which 3 are `_probes` (excluded from a run) and 1034 the run's |
| restore | ok (db:stop 13 s, db:start 12 s, the four functions answer 200, ports 8777 and 9443 free) |

**Judgement.** `254-final` was 1034 in 139 projects. Plans 01-09 each recorded per-project and title deltas of 0, so the summed delta is 0 and the expected total is 1034 with an equal title multiset. The run shows exactly that. **Green, judged against `254-final`.**

**Timing (reported, not a criterion).**

| | 255-final | 254-final |
|---|---|---|
| Playwright | 54.8 min | 60.9 min |
| wrapper wall | 55.5 min | 61.7 min |
| summed test busy time | 6314 s | 7186 s |

The median per-project busy-time ratio against `254-final` is 0.894 (57 projects over 5 s, range 0.59 for `cold-entry-dataroot-contestant` to 1.07 for `data-setup-passwordless-session`). The six busiest projects run at 0.83-0.94. `e2e-timing.mjs --reference tests/e2e-runs/254-final`: not void, deps changed 0, reloading 0, cold-reopen 0, one forced re-optimisation line (as in 254-final), 0-150 s median ratio 0.87, 3 slots, 64 % utilisation. The phase changed only comments, so the 10 % gain is the host's. It is within the 55-61 min the brief expected.

## Task 3: the ledger of todos

| Item | Plan | Outcome | Commits |
|---|---|---|---|
| `2026-09-02-chain-d-n1-planning-reference-scan` | 255-01..09, closed in 255-10 | Resolved: the sweep, and rule 3 report-only at zero with a planted violation detected. Moved to `completed/` with `resolves_phase: 255`. Its remaining step, chaining rule 3 as enforcing, is carried by the enforcing todo below | sweeps `634b0053d` `3558d4b4b` `e238ee482` `77e4280a4` `9d7d0f126` `55af9b5b7` `9b6d9fa9c` `43b285d39`; rule 3 `ee6e867fe` `b8a853a62` `028c6fa65` `71ac716ce`; the close |
| `comment-hygiene-whole-tree-pass` | 255-03, 255-04, closed in 255-10 | Resolved: all eight files handled (six read in full and rewritten, the boundary guard's narrative rewritten, the API README left as Markdown). Moved to `completed/` with `resolves_phase: 255` and a `## Resolution (phase 255, 2026-12-15)` | `634b0053d`, `e238ee482`; the close |
| `2026-12-15-enforce-planning-reference-check-after-restacks` | filed by 255-10 (D-20) | Pending, `needs_decision: no`. Trigger: v2.20, v2.21 and multi-tenant restacked and swept, each at 0 findings. Shapes: an `--enforce` mode chained into `lint:check`, or the rule in the guard. Proof: red on a planted violation before chaining | the close |
| `2026-12-15-hygiene-report-comments-only-mode` | filed by 255-10 (D-22) | Pending: a comments-only mode or a classified residue column in `hygiene-grep-report.sh`, so the ship gate agrees with rule 3 | the close |
| `2026-12-15-planning-references-found-after-close` | filed by 255-10 (D-35) | Pending, `needs_decision: no`. Holds the two finds seen outside every block read (`collectionNames.ts:17`, `cold-entry-dataroot.spec.ts:6`), the shapes the canonical rows miss (`162-14:`, `162-07b`, `NAVA11Y-02`, `fact N`, `wave N`, `section N.N`, `per —` remnants), the location of the canonical table, the completeness standard, and the method: same proof, same ledger | the close |

## SC1's record (D-35)

SC1 is met by the completeness standard of CONTEXT D-35, and by no more than that:

- **The canonical rows are at zero in comments.** Every row of CONTEXT D-23 (the ten gate rows and the eight escape rows) is at 0 in comments under `apps/`, `packages/`, `tests/` and `infra/`. Rule 3 (`yarn report:planning-refs`, the chain-d-n1 scan) reports 0 findings, and `census.mjs --assert-zero` reports 0.
- **Every flagged block was read in context.** What reading found was rewritten too. It is listed per batch above and in each batch SUMMARY under "Found by reading": in all, 13 files were edited only because reading found something (07: 9, 08: 4).
- **Regular expressions are not exhaustive.** A reference that no row flags, in a block no batch read, may remain. The found-after-close todo carries any such find, starting with the two seen during the sweep.
- **The raw report's residue is classified, not swept.** `hygiene-grep-report.sh --assert-clean` exits 1. Its residue is classified row by row above: `see` survivors, non-comment strings, titles and descriptions, Markdown, and the allowlisted `UTF-16`. None of it is a genuine comment occurrence. Making rule 3 enforcing is the filed todo of D-20.

SC2: only comments changed. The whole-range `comments-only.mjs` reports 122 files equal, and `ledger.mjs verify` reports all 122 byte-identical. Build, typecheck, unit and every other gate are green, and the counted full run `255-final` is green against `254-final`.

## Operator follow-ups

1. **Milestone v2.22.1 audit and close.** Both phases' plans are complete (23/23).
2. **The parallel branches' restack and sweep.** v2.20 `feat/voter-production-readiness`, v2.21 `feat/admin-content-editing` and `feat/multi-tenant-foundations` follow `## Restack recipe` above. Expect 0, 2 and 1 sweep-caused conflict hunks respectively, all in comments the branch rewrote itself.
3. **After those three restacks,** the enforcing todo applies: make rule 3 enforcing.
4. The CI-only proofs of phase 251 are still owed. They are unchanged by this phase.

## Deviations from Plan

**1. [Commit split] The tool and the 254-final artefact were committed before the gates.** The plan puts `tools/run-titles.mjs` and the artefacts in the single commit `docs(255-10): record the gates and the full run`. They went in as `a756d6f87 chore(255-10): ...` instead, and the gate tip went in as `e7033ba1a docs(255-10): record the gate tip`. This kept the tree clean for the gates and for the run's `worktree-status.txt`. The run's `head` (`e7033ba1a`) differs from the gate tip (`a756d6f87`) in `.planning` only, which the plan's verify allows.

**2. [Run flag] `--vite-debug` kept.** The brief's command line omits it. The plan has it, and so did `254-final`, so `e2e-timing.mjs` compares like with like. It adds logging only.

**3. [Optional step] The rebase rehearsal was skipped,** for the reason in Task 1.

**4. `yarn -s` not used.** No command of this plan used `-s`. `yarn report:planning-refs` ran plain.

Nothing else. There was no auto-fix, no red gate and no rerun.

## Known Stubs

None.

## Threat Flags

None. This plan changed planning files only. The replay dry runs wrote to scratch exports only (T-255-28). The akita step is a checked fast-forward (T-255-32).

## Self-Check: PASSED

- FOUND: `tools/run-titles.mjs`, `artefacts/254-final-titles.txt` (1034 lines), `artefacts/255-final-titles.txt` (1034 lines), `artefacts/255-10-gate-tip.txt`
- FOUND: both todos in `.planning/todos/completed/` with `resolves_phase: 255`; the three follow-ups in `.planning/todos/pending/`
- FOUND: commits `a756d6f87`, `e7033ba1a`, `ced60a949`
- The Task 2 verify (newest counted `255-final*`, counts, 139 projects, worktree-status, head against the gate tip, 1034 titles, equal to 254-final) passes

## akita-ship-wip (D-21, D-33)

`git fetch origin akita-ship-wip` showed `04b6fd763`, and `git merge-base --is-ancestor origin/akita-ship-wip HEAD` held. So `git push origin HEAD:akita-ship-wip` fast-forwarded it, `04b6fd763..250cfc550`, with no force. A fresh fetch shows `origin/akita-ship-wip` = `250cfc550` = the branch tip at the close commit. The record commit that follows touches `.planning` only and goes to the branch only.
