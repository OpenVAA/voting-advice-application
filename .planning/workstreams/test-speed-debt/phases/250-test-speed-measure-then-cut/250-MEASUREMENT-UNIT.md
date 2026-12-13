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

(filled by Task 2)

## Verdict

(filled by Task 2)
