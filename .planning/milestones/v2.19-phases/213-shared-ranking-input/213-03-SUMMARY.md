---
phase: 213-shared-ranking-input
plan: 03
subsystem: frontend
tags: [ranking, input, question-input, opinion-question-input, a11y, svelte5]
requires:
  - "213-02: RankingInput in #lib/components/ranking"
  - "Phase 211: PreferenceOrderQuestion, isPreferenceOrderQuestion, effectiveMin/effectiveMax, isAnswered({ value })"
provides:
  - "Input type 'ranking' (RankingInput inside Input's chrome)"
  - "QuestionInput: preferenceOrder -> ranking with choices and effective bounds"
  - "OpinionQuestionInput: ranking branch (answer + locked display) with synchronous valid"
  - "Regenerated component docs (RankingInput, RankNumber pages) and the components skill bullet"
affects:
  - "Phase 214: contestant opinion pages answer ranking questions through OpinionQuestionInput"
  - "Phase 215: EntityOpinions draws the ranking comparison; the voter layout's valid comment is stale"
tech-stack:
  added: []
  patterns: ["per-question in-progress $state seeded untracked on question.id, driving the input instead of answer"]
key-files:
  created:
    - apps/frontend/src/lib/components/input/Input.ranking.svelte.test.ts
    - apps/frontend/src/lib/components/questions/__tests__/BoundValidHarness.svelte
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/ranking/RankingInput/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/ranking/RankNumber/+page.md
  modified:
    - apps/frontend/src/lib/components/input/Input.type.ts
    - apps/frontend/src/lib/components/input/Input.svelte
    - apps/frontend/src/lib/components/input/QuestionInput.svelte
    - apps/frontend/src/lib/components/input/QuestionInput.svelte.test.ts
    - apps/frontend/src/lib/components/input/Input.focusReturn.svelte.test.ts
    - apps/frontend/src/lib/components/input/Input.described.svelte.test.ts
    - apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte
    - apps/frontend/src/lib/components/questions/OpinionQuestionInput.type.ts
    - apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte.test.ts
    - packages/matching/tests/rankedPreference.test.ts
    - .claude/skills/components/SKILL.md
decisions:
  - "213-03: Input's ranking kind renders RankingInput directly (not a part under ./parts), held as focusablePart for focus()"
  - "213-03: OpinionQuestionInput labels the ranking by question.shortName and drives it from a per-question currentRanking, never from answer"
  - "213-03: the exhaustive top-k matching test carries an explicit 30 s timeout; it took 6.8 s under the parallel yarn test:unit"
metrics:
  duration: 155min
  completed: 2026-12-10
  tasks: 3
  files: 30
requirements-completed: [INPUT-01, INPUT-02, INPUT-03, INPUT-04]
---

# Phase 213 Plan 03: Ranking Input in Both Dispatchers Summary

A ranking question is now answered wherever a question is answered. `Input` has a `ranking` kind that renders `RankingInput` inside its label, info, error, required and lock chrome. `QuestionInput` maps `preferenceOrder` to that kind, with the question's choices and its `effectiveMin`/`effectiveMax`. `OpinionQuestionInput` has a ranking branch: in answer mode it is driven by an in-progress ranking kept per question, and `valid` is set from the class's `isAnswered` synchronously before `onChange`. In display mode it renders the answer locked. The component docs and the components skill describe the input.

**Plan base:** `f25f43612729fd074c567d20a2ef3f49be37218b`

## Precondition (Task 1)

`node -e "import('@openvaa/data')…isPreferenceOrderQuestion"` (from the repo root and from `apps/frontend`) exit 0, and `grep 'export { default as RankingInput }' …/ranking/index.ts` matched. Both checks passed: `ROOT_DATA_OK`, `RI_OK`. `pgrep -fl 'e2e-run.sh|playwright test'` printed nothing before any heavy job or run.

## Plan-base `--list` baselines (`tests/e2e-runs/213-03-base/`)

| Project | `Total:` at the plan base |
|---|---|
| voter-journey | 4 tests in 3 files |
| contestant-journey | 7 tests in 5 files |
| perm-candidate-editing | 820 tests in 129 files |
| a11y-smoke | 22 tests in 3 files |
| contestant-a11y-scan | 51 tests in 9 files |

## Tasks

| # | Task | Commit |
|---|---|---|
| 1 | `ranking` kind in `Input`, `QuestionInput` dispatch, kind-enumerating tests | `e8d73d726` |
| 2 | `OpinionQuestionInput` ranking branch, `BoundValidHarness` | `493af4ef0` |
| 3 | Docs regenerated, components skill | `9d487db0a` |
| 3 | Gate fix: explicit timeout on the exhaustive matching test | `f8431f4b7` |

## Red then green

- **Task 1.** The four test files were run before any source change: **13 failed | 106 passed (119)**. Nine of the failures are in `Input.ranking.svelte.test.ts`, four are the `QuestionInput.svelte.test.ts` ranking cases, and one is the `ranking` case of `Input.described`'s "is the description of every control". The two `ranking` entries in `Input.focusReturn` (`EXAMPLES`, and the ownership-warning list) passed while still red. An unknown kind renders no part, so no warning is logged. Those entries pin the absence of a warning, not the presence of a feature. The multiple-choice regression pin stayed green. GREEN: `src/lib/components/input` **22 files, 355 tests passed**. Typecheck: 0 errors, 0 warnings.
- **Task 2.** `OpinionQuestionInput.svelte.test.ts` was run before the branch existed: **10 failed | 1 passed (11)**. The case that passed is `still sets valid to true for a single-choice question`, a regression pin on the unchanged branches. It becomes discriminating once the ranking branch exists, because it starts from a ranking question that sets `valid` false. GREEN: 11/11. The verify suite (`questions`, `input` and `ranking`): **30 files, 429 tests passed**. Typecheck: 0 errors, 0 warnings.

## Negative controls (each one reverted; `cmp` against the backup confirmed it)

| # | Mutation | Red |
|---|---|---|
| NC1 (Task 1) | `QuestionInput`: the ranking branch moved after `isChoiceQuestion` | `passes the question's bounds to the ranking input: a partial ranking has Remove buttons` (1 failed, 4 passed) |
| NC2 (Task 2) | `OpinionQuestionInput`: the synchronous `valid = computeRankingValid(ids)` removed from the ranking `onChange` wrapper, so only the effect sets `valid` | `bubbles every change with the bound valid already set…`, `is valid after one choice…`, `bubbles an empty ranking on Start over…` (3 failed) |
| NC3 (Task 2) | `OpinionQuestionInput`: the whole ranking branch removed | 10 failed, including the rewritten answer-mode render case (`renders the ranking input in answer mode, with no checkbox…`). The data-level pin `isMultipleChoiceQuestion(ranking) === false` stays in `packages/data/src/utils/typeGuards.test.ts:138` |

## Guards

- INPUT-04: `git log e92bfc452..HEAD` and `git diff HEAD` are both empty for `Input.reorder`, `Input.selectMultiple` and `Input.selectMultipleKeyboard`. All three pass unedited.
- D-12: `git diff --quiet e92bfc452 -- '…/(voters)/(located)/questions/+layout.svelte'` succeeds, so the voter layout is unedited.

## Docs and skill (Task 3)

`yarn workspace @openvaa/docs generate:docs` exited 0, and `validate:links` reported 0 findings. `format:check` passed for the docs. The generator wrote the following files:

- New: `generated/components/ranking/RankingInput/+page.md` and `generated/components/ranking/RankNumber/+page.md`.
- Changed, as the plan expected: `generated/+page.md` (the table of contents, 126 → 133 components), `components/input/Input`, `components/input/QuestionInput` and `components/questions/OpinionQuestionInput`.
- **Outside the plan's list.** These pages were stale from earlier docstring and README changes, and the generator caught them up. All were committed:
  - The new `contestant/components/actAsBanner/ActAsBanner/+page.md`.
  - The input parts' README excerpt ("dropdown" → "combobox") on `ImagePart`, `MultilingualTextPart`, `MultipleTextPart` and `SelectMultiplePart`.
  - `QuestionChoices`, `PasswordSignIn`, `ReadFailure`, `EntitySelector` and `Navigation`.
  - Table-of-contents entries that were already missing (`TextDivider`, `EntityProfileFields`, `NameChangeRequest`, `OpenAnswerField`).
- No routing page changed, because no spike route exists.

In `.claude/skills/components/SKILL.md`, convention 1's counts were re-measured on 2026-12-10. There are 0 files each with `export let`, `$$Props` or `<slot`. **133** files call `$props()`, three of them test-only harnesses, and there are **130** co-located `*.type.ts` files. Before, both counts were 122. Convention 6 gained a `RankingInput` bullet. `audit-skill-links.sh components` exits 0 and reports 1 dangling citation, `taskState.tasks` in `context-reactivity.md`. That citation is older than this plan and is not in a file it touched.

## Phase-end gates

| Gate | Result |
|---|---|
| `yarn build` | exit 0 (14/14 tasks) |
| `yarn test:unit` (first) | **exit 1**: `@openvaa/matching` `rankedPreference.test.ts > over every top-k list of five choices Manhattan equals the penalty-1/2 distance` timed out at 5000 ms (6800 ms) |
| `yarn test:unit` (after `f8431f4b7`) | exit 0, 27/27 tasks. Frontend: 429 files passed, 1 skipped; 12159 tests passed, 33 skipped |
| `yarn lint:check` | exit 0 |
| `yarn format:check` | exit 0 |

## E2E record

E2E_SLOW_HOST=1. Every run used `--no-db-reset --no-watch`. The packages were built, and the operator's CLAUDE.md names `--no-watch` for this host.

### Targeted runs (HEAD `f8431f4b7`, after the last code commit)

| Project | Run dir | Wrapper exit | counts | Plan-base total | Delta | Titles |
|---|---|---|---|---|---|---|
| voter-journey | `tests/e2e-runs/213-03-voter-journey` | 0 | 4 passed / 4 | 4 | +0 | pinned (empty diff) |
| contestant-journey | `tests/e2e-runs/213-03-contestant-journey` | 0 | 7 / 7 | 7 | +0 | pinned |
| perm-candidate-editing | `tests/e2e-runs/213-03-perm-candidate-editing` | 0 | 820 / 820 | 820 | +0 | pinned |
| a11y-smoke | `tests/e2e-runs/213-03-a11y-smoke` | 0 | 22 / 22 | 22 | +0 | pinned |
| contestant-a11y-scan | `tests/e2e-runs/213-03-contestant-a11y-scan` | 0 | 51 / 51 | 51 | +0 | pinned |

Every run had 0 failed, 0 flaky, 0 skipped and 0 did-not-run, and no void marker. Title pins were checked with `diff` of each plan-base listing against `--list --project <p>` at HEAD, with `:line:col` stripped. Every diff was empty.

### Closing full run

`tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/213-full --no-db-reset --no-watch`, at HEAD `f8431f4b7`. It ran from 2026-12-10T17:17:31Z to 18:23:44Z with 3 observed workers and 0 retries. The wrapper exited **0**, the restore was `ok`, and there was no void marker.

- `counts`: `{"total":1018,"passed":1018,"failed":0,"flaky":0,"skipped":0,"didNotRun":0}`
- Expected: `212-full`'s total 1018 + this phase's deltas (213-01 +0, 213-02 +0, 213-03 +0) = **1018**. Match.
- `counts.skipped` 0 = `212-full`'s 0. Match.
- Cross-check: the gate-suite listing at the run's HEAD (`--grep-invert @probe --list`, `tests/e2e-runs/213-03-base/full-at-run-head.list`) is `Total: 1018 tests in 157 files` = `counts.total`. Match.
- The plan's verify block 3 printed `expected 1018 from tests/e2e-runs/212-full 1018 + 0 listed 1018` and exited 0.

**`tests/e2e-runs/213-full` is the new last full run on record** (1018/1018 at `f8431f4b7`), the baseline for Phases 214 and 215.

## Deviations from Plan

**1. [Rule 3 - Blocking] The exhaustive ranking-distance unit test timed out under the full `yarn test:unit`**
- **Found during:** Task 3, phase-end gates
- **Issue:** Phase 211's `packages/matching/tests/rankedPreference.test.ts` makes 325 match runs over 325 targets. Alone it takes about 0.7 s (measured 739 ms). Under the parallel turbo run on this 4-CPU host it took 6.8 s, past vitest's default 5 s. That is a deterministic CPU cost meeting a wall-clock limit, not a logic fault. A lookup map in place of `matches.find` only saved 3% (707 ms), so the search was not the cost and that change was dropped.
- **Fix:** an explicit `{ timeout: 30_000 }` on that one test, with a one-line comment giving the reason. The second `yarn test:unit` was green.
- **Commit:** `f8431f4b7`

**2. The docs generator wrote pages outside the plan's list.** They are listed above, and every file it wrote was committed, as the plan asks.

**3. `--no-watch` on every E2E run.** The plan's command omits it. The operator's environment notes name it for this host, the packages were built, and nothing changed them during the runs.

**4. Spike route.** As in 213-02, `apps/frontend/src/routes/spike/preference-order/` does not exist and was not re-added. Nothing in this plan needed it: the docs generator found no routing change, and no check referenced it.

## Note for Phase 215

The comment on `opinionInputValid` in `apps/frontend/src/routes/(voters)/(located)/questions/+layout.svelte` says "only the multi-choice branch ever sets it false". That is now stale, because the ranking branch also sets it false while a ranking is out of bounds. D-12 kept that file unedited here. Phase 215 should update the comment when it touches the layout. In display mode the ranking branch draws nothing for `otherAnswer`: the comparison belongs to `EntityOpinions` (D-13).

## Known Stubs

None.

## Threat Flags

None. The value paths go through `question.ensureValue`, `Input.ensureValue` and `OrderedSelection`, as T-213-06 asks. `valid` comes from `isAnswered` and is assigned before `onChange` (T-213-07). The locked display renders no button and no drag (T-213-08). Each of these is pinned by a test.

## Self-Check: PASSED

The four created files exist, the four task commits (`e8d73d726`, `493af4ef0`, `9d487db0a`, `f8431f4b7`) are in the history, and every acceptance grep holds.
