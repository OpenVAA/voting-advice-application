# Phase 250: Unit-suite and pgTAP measurement

Measured on 2026-12-13 at 58eb77228 (branch feat/test-speed-and-debt), on the 4-CPU cloud host with nothing else running (`pgrep -f "playwright test|vitest|turbo"` empty before each timed run), the local Supabase stack up, and every build task cached (`yarn build` reports FULL TURBO), so Turbo's `dependsOn: build` adds no build time to `test:unit`.

## How to reproduce

```bash
yarn build                                                     # caches every build task first
yarn turbo run test:unit --summarize --continue                # per-task times: newest .turbo/runs/*.json, tasks[].execution.startTime/endTime
yarn test:unit:tests                                           # root harness suite (tests/vitest.config.ts)
yarn test:unit:infra                                           # root harness suite (infra/vitest.config.ts)
yarn test:unit                                                 # the composite script, end to end
yarn workspace @openvaa/frontend test:unit                     # the frontend alone, twice; Vitest's Test Files / Tests / Duration lines
yarn workspace @openvaa/supabase test:db                       # pgTAP against the running local stack
cd apps/frontend && yarn vitest list --filesOnly               # the frontend's test-file set
```

Wall times were taken with `date +%s.%N` before and after each command. The per-task seconds come from the Turbo run summary (`execution.endTime - execution.startTime`).

## Before

### Turbo `test:unit` (run summary 3NQCuheydbhEobuiMVknVTeojA2, 158.9 s run, 159.4 s wall)

All 13 tasks start within 5 s of the run start (the frontend starts at 4.9 s, after its cached build replays), so the run's length is the frontend task's: the frontend is the whole critical path, and every other task ends while it is still running.

| Workspace | Turbo task s | Share of the critical path (158.9 s) | Test files | Tests | Vitest duration |
|-----------|-------------:|----------------------:|-----------:|------:|----------------|
| @openvaa/frontend | 153.9 | 96.9 % (ends at 158.8 s) | 450 + 1 skipped | 12245 passed, 33 skipped | 147.58 s (environment 56 %, tests 22 %, import 14 %, transform 7 %, worker 1 %) |
| @openvaa/dev-seed | 47.3 | off path | 82 | 1336 | 45.61 s (tests 83 %, import 15 %) |
| @openvaa/data | 16.9 | off path | 49 | 335 | 15.33 s (import 66 %, transform 18 %, tests 11 %) |
| @openvaa/supabase | 16.3 | off path | 43 | 1804 | 13.57 s (tests 48 %, import 29 %) |
| @openvaa/repo-gates | 12.8 | off path | 13 | 343 + 1 skipped | 10.91 s (tests 91 %) |
| @openvaa/docs | 12.0 | off path | 8 | 48 | 3.40 s |
| @openvaa/app-shared | 10.6 | off path | 21 | 326 | 8.87 s (import 65 %) |
| @openvaa/argument-condensation | 8.5 | off path | 6 | 31 | 5.39 s (setup 74 %) |
| @openvaa/question-info | 7.0 | off path | 2 | 22 | 2.51 s (setup 68 %) |
| @openvaa/matching | 5.0 | off path | 6 | 67 | 2.18 s |
| @openvaa/llm | 4.8 | off path | 2 | 49 | 2.29 s |
| @openvaa/core | 4.4 | off path | 4 | 19 | 1.70 s |
| @openvaa/filters | 2.4 | off path | 1 | 22 | 0.56 s |

### Root harness suites and pgTAP

| Suite | Command | Wall s | Files | Tests | Vitest duration |
|-------|---------|-------:|------:|------:|----------------|
| test:unit:tests | `yarn test:unit:tests` | 5.6 | 24 | 563 | 4.88 s (tests 92 %) |
| test:unit:infra | `yarn test:unit:infra` | 21.5 | 29 | 1044 | 20.71 s (tests 94 %) |
| pgTAP | `yarn workspace @openvaa/supabase test:db` | 24.6 | 85 | 3894 (1 failed, see below) | prove: 21 wallclock s |

The whole `yarn test:unit` (assert:unit-coverage + Turbo + the two root suites) took **176.2 s** wall; its Turbo part reported 2m36.0s, and its frontend task's Vitest duration was 145.14 s (environment 57 %).

pgTAP: test 79 of `67-admin-contestant-reads.test.sql` failed (have 2, want 0). It counts `admin_audit_log` rows with `action LIKE 'link.%'` across all projects, and the local database holds two `link.copy` rows of the E2E project `00000000-0000-0000-0000-0000000000e2` from the baseline E2E run. The failure is state left by an E2E run, not a timing effect; it is logged in `deferred-items.md`.

### Frontend alone (`yarn workspace @openvaa/frontend test:unit`)

| Run | Wall s | Test Files | Tests | Duration |
|-----|-------:|-----------|-------|----------|
| Before 1 | 134.6 | 450 passed, 1 skipped (451) | 12245 passed, 33 skipped (12278) | Duration 133.26s (environment 59%, tests 22%, import 15%, transform 3%, worker 1%) |
| Before 2 | 134.5 | 450 passed, 1 skipped (451) | 12245 passed, 33 skipped (12278) | Duration 133.44s (environment 59%, tests 23%, import 15%, transform 2%, worker 1%) |

Lower duration: **133.26 s**. Vitest 5.1.1 prints the breakdown as shares of the cumulative per-file time, not in seconds, and reports no `setup` or `prepare` share for this workspace (it has no setup file).

### Frontend inventory

- `vitest list --filesOnly`: 450 files (the 451st in the run total is the skipped file's entry).
- 444 `*.test.ts` files under `src/`, `scripts/` and `tools/` (the rest are at the workspace root), 171 of them `*.svelte.test.ts`.
- 57 files carry a `@vitest-environment node` docblock; 2 carry `@vitest-environment-options`.

## After

`apps/frontend/vitest.config.ts` runs the frontend suite as two Vitest projects that both extend the root config (`extends: true`): `node` includes the 46 directory globs of `NODE_TEST_GLOBS`, and `jsdom` takes every other test file (`exclude: [...configDefaults.exclude, ...NODE_TEST_GLOBS]`). Pool and isolation are unchanged (forks, `isolate: true`).

### Classification

- 279 plain (`*.test.ts`, not `*.svelte.test.ts`) frontend test files: 57 declare `@vitest-environment node`, 164 contain none of the rule's tokens (matched on word boundaries, so `windowSize` is not `window`), 58 contain one (in the server and route tests, mostly `location` from a redirect's header).
- A directory joins the node project only when every plain test file under it (with `**`) or directly in it (without) is eligible; the topmost such directories give 48 globs and 126 files (87 jsdom today, 39 already node by docblock).
- Run under node with no config change (`yarn vitest run --environment node <the 87 files>`): 86 passed, `src/lib/utils/aria/rovingIndex.test.ts` failed 6 tests (it builds `KeyboardEvent`s), so `src/lib/utils/aria/**` stays in jsdom.
- The direct imports of the candidates, searched for `typeof window|document|navigator|localStorage|sessionStorage`, `BROWSER`, `$app/env`'s `browser` and `globalThis.window|document`: `src/routes/+layout.ts` (tested by `src/routes/layout.load.test.ts`) reads `browser` from `$app/env`, which the test alias resolves to the constant `false` in either environment; `src/routes/*.test.ts` stays in jsdom anyway. The other hit, `src/hooks.client.ts`, has the word only in a comment.
- Each glob ends in `!(*.svelte).test.ts`, so `*.svelte.test.ts` files in a node directory stay in jsdom (no `*.svelte.test.ts` in `vitest list --project node`). Route paths escape `(group)` and `[param]`, which are glob syntax; unescaped they matched nothing (5 files).
- Final layout: `jsdom` 327 files, `node` 123 files (84 moved from jsdom, 39 already node by docblock).
- A probe run (three throwaway files, deleted) confirmed that a `@vitest-environment` docblock overrides its project's environment both ways.

### Same tests, same files

```bash
cd apps/frontend
yarn vitest list --filesOnly | sort > before.txt                           # at 9c0de74ac, before the change
for p in jsdom node; do yarn vitest list --filesOnly --project $p; done | sort > after.txt
diff before.txt after.txt                                                  # empty
comm -12 jsdom.txt node.txt                                                # empty: no file in both projects
```

| | Before | After |
|---|---|---|
| Test Files | 450 passed, 1 skipped (451) | 450 passed, 1 skipped (451) |
| Tests | 12245 passed, 33 skipped (12278) | 12245 passed, 33 skipped (12278) |
| Files listed | 450 | 450 (327 jsdom + 123 node), `diff` empty |

### Frontend alone

| Run | Wall s | Duration |
|-----|-------:|----------|
| After 1 | 124.1 | Duration 122.99s (environment 50%, tests 24%, import 16%, transform 9%, worker 1%) |
| After 2 | 117.5 | Duration 116.44s (environment 53%, tests 26%, import 17%, transform 3%, worker 1%) |

Lower duration **116.44 s** against 133.26 s before: **-16.82 s, -12.6 %** (mean of the two: 133.35 s -> 119.72 s, -10.2 %). Run 1 follows the config change and pays a cold transform cache (transform 9 %).

### Turbo and the composite script

| Measure | Before | After |
|---------|-------:|------:|
| `yarn turbo run test:unit --summarize` run | 158.9 s | 144.3 s (-14.6 s, -9.2 %) |
| its frontend task | 153.9 s | 140.0 s |
| `yarn test:unit` wall | 176.2 s | 174.7 s, 162.8 s |
| its Turbo part | 2m36.0s | 2m34.7s, 2m22.4s (frontend task 138.6 s in the second, from `TURBO_RUN_SUMMARY=true`) |

Under Turbo the frontend shares the 4 CPUs with dev-seed and the other workspaces for its first 50 s, which dilutes the saving. The composite script's wall varies by more than 10 s between runs on this host (its `test:unit:infra` suite, which the change does not touch, took 20.7 s before and 12.5 s after), so the single before-sample bounds its saving only loosely: 1.5 s to 13.4 s.

## Verdict

**The split is kept.** The plan's conditions hold: identical test files (the `vitest list` diff is empty, 450 files, no file in both projects), identical totals (12245 passed, 33 skipped; 450 files passed, 1 skipped), all green, and the frontend suite's lower duration fell 12.6 % (133.26 s -> 116.44 s), above the 10 % bar. Turbo's `test:unit`, whose critical path is the frontend task, fell 14.6 s (9.2 %).

The saving is smaller than research C5's 1-1.5 min because the token rule is strict at directory level: 58 plain files hit a token (mostly `location` from a redirect's header in server tests), and each disqualifies its whole directory, so 84 of the 164 token-free files moved. Moving more needs per-file globs or a looser rule, and either would change the rule this plan set.

Restacked branches: none of origin/feat/voter-production-readiness, origin/feat/admin-content-editing, origin/akita-ship-wip or origin/feat/v2.18-contestant-production touches `apps/frontend/vitest.config.ts`. Of the test files they add, all `*.svelte.test.ts` stay in jsdom; `src/lib/contexts/voter/countAnswers.test.ts` and `src/lib/utils/matching/borda.test.ts` (voter-production-readiness) land in node through `src/lib/contexts/voter/**` and `src/lib/utils/matching/**`, both token-free, so a restack must confirm they pass there; `src/lib/admin/contestants/contestantDisplayName.test.ts` (v2.18-contestant-production) stays in jsdom.
