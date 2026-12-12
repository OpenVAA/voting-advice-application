---
phase: 206-candidate-flow-sign-off-language-fit-and-accessibility
plan: 09
subsystem: visual-regression
tags: [a11y, visual, A11Y-08, P200-b, baselines, container]
requires:
  - "tests/scripts/visual-container.sh (the in-container visual procedure)"
  - "206-03 and 206-04 layout fixes (the tree the baselines capture)"
provides:
  - "the four visual-regression baselines captured from the current tree in the pinned Playwright container, with a green verifying run"
  - "the container procedure's host prerequisites corrected for project scoping"
affects: [206-10]
tech-stack:
  added: []
  patterns:
    - "a visual container session: one flock session holding stack-up, db check, build, the host server scoped with PUBLIC_PROJECT_ID to the suite project, the container runs, and the server's process group stopped on exit"
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-09-visual.md
  modified:
    - tests/scripts/visual-container.sh
    - tests/tests/specs/visual/visual-regression.spec.ts
    - tests/tests/specs/visual/__screenshots__/visual-regression.spec.ts/voter-results-desktop.png
    - tests/tests/specs/visual/__screenshots__/visual-regression.spec.ts/voter-results-mobile.png
decisions:
  - "206-09: the visual container's host prerequisites are the stack up (no reset or seed: data-setup-base seeds the suite project in the run) and the host server started with PUBLIC_PROJECT_ID set to the suite project; the one allowed repair records this in the script header, its unreachable-server message and the spec docblock"
metrics:
  duration: "about 25 min"
  completed: 2026-12-06
  tasks: 2
  files: 5
---

# Phase 206 Plan 09: Visual baselines regenerated in the pinned container Summary

All four opt-in `visual-regression` baselines were re-captured from the current tree in the digest-pinned Playwright container (v1.63.0-noble) with `--update-snapshots=all`, and a verifying container run is green against them (8/8). The two voter-results images change only by seven seeded 48 px portraits. The two contestant-preview images came back byte-identical. The container procedure's documented host prerequisites, stale under project scoping, are corrected in the one repair the plan allows.

## Tasks

| Task | Commit | What |
|---|---|---|
| 1 | `e9be93f9f` | Image pulled by digest, egress control green (`206-visual-egress`, exit 0). One repair: the script header, its unreachable-server message and the spec docblock now give the scoped prerequisites. |
| 2 | `3e8c5fcca` | `206-visual-rebaseline` (exit 0, `--update-snapshots=all`) and `206-visual-verify` (exit 0, 8/8), then `206-visual-verify-2` after the repair (exit 0, 8/8). The two changed PNGs and `evidence/206-09-visual.md` are committed. |

## Checks

| Check | Result |
|---|---|
| `docker image inspect` of the pinned digest | present |
| `206-visual-egress` (`--block-egress --egress-control-only`) | exit 0: curl and Chromium both refused |
| `206-visual-rebaseline` (`--update-snapshots-all`) | exit 0, 8 passed, workers 1, retries 0 |
| `206-visual-verify` (no update, HEAD `3962c8461` + new PNGs) | exit 0, 8 passed, 0 unexpected, 0 flaky, 0 skipped |
| `206-visual-verify-2` (no update, HEAD `e9be93f9f`, repaired prerequisites) | exit 0, 8 passed |
| Preflight in every suite run | `E2E PREFLIGHT OK`, `E2E SERVED PROJECT OK 00000000-0000-0000-0000-0000000000e2` |
| `yarn assert:comment-hygiene` | 0 violations |
| prettier on the spec, `bash -n` on the script | clean |
| default `--list` total | 1019 before and after (1016 without @probe, `assert:e2e-coverage-tags`) |
| port 5173 after the sessions | nothing listening; `openvaa-stack-up` restore exit 0 |

**E2E runs and deltas:** the run directories are `tests/e2e-runs/206-visual-{egress,rebaseline,verify,verify-2}`. `visual-regression` is opt-in and not in the default run, so every default project's delta against `209-full-2` (973) is 0 from this plan. The phase total stays +43 (`contestant-entry-phone` +39, `contestant-identity-provider` +4), and the reference stays 1016. **Title pins:** none added, renamed or removed. `admin-account-flows.spec.ts:161` was not run.

## Deviations from Plan

**1. [Plan expectation] Two PNGs in the commit, not four**
- **Found during:** Task 2
- **Issue:** The plan expects the commit to contain the four PNGs. `--update-snapshots=all` rewrote all four, but the two `contestant-preview-*` images came back byte-identical to the committed ones (0 differing pixels). Git therefore has no change to commit for them, and the plan's automated `grep -qx 4` check cannot hold.
- **Fix:** None needed. The commit carries the two voter-results PNGs and the evidence. The evidence records all four images, with dimensions and pixel differences against `9d7bd544a`.
- **Commit:** `3e8c5fcca`

**2. [Rule 2 - plan-allowed repair] Prerequisites corrected without a failed run**
- **Found during:** Task 1
- **Issue:** The documented step 2 (`yarn db:reset && yarn db:seed --template e2e/base`) seeds the default project, and step 3 started the server unscoped, which the served-application preflight aborts. The session used the scoped form from the start, so no run failed. The documentation was stale all the same: this is the plan's open question 2 and its must-have.
- **Fix:** The one allowed repair, to the script header, the script's unreachable-server message and the spec docblock. It was then proved by `206-visual-verify-2`, run on the repaired prerequisites.
- **Files modified:** `tests/scripts/visual-container.sh`, `tests/tests/specs/visual/visual-regression.spec.ts`
- **Commit:** `e9be93f9f`

**3. [Extra run] `206-visual-verify-2`**
- The repair commit came after the first verifying run and touched the spec, so one more verifying run was made on the committed repair. It was green, and it is the targeted green run after the last code commit.

## Operator decisions

None added.

## Notes for later plans

- **206-10 (sitting):** row C.2 of `206-WALK.md` stands: the four paths and names are unchanged. The images to look at are the committed ones. The voter-results pair differs from the old images only in seven portraits; the contestant-preview pair is unchanged since `9d7bd544a`.
- **Re-running the procedure:** follow the repaired header of `tests/scripts/visual-container.sh`. The session script used here is spelled out in `evidence/206-09-visual.md` § Sessions. Under the lock, a session takes about 3 min for each container run plus build and stack-up.
- **Shared stack:** each container run's `data-teardown-base` removed the base dataset at its end, and no dev server is left running.

## Known Stubs

None.

## Threat Flags

None. The host server listened on 0.0.0.0 only inside the locked sessions on the sandbox, serving local test data, and was stopped at the end of each (T-206-24). The image was pulled and run by digest only (T-206-23).

## Self-Check: PASSED

- FOUND: evidence/206-09-visual.md, tests/scripts/visual-container.sh, tests/tests/specs/visual/visual-regression.spec.ts, the four PNGs under `__screenshots__/visual-regression.spec.ts/`
- FOUND commits: e9be93f9f, 3e8c5fcca
- FOUND run dirs: tests/e2e-runs/206-visual-egress, 206-visual-rebaseline, 206-visual-verify, 206-visual-verify-2 (each `status` 0)
