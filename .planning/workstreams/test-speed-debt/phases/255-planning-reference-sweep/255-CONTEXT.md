# Phase 255: Planning-Reference Comment Sweep and Close - Context

**Gathered:** 2026-12-15
**Status:** Ready for planning
**Source:** the operator's ruling of 2026-12-14 ("the planning-reference comment sweep (chain-d-n1) is in scope", ROADMAP § v2.22.1), the planning brief of 2026-12-15, and the measurements in `255-RESEARCH.md`. No discuss-phase was run; the decisions below are locked unless marked as an operator question.

<domain>
## Phase Boundary

Remove every planning reference from the **comments** under `apps/`, `packages/`, `tests/` and `infra/`: planning paths, plan and phase-plan numbers, decision ids, review-finding and requirement ids, section anchors into planning documents, and phase or spike citations not in the bare `see phase N` / `see spike N` form. Make the sweep replayable on the parallel branches, add the reference rule as a report-only check beside the comment-hygiene guard (enforcement filed as a todo, D-20), and end on one green full E2E run judged against `254-final` (1034/1034 in 139 projects).

Base: `feat/test-speed-and-debt` at `04b6fd763` (phase 254 verified). The census at that commit: 361 comment occurrences of the nine gate rows in 87 files, plus 2 `UTF-16` false positives (RESEARCH § 2).

Out of the phase: `.planning/`, `.claude/`, `.agents/` and `CLAUDE.md` (exempt, not swept and not edited), and everything that is not a comment (D-02).
</domain>

<decisions>
## Implementation Decisions (locked)

### What is swept
- **D-01** The sweep set is every occurrence of the nine gate rows of `.claude/skills/ship-review-stack/sources/hygiene-grep-report.sh` (phase-ref and spike-ref without a `see ` prefix, decision-id-long, decision-id-bare, section-anchor, planning-path, plan-number, task-id, decision-id-alpha, phase-plan-id) that falls **inside a comment span** of a tracked file under `apps/ packages/ tests/ infra/`. Comment spans are those of `scripts/lib/comment-spans.mjs` (the repository's canonical classifier), with `toml` read as the `#` family. The milestone-ver row stays report-only: tool and image versions (`playwright:v1.63.0`, `# v6.1.0`) are kept, and a genuine milestone tag (`v2.17`) in a comment the sweep touches is removed.
- **D-02** Not comments, and left byte-identical: string literals of every kind, including test titles (`describe`/`it`/`test` names), pgTAP test descriptions, `console.*` and error messages, ESLint `message:` strings; Markdown files (READMEs and the docs site's pages are documentation, not comments); JSON; snapshots; generated files (`packages/supabase-types/src/**`, `**/paraglide/**`); applied migrations (D-05). The census tells them apart by the comment-span classifier; the proof (D-06) catches any slip, because a string literal is part of the AST and the compiled output, so editing one is always a non-comment difference.
- **D-03** Rewrite rules (CLAUDE.md § Comment Hygiene, applied to the **whole comment block** that carries a reference, not only to the matched token):
  - (a) The comment keeps its meaning and loses the reference. A decision, requirement or review-finding id (`D-08`, `TMPL-03`, `WR-02`, `162-REVIEW`) is replaced by what it stood for when the reader needs that, and dropped otherwise.
  - (b) A `see phase N` / `see spike N` pointer survives only where a reader cold to the code truly needs the measured evidence behind a non-obvious constraint. The default is to drop the pointer.
  - (c) A block that, without its reference, only tells history ("used to", "was changed", "the fix for", "found by") is deleted, or rewritten to describe the code as it is now. Reviewer-addressed text is removed.
  - (d) Attributive references (`the Phase 64 fix`, `in Phase 113`) are rewritten as a sentence; `the see phase 64 fix` is never written.
  - (e) A `.planning/...` pointer (for example to an open todo) is replaced by a statement of the open issue itself.
  - (f) A stage marker that is not a planning citation (`PHASE 2: PREPARE LLM INPUTS`) is reworded (`Step 2: ...`), so the row does not count it.
  - (g) `UTF-16` (and any other measured standard-name false positive of the task-id row) is kept and allowlisted by name in rule 3 (D-11).
  - (h) Concise: a rewrite is never longer than the block it replaces unless the block's meaning required the reference's content to be spelled out.
  - (i) A pointer into repository documentation (a README or CLAUDE.md section, as in `tests/scripts/e2e-run.sh:41`, `tests/README.md § The identity provider's environment`) is documentation, not planning, and keeps pointing there, written without the `§` sign ("the section The identity provider's environment of `tests/README.md`"), because rule 3 and the report count every `§` in a comment. A pointer into a planning document (`157.2-RESEARCH.md § "Interleaving A"`) is a planning reference and goes.
  - (j) A comment that names the planning directory as something the code itself handles (`infra/scripts/build-push-image.sh:10`, which refuses a tree holding it) keeps naming it, as "the planning directory (`.planning`)" without the trailing slash; that is the directory's name, not a citation.
- **D-04** Line-count discipline. A file cited elsewhere by `path:line` or `basename:line` keeps each rewritten block's line count, or every citation that points past the block is updated in the same commit (citations are comments too). Measured: `e2e-run.sh` is cited 50 times; `+layout.svelte`, `+page.svelte`, `voter-journey.spec.ts`, `parseOutcome.test.ts`, `+layout.ts`, `writer.ts`, `supabaseAdminClient.ts`, `setupFromTemplate.ts` and `schema.ts` are cited 1-7 times by basename (some of these citations name other files of the same basename). `census.mjs --citations` lists them per batch.

### Migrations and SQL
- **D-05** `apps/supabase/supabase/migrations/` is never edited: `assert:migrations-frozen` pins each file's sha256 in `migrations.manifest.json`, and `supabase db push` skips a version a database has already recorded, so an edited migration would never reach a deployed database while turning the manifest red. It holds 0 occurrences today; the guard already excuses the prefix (`FROZEN_MIGRATIONS_PREFIX`), and the ledger tools refuse any path under it. A parallel branch's references in its own migrations stay and are reported, not swept. `apps/supabase/supabase/schema/` is hand-edited and never opened by the CLI (`schema_paths = []`), so a comment edit there is allowed; it holds 0 occurrences today. pgTAP files (`apps/supabase/supabase/tests/database/`) are swept: they run inside a transaction per test file and are never applied; their proof adds a `test:db` run with an equal plan and pass count.

### Proof that only comments changed
- **D-06** Every sweep plan proves "comments only" mechanically with `tools/comments-only.mjs --base <plan base>` over its files, and the plan fails on any difference:
  - `.ts .tsx .mts .cts .js .mjs .cjs` (including `.svelte.ts` and `.test.ts`): parse both versions with the TypeScript compiler API and print each with `createPrinter({ removeComments: true })`; the two printed programs must be string-equal. String literals, template literals and test titles are AST nodes, so any edit to them fails.
  - `.svelte`: compile both versions with `svelte/compiler` (`generate: 'client'` and `'server'`, `dev: false`, `runes: true` as `apps/frontend/kit.config.js` forces, a fixed `cssHash`), print each `js.code` through the same comment-free printer, and compare; compare `css.code` with `/* */` stripped and whitespace collapsed. This is the method plan 254-09 used.
  - `.sql .sh .bash .toml .yml .yaml .tf .tfvars .hcl .css`: remove every comment span (classifier above), drop blank lines and collapse whitespace runs; the remainders must be equal. Additionally `.sh` passes `bash -n`, `.yml` parses with `yaml` to deep-equal data, and `.sql` under `tests/database/` gets the pgTAP run of D-05.
  - Every type: the multiset of **directive comments** must be equal before and after (`eslint-disable*`/`eslint-enable` up to their ` -- ` description, `@ts-expect-error`, `@ts-ignore`, `@ts-nocheck`, `@ts-check`, `/// <reference`, `svelte-ignore`, `svelte-warning: accepted`, `prettier-ignore`, `@vite-ignore`, `#__PURE__`/`@__PURE__`, `deno-lint-ignore*`, `deno-fmt-ignore*`, `shellcheck`, `istanbul`/`c8`/`v8 ignore`, `@vitest-environment`, `@deprecated`, JSDoc `{type}` expressions in `@type`/`@param`/`@returns`/`@typedef`/`@template`/`@satisfies`, shebang lines, `tflint-ignore`, `yaml-language-server`), because those comments carry semantics the AST does not.
  - Refused outright: an added, deleted, renamed or mode-changed file; any path outside the four trees; any path under the migrations prefix or a generated path; any `.md`, `.json`, `.snap` or `__snapshots__` file; any extension not listed above.
  - E2E consequence (D-16 of phase 254 restated as D-15 here): a served file whose comparison is equal needs no targeted run. If a comparison is not equal, the edit is wrong and is corrected; the one admissible residual is a Svelte markup-comment removal that changes compiled output, which then gets the targeted runs of the projects rendering that component.

### Replay on the parallel branches
- **D-07** The judgement rewrites are made once and replayed mechanically elsewhere through a **rewrite ledger**, kept in the phase directory: each sweep plan extracts its own `ledger/255-NN.json` from its commits (`tools/ledger.mjs extract`), one entry per diff hunk: path, the exact old lines, the exact new lines, and up to three context lines on each side. The tool offers:
  - `replay [--apply]`: content-addressed application. An entry applies where its old block occurs exactly once (context disambiguates several), reports `already` where its new block is already in place (idempotent re-run), and `drifted` or `ambiguous` otherwise; it never writes outside a matched block, and `comments-only.mjs` is run on the result.
  - `resolve <path>`: at a rebase or merge conflict stop, re-merges the file with the ledger applied to the merge base (stage 1) and to the branch side, so every hunk the sweep and the branch both left as written merges cleanly and only genuine conflicts remain.
  - `simulate --branch <ref>`: for every ledger path a branch changed since its merge base, runs `git merge-file` raw and ledger-normalised and counts the conflict hunks; this is the per-batch overlap measurement against `origin/feat/voter-production-readiness`, `origin/feat/admin-content-editing` and `origin/feat/multi-tenant-foundations`.
  - `verify --base <ref> --head <ref>`: extracts the base tree with `git archive` into a scratch directory (no worktree), replays every ledger, and checks every ledger path is byte-identical to the head.
  The parallel branches' restack recipe (plan 10's SUMMARY) is: after the restack, or at each conflict stop through `resolve`, run `replay --apply`, then the census on their own tip for the references they wrote themselves.
- **D-08** The tools live in `tools/` of this phase directory (planning infrastructure, outside lint and Prettier, reachable on any branch that carries `.planning/`). They import the classifier from `scripts/lib/comment-spans.mjs` and resolve `typescript`, `svelte/compiler` and `yaml` from the repository root with `createRequire`. `.claude/skills/ship-review-stack/sources/` is not edited (D-01's exempt tree); its report is run read-only.

### Batches and order
- **D-09** Ten plans, one at a time in the main checkout, each depending on the one before (one stack, one dev-server port, no worktrees): 01 census and proof tools; 02 ledger tool; 03 frontend `lib/_guards` and `lib/api`; 04 the rest of the frontend; 05 Supabase functions, scripts and `config.toml`; 06 pgTAP; 07 packages; 08 `tests/` and `infra/`; 09 rule 3, the report-only reference check; 10 gates, ledger verification, full run and close. A batch's file list is the census at its own start; a file that appears or disappears since `04b6fd763` is added or dropped and recorded.
- **D-10** Each sweep plan ends with its tree's gates: `yarn build` (Turbo, cached), the workspace `typecheck`/`check`, the workspace `lint` (or `eslint tests`), `yarn format:check`, the workspace unit tests, `yarn assert:comment-hygiene`, then `census.mjs --assert-zero` over its paths and `comments-only.mjs` over its range. Plan 10 runs the whole set at the tip, including `yarn lint:check` and `yarn test:unit`.

### Rule 3, the comments-only reference check (chain-d-n1)
- **D-11** (revised by D-20) The reference check ("rule 3") is a **separate, report-only script, `scripts/report-planning-refs.mjs`**, run as `yarn report:planning-refs` and **not** chained into `lint:check`. It scans comment spans only under `apps packages tests infra` with the nine gate rows' patterns, allows `see `-prefixed phase and spike pointers, holds a named allowlist constant (`UTF-16`, with its reason), leaves Markdown unscanned, excludes `apps/supabase/supabase/migrations/` and the two vendored files the comment-hygiene guard excludes, and reads `toml` as the `#` family locally. It prints the count and every finding and exits 0 (2 on a usage error or an unreadable file). `scripts/assert-comment-hygiene.mjs` and `scripts/lib/comment-spans.mjs` are not changed: the guard's own header rules out a warn-only or flag-gated tier inside it, so the report-only check lives beside it. Its `--self-test` runs committed fixtures (red first) and is exercised by a `scripts/tests` unit test, so detection is proven on every `yarn test:unit`; plan 09 also plants a violation in the real tree and observes the count go from 0 to 1, then restores it. Plan 10 files the todo to make it enforcing (D-20).
- **D-12** (confirmed by D-19) SC1 is met when rule 3 (the roadmap's "or the chain-d-n1 scan") reports zero and the raw residue is classified. The raw `hygiene-grep-report.sh --assert-clean` is run and recorded with every remaining occurrence classified (non-comment, Markdown, allowlisted, report-only); it stays red by construction because its raw `git grep` counts strings, test titles and documentation (RESEARCH § 2: 168 non-comment and 194 Markdown gate-row occurrences).

### E2E proof (CLAUDE.md operator ruling 2026-11-09)
- **D-13** Within plans, only targeted runs, and only where D-06 leaves a residual: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/255-NN-<project> --no-db-reset --no-watch --project <p>`, started with Bash `run_in_background` and a 7200000 ms timeout, after `openvaa-stack-up` if Docker is down. After each run, `node tests/scripts/e2e-evidence.mjs <dir>`. A void run is repeated under a new name and kept. Nothing is written under `apps/supabase/supabase/functions` while a run is going.
- **D-14** The run check every E2E verify uses (phase 254's D-16a): the run directory exists; a directory holding `VOID-host-suspend.txt` is skipped and not counted; every counted directory has `wrapper-exit` 0 and `summary.json` with `counts.failed`, `counts.flaky`, `counts.skipped` and `counts.didNotRun` all 0; at least one counted directory exists.
- **D-15** Each plan records its per-project test-count deltas and title pins against `tests/e2e-runs/254-final` (1034/1034, 139 projects, per-project counts in `summary.json` `byProject`). Every sweep plan's expectation is delta 0 and an unchanged title multiset, because strings are untouched; plan 08 additionally compares `npx playwright test -c tests/playwright.config.ts --list` before and after. A plan whose comparison is equal says so and makes no run.
- **D-16** Plan 10 makes the phase's one full run, `255-final` (no `--project`), judged against `254-final` with the summed deltas (expected 0), and records Playwright and wrapper durations beside `254-final`'s 60.9 min.

### Records
- **D-17** Todos: `2026-09-02-chain-d-n1-planning-reference-scan` gets its resolution note in plan 09 (the sweep, rule 3 as a report-only check at zero, the planted violation detected) and moves to `completed/` in plan 10, with its remaining step, chaining the check as enforcing, carried by the todo plan 10 files (D-20). `comment-hygiene-whole-tree-pass` is in scope: six of its eight files are in batches 03 and 04, `eslint-adapter-boundary-guard.test.ts` is read in plan 03 for historical narrative and planning references, and `apps/frontend/src/lib/api/README.md` is Markdown (D-02), read and left unchanged with the reason in the resolution note; it moves to `completed/` in plan 10. Both get `resolves_phase: 255`.
- **D-18** Commits: one per batch subtree (or per logical step), prefixed `style(255-NN):` for comment sweeps, `feat(255-09):`/`test(255-09):` for the guard, `chore(255-NN):`/`docs(255-NN):` for tools and records; each ends with the two attribution trailers exactly as the orchestrator's brief gives them. No model names in any file. Each plan pushes with `git push origin feat/test-speed-and-debt` (never force) once its gates are green, so the ledger is reachable from the other branches.

### Orchestrator rulings (2026-12-15, under the operator's standing "low-attention defaults" instruction)
- **D-19** SC1's measure: met when rule 3, the comments-only reference check, reports zero and the raw residue is classified (as planned in D-12). Strings, test titles, pgTAP descriptions and Markdown stay out of scope, and no test identity changes. Answers RESEARCH § 9 question 1.
- **D-20** Rule 3 must not redden the parallel branches over references they inherited. Of the two admissible shapes, (a) report-only and unchained, with a todo to make it enforcing once v2.20, v2.21 and multi-tenant have restacked and swept, or (b) enforcing with an explicit opt-out flag, **(a) is chosen**: (b) would put a flag-gated rule inside the chained guard, whose header rules out any flag or warn-only tier, and an opt-out flag every branch must remember is less safe than a check nobody is blocked by. The self-test still has to prove that the rule detects a planted violation (D-11). Plan 10 files `.planning/todos/pending/2026-12-15-enforce-planning-reference-check-after-restacks.md`: make rule 3 enforcing (an `--enforce` mode chained into `lint:check`, or the rule moved into the guard) once the three branches have restacked onto this phase and swept their own references. Answers RESEARCH § 9 question 2.
- **D-21** The push that moved `origin/akita-ship-wip` to this branch's tip was intended: the operator authorised fast-forwarding `akita-ship-wip` after each green phase. STATE.md records it and no longer asks for a check.
- **D-22** The todo for a comments-only mode in the skill's report (`hygiene-grep-report.sh`) is filed by plan 10 as planned. Answers RESEARCH § 9 question 3.

### Claude's Discretion
- The tools' internal shape (one file each, Node built-ins plus the three root-resolved packages), their fixture layout, and how the census prints its tables.
- Whether a batch commits once or once per subdirectory, as long as every commit carries the plan id and the ledger is extracted over the plan's whole range.
- Whether a dropped reference's content needs spelling out (D-03 a, e); when in doubt, describe the constraint the code obeys rather than where it was decided.
</decisions>

<canonical_refs>
## Canonical References

- `.planning/workstreams/test-speed-debt/ROADMAP.md` § Phase 255 (SC1, SC2)
- `.planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/255-RESEARCH.md`
- `.planning/todos/pending/2026-09-02-chain-d-n1-planning-reference-scan.md`, `.planning/todos/pending/comment-hygiene-whole-tree-pass.md`
- CLAUDE.md § Comment Hygiene, § E2E Hard Rule
- `.claude/skills/ship-review-stack/sources/hygiene-grep-report.sh` (the ten patterns), `hygiene-codemod.mjs` (the classifier's origin, and lessons 21-24 of the skill on mechanical edits)
- `scripts/assert-comment-hygiene.mjs`, `scripts/lib/comment-spans.mjs`, `scripts/assert-migrations-frozen.mjs`
- Phase 254: `254-CONTEXT.md` (D-15, D-16, D-16a), `254-09-SUMMARY.md` (compiled-output comparison), `254-13-PLAN.md` (the full-run and ledger shape), `254-13-SUMMARY.md` (the 9 failing rows)
</canonical_refs>

<deferred>
## Deferred Ideas (not in this phase)

- Rewriting planning ids inside string literals, test titles, pgTAP descriptions and Markdown documentation (changes test identities and documentation; operator question 1).
- Teaching `hygiene-grep-report.sh` a comments-only mode (an edit to `.claude/`; filed as a todo by plan 10, D-22).
- Making rule 3 enforcing in `lint:check` (filed as a todo by plan 10, D-20).
- Sweeping `scripts/` (outside the four scan roots; its own guards cite their phases at length).
- A whole-tree hunt for historical narrative in comment blocks that carry no planning reference (not mechanically findable; only the blocks the sweep touches and the whole-tree todo's files are read for it).
</deferred>
