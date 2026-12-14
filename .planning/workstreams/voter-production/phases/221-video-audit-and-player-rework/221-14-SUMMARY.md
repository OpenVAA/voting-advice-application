---
phase: 221-video-audit-and-player-rework
plan: 14
subsystem: e2e/ci + docs
tags: [video, webkit, ci, wiring-guard, component-docs, ui-review]
requires:
  - "221-10..13: the perm-question-video spec (18 tests) and the PNG attachments of its green runs"
provides:
  - "perm-question-video-webkit: Desktop Safari, the perm-question-video spec, after the Chromium project, declared only when PLAYWRIGHT_WEBKIT is set"
  - "CI job webkit-video (id and display name): PLAYWRIGHT_WEBKIT=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/ci-webkit-video --no-db-reset --no-watch --project perm-question-video-webkit, blocking, no job-level if:, artifact e2e-run-webkit-video"
  - "scripts/assert-video-webkit-wiring.mjs (yarn assert:video-webkit-wiring), chained into lint:check after assert:a11y-scan-wiring"
  - "Generated docs pages for VideoControls, VideoLoopToggle and VideoPlayButton; the Video page regenerated"
affects: ["221-15 (finds the webkit-video job by name on a push to ci-evidence/221-webkit-video; phase full-suite run, local deltas 0)"]
tech-stack:
  added: []
  patterns:
    - "a wiring guard that also observes the env gate at config load: `playwright test --list --reporter=json` with the variable deleted from the child's environment, reading config.projects"
key-files:
  created:
    - scripts/assert-video-webkit-wiring.mjs
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/video/VideoControls/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/video/VideoLoopToggle/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/video/VideoPlayButton/+page.md
  modified:
    - tests/playwright.config.ts
    - .github/workflows/main.yaml
    - package.json
    - tests/README.md
    - scripts/tests/ciJobTimeoutsGate.test.ts
    - scripts/tests/ciStackPortsGate.test.ts
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/video/Video/+page.md
decisions:
  - "The WebKit project depends on the Chromium perm-question-video project only; a throwaway Playwright config showed the setup's teardown runs after a project that depends on a dependant of the setup, so no extra setup edge is needed"
  - "The webkit-video job copies the e2e-tests job's setup (including the Edge Functions' .env copy), because --project pulls in the perm chain before the video dataset, the mail projects that call Edge Functions (candidate-mail, contestant-email-registration) among them; timeout 70 like e2e-tests until a CI run is observed"
  - "The component docs are produced by generate:docs (generate + move + navigation + link validation + format); generate:component-docs alone writes only to the gitignored apps/docs/scripts/.temp"
metrics:
  duration: "~15 min to the checkpoint"
  completed: pending (Task 3 checkpoint)
  tasks: "2 of 3 (Task 3 awaiting the user's UI review)"
  files: 12
---

# Phase 221 Plan 14: WebKit CI project, wiring guard, component docs and UI review Summary

The video player's WebKit evidence is declared as a CI-only Playwright project behind `PLAYWRIGHT_WEBKIT`, run by a blocking `webkit-video` CI job and held in place by a `lint:check` guard proven to fail when the gate or the CI step goes; the split player's four components have regenerated docs pages and the docs site builds. The UI review of the player's states (Task 3) awaits the user.

## Status

- **Task 1 (done):** `b7bd19db6` feat(221-14): declare a CI-only WebKit video project, its CI job and a wiring guard
- **Task 2 (done):** `ca18378d5` docs(221-14): regenerate the component docs for the split video player
- **Task 3 (checkpoint:human-verify, APPROVED 2026-12-14):** the user reviewed all 14 PNGs of `tests/e2e-runs/221-contrast-perm-question-video-2` and replied "approved". The open design notes (the theme-coloured letterbox bars, the play button's 4.5rem size, the buffering spinner) are accepted as they are. The fitted height `min(36rem, 100cqw)` is confirmed; the audit's § Decisions item 5 records it.

## Task 1: WebKit project, CI job and guard

- `tests/playwright.config.ts`: `...(process.env.PLAYWRIGHT_WEBKIT ? [{ name: 'perm-question-video-webkit', testDir: './tests/specs/perm', testMatch: fileMatch('perm-question-video.spec.ts'), fullyParallel: false, use: { ...devices['Desktop Safari'] }, dependencies: ['perm-question-video'] }] : [])`, after `translation-review-shots`. The gate sentence of `BASE_PROJECTS`, the leaf-derivation docblock's conditional-projects list and the file docblock's OPT-IN list name it.
- Ordering, checked with a throwaway five-project config in the scratchpad (setup with teardown, chromium after setup, webkit after chromium, next after chromium): the teardown started after webkit ended in both a full and a `--project webkit` run. In a run that does not name its projects, `next` (here: `data-setup-perm-interactive-info`) overlapped webkit; the config comment says to run the project alone, as CI does.
- Listing: `PLAYWRIGHT_WEBKIT=1 npx playwright test -c tests/playwright.config.ts --list --project perm-question-video-webkit` reports `Total: 514 tests in 95 files` (496 of the closure + 18), with 18 lines under `[perm-question-video-webkit]`. Without the variable, `npx playwright test -c tests/playwright.config.ts --list | grep -c perm-question-video-webkit` is 0.
- `.github/workflows/main.yaml`: job `webkit-video` (`name: webkit-video`), before `node-engine-range-negative-control`; no `continue-on-error`, no job-level `if:`; upload `if: always()`. `grep -c "PLAYWRIGHT_WEBKIT=1"` is 1.
- `scripts/assert-video-webkit-wiring.mjs`, three checks: (1) the project is declared once, inside the `PLAYWRIGHT_WEBKIT` conditional, with the spec's `testMatch`, Desktop Safari and the Chromium dependency; (2) a job has a `run:` setting `PLAYWRIGHT_WEBKIT=1` with `--project perm-question-video-webkit`, and that job runs `yarn playwright install --with-deps`, has no `continue-on-error` and no job-level `if:`; (3) `playwright test --list --reporter=json` with `PLAYWRIGHT_WEBKIT` deleted from the child environment declares no such project. `package.json`: `grep -c "assert:video-webkit-wiring"` is 2 (definition, `lint:check` chain).
- `tests/README.md`: opt-in table row, padded to the table's columns (prettier left the other rows unchanged).

### Guard failure proof

- Gate removed (`...(process.env.PLAYWRIGHT_WEBKIT` replaced by `...(true`), exit 1:
  ```
  [ERROR] scripts/assert-video-webkit-wiring.mjs: 'perm-question-video-webkit' is no longer inside a '...(process.env.PLAYWRIGHT_WEBKIT ? [ ... ] : [])' conditional in tests/playwright.config.ts. Without the gate every local run declares a WebKit project, and WebKit cannot be installed in every development environment.
  [ERROR] scripts/assert-video-webkit-wiring.mjs: 'playwright test -c tests/playwright.config.ts --list' declares 'perm-question-video-webkit' with PLAYWRIGHT_WEBKIT unset. Either the gate is gone or the root .env sets PLAYWRIGHT_WEBKIT; a local run must not declare it.
  Video WebKit wiring guard: 2 violation(s).
  ```
- CI step without `PLAYWRIGHT_WEBKIT=1`, exit 1:
  ```
  [ERROR] scripts/assert-video-webkit-wiring.mjs: .github/workflows/main.yaml has no step whose run sets PLAYWRIGHT_WEBKIT=1 and passes '--project perm-question-video-webkit'. The WebKit video tests would then run nowhere, and nothing would report that they did not run.
  Video WebKit wiring guard: 1 violation(s).
  ```
- Both files restored from copies; the guard is back to `0 violation(s)`, exit 0.

## Task 2: Component docs

- The four `@component` docstrings were checked against `Video.type.ts`, `VideoContent` (`packages/app-shared/src/data/customData.type.ts`), `VideoControls.type.ts`, `VideoPlayButton.type.ts` and `VideoLoopToggle.type.ts`: every prop is listed and described as it is; the Video docstring states both sizing modes per D-18 (configured ratio kept, video letterboxed; without one a fitted `min(36rem, 100cqw)` box covered at `alignment`), the waiting loop, `startMode` and the play button. No docstring needed a change.
- `yarn workspace @openvaa/docs generate:docs` (exit 0; link validation passed): new pages for VideoControls, VideoLoopToggle and VideoPlayButton, the Video page regenerated, the table of contents at 147 components. The output directory matches the plan's path.
- `yarn workspace @openvaa/docs build`: exit 0 ("Wrote site to build", gitignored).

## Checks

- `yarn assert:video-webkit-wiring`: 0 violations, exit 0 (and red as above).
- `yarn typecheck:tests`: exit 0.
- `yarn lint:check`: exit 0, the new guard's line among its output.
- `yarn format:check`: all files pass.
- `yarn assert:comment-hygiene`: 0 violations.
- `yarn assert:unit-coverage`: 0 violations.
- `npx vitest run scripts/tests/`: 13 files, 325 passed, 1 skipped; dev-seed's workflow-reading gate tests (ciTypecheckGate, nodeEngineGate, ciDockerImageBuildGate, ciSecretScanFlags, rpcNullabilityGate): 39 passed.

## E2E

No served code, spec or fixture changed, so no targeted run was made. Local test-count deltas against the last full run: 0 for every project; `perm-question-video-webkit` is not declared locally. Its first evidence is the CI run plan 15 reads.

## UI review (approved by the user, 2026-12-14)

The PNGs were extracted from each run's `results.json` (embedded bodies) into an `attachments/` folder per run. The set to review is the newest green run at the current head, `tests/e2e-runs/221-contrast-perm-question-video-2` (head `545a94886`, 496 passed, 0 failed; `perm-question-video` 18 of 18, the same titles as the last full run), which carries all 14 states with findings 1-3 below fixed. Each was opened and checked against its name.

| PNG | Size | State shown | Matches its name |
| --- | --- | --- | --- |
| /home/user/voting-advice-application/tests/e2e-runs/221-contrast-perm-question-video-2/attachments/poster-rejected.png | 1024×576 | q1 poster, play() rejected (not the autoplay policy), round dark play button in a white ring, centred, at full opacity | yes |
| /home/user/voting-advice-application/tests/e2e-runs/221-contrast-perm-question-video-2/attachments/poster-pressed.png | 1024×576 | after pressing that button: main video playing with captions ("Fixture caption") and the control row, each button a dark disc in a white ring (the sound button over the white bar shows as a grey disc); no play button | yes |
| /home/user/voting-advice-application/tests/e2e-runs/221-contrast-perm-question-video-2/attachments/click-mode-poster.png | 1024×576 | `startMode: 'click'`: q1 poster with the centred play button, before the press | yes |
| /home/user/voting-advice-application/tests/e2e-runs/221-contrast-perm-question-video-2/attachments/loop.png | 1024×576 | q3 waiting loop playing (bars-only loop frame), play button centred, pause toggle (dark disc, two bars) bottom-left, not overlapping the button | yes |
| /home/user/voting-advice-application/tests/e2e-runs/221-contrast-perm-question-video-2/attachments/loop-pressed.png | 1024×576 | after the press: main video playing with captions and controls; loop and toggle gone | yes |
| /home/user/voting-advice-application/tests/e2e-runs/221-contrast-perm-question-video-2/attachments/loop-paused.png | 1024×576 | after a reload with the loop paused: the loop element shows the poster, play button centred, toggle bottom-left with a play (resume) icon, its white ring clear against the black bar | yes, finding 2 fixed |
| /home/user/voting-advice-application/tests/e2e-runs/221-contrast-perm-question-video-2/attachments/reduced-motion-poster.png | 1024×576 | reduced motion: poster and play button at full opacity, no loop or toggle | yes, finding 1 fixed |
| /home/user/voting-advice-application/tests/e2e-runs/221-contrast-perm-question-video-2/attachments/save-data-poster.png | 1024×576 | data saving: poster and play button, no loop or toggle | yes |
| /home/user/voting-advice-application/tests/e2e-runs/221-contrast-perm-question-video-2/attachments/waiting-loop-off.png | 1024×576 | `waitingLoop: false`: q3 starts like a video without a loop, playing muted with captions and controls, no play button | yes |
| /home/user/voting-advice-application/tests/e2e-runs/221-contrast-perm-question-video-2/attachments/phone-loop-rejected.png | 390×220 | phone: the loop's play() rejected, poster with the play button | yes |
| /home/user/voting-advice-application/tests/e2e-runs/221-contrast-perm-question-video-2/attachments/fitted-desktop.png | 1280×576 | q5, no configured ratio: full container width, height 576 px = 36rem (the `min(36rem, 100cqw)` cap), the 0.8 clip covered at the centre (cropped top and bottom, no bars), playing muted | yes, finding 3 fixed; see note 4 |
| /home/user/voting-advice-application/tests/e2e-runs/221-contrast-perm-question-video-2/attachments/fitted-phone.png | 390×390 | q5 on a phone: square box (100cqw), the clip covered and cropped, not letterboxed | yes |
| /home/user/voting-advice-application/tests/e2e-runs/221-contrast-perm-question-video-2/attachments/ratio-16x9.png | 1024×576 | q1, configured 16:9 with its 16:9 video: the box keeps 16:9, the video fills it | yes, finding 3 fixed |
| /home/user/voting-advice-application/tests/e2e-runs/221-contrast-perm-question-video-2/attachments/ratio-16x9-letterboxed.png | 1024×576 | q1, configured 16:9 holding the 0.8 clip: the box keeps 16:9, the clip is letterboxed (pillarboxed) at its own shape, not cropped or stretched | yes, see note 5; finding 3 fixed |

Findings fixed before the review (targeted runs green, see below):

1. **Fixed: the poster PNGs caught the play button dimmed.** `reduced-motion-poster` was taken before `load()` settled, with the button still `disabled` at `opacity-50`; a first fix with `toBeEnabled()` alone still caught it mid-way through its 150 ms opacity fade (centre pixel 114 against 102). Every capture that shows the play button (`reduced-motion-poster`, `save-data-poster`, `phone-loop-rejected`, `click-mode-poster`, `poster-rejected`, `loop`, `loop-paused`) now waits for an `expectPlayButtonAtRest()` helper: enabled, then computed opacity 1. All seven centre pixels now read (0, 0, 102). Commits `ee38d4532`, `545a94886` (spec only; added assertions, nothing loosened).
2. **Fixed: the resume toggle vanished over black.** The toggle takes the control row's treatment (below): its white ring shows on the poster's black bar in `loop-paused`. It stays a `Button` of `min-h-touch`/`min-w-touch` (above 24×24 CSS px), keyboard-operable (the spec's Enter/Space checks pass), with a two-tone focus indicator, and sits bottom-left clear of the centred play button. Commit `c7a43a885`.
3. **Fixed: the control row's buttons vanished over light picture areas (WCAG 1.4.11; audit row A36).** The control-row buttons, the play button and the loop toggle share one treatment: a `bg-black/60` disc in a 2px white ring (`ring-2 ring-white`) with a shadow. The ring holds against dark areas and the disc against light ones: over any picture colour the better of the two boundaries is at least 3.45:1 (worst at mid grey, sRGB 138), and the white icon on the disc at least 5.7:1. Black and white are literals, not theme tokens (`neutral` flips to `#ccc` in the dark theme), so both themes draw the controls alike. A pressed button inverts to a white disc with a black icon (before, the pressed state was a white icon on a white disc). Focus adds a black band inside the white ring and a black outline outside it, so the indicator shows over black and over white. In `fitted-desktop` the captions button over the white bar now shows as a grey disc; in `ratio-16x9` the sound button likewise; in `ratio-16x9-letterboxed` every ring shows on the teal bars. Commits `ab180cc09` (control row, play button), `c7a43a885` (loop toggle). The play button's size is unchanged; the ring is a box-shadow and adds no layout size.

Notes for the reviewer (design questions left open; nothing was changed for these):

4. **`fitted-desktop` shows a small buffering spinner** in the top-right corner (dark on the black bar; also in the 221-13 run), captured just after the metadata loaded.
5. **The letterbox bars are the theme's teal**, not black. With D-18 the bars show whenever a configured ratio is wrong, so the reviewer may want a neutral colour.
6. **Play button size.** It is 4.5rem (72 px): about 7% of a 1024 px player's width on desktop, about 18% of the phone player's. In the earlier 320×180 captures of the 221-10..12 runs it looked much larger relative to the player.

Earlier runs, extracted and checked as contact sheets; the same states, superseded by the set above:

- `/home/user/voting-advice-application/tests/e2e-runs/221-deferred-perm-question-video/attachments/` (head `66582671b`): the 14 states before findings 1-3 were fixed, the set the findings were read from.
- `/home/user/voting-advice-application/tests/e2e-runs/221-contrast-perm-question-video/attachments/` (head `c7a43a885`, 496 passed): findings 2 and 3 fixed, finding 1 fixed only with `toBeEnabled()` (`reduced-motion-poster` caught mid-fade).
- `/home/user/voting-advice-application/tests/e2e-runs/221-10-perm-question-video-2/attachments/` (head `467bce634`): `poster-pressed`, `poster-rejected`, `loop`, `loop-pressed`, all 320×180.
- `/home/user/voting-advice-application/tests/e2e-runs/221-11-perm-question-video/attachments/` (head `a71ba080c`): those four plus `click-mode-poster`, 320×180.
- `/home/user/voting-advice-application/tests/e2e-runs/221-12-perm-question-video-3/attachments/` (head `5bf7d455c`): those five plus `loop-paused`, `reduced-motion-poster` (dimmed button as in finding 1), `save-data-poster`, `waiting-loop-off`, `phone-loop-rejected`, 320×180.
- `/home/user/voting-advice-application/tests/e2e-runs/221-13-perm-question-video/attachments/` (head `2cc060b3e`): the same 14 as the reviewed set, at the same sizes; the folder already existed and was rewritten byte-identically.

Targeted runs for the fixes (each green, exit 0, no void marker; test counts and titles identical to the last runs, deltas 0):

| Run dir | Head | Closure | Project tests |
| --- | --- | --- | --- |
| tests/e2e-runs/221-contrast-perm-question-video | `c7a43a885` | 496 passed | perm-question-video 18 |
| tests/e2e-runs/221-contrast-perm-question-video-2 | `545a94886` | 496 passed | perm-question-video 18 |
| tests/e2e-runs/221-contrast-voter-journey | `c7a43a885` | 5 passed | voter-journey 3 |
| tests/e2e-runs/221-contrast-voter-journey-mobile | `545a94886` | 3 passed | voter-journey-mobile 1 |
| tests/e2e-runs/221-contrast-a11y-smoke | `545a94886` | 26 passed | a11y-smoke 24 |

Checks for the fixes: `yarn lint:check`, `yarn format:check`, `yarn workspace @openvaa/frontend check` (0 errors, 0 warnings), `yarn typecheck:tests`, `yarn assert:comment-hygiene` and `yarn test:unit` (27 of 27 turbo tasks; frontend 12595 passed, 33 skipped) all exit 0 at `c7a43a885`; after the two spec commits (which touch no frontend or unit-tested file) `lint:check`, `format:check`, `typecheck:tests` and `assert:comment-hygiene` were rerun, exit 0. No unit row was added: jsdom draws no picture under the controls, so it cannot compute their contrast, and a class assertion would prove nothing; the existing axe rows in `Video.svelte.test.ts` and `VideoLoopToggle.svelte.test.ts` pass (video folder: 316 passed). The contrast proof is the PNG set and the arithmetic above.

The user's reply is not recorded yet. On "approved", the confirmed fitted height `min(36rem, 100cqw)` goes into `221-AUDIT.md` § Decisions and this SUMMARY records the approval. On a change request, the executor makes the change, reruns the affected targeted projects green, regenerates the PNGs and asks again.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Two unit gates over `main.yaml` updated for the new job**
- **Found during:** Task 1
- **Issue:** `scripts/tests/ciJobTimeoutsGate.test.ts` pins `JOB_COUNT = 13`; a fourteenth job would fail it. `scripts/tests/ciStackPortsGate.test.ts` lists the jobs that start a stack.
- **Fix:** `JOB_COUNT = 14`; `webkit-video` added to the stack-starting jobs it expects (the job narrows the ephemeral port range before `supabase start`, as the gate requires).
- **Files modified:** scripts/tests/ciJobTimeoutsGate.test.ts, scripts/tests/ciStackPortsGate.test.ts
- **Commit:** b7bd19db6

**2. [Rule 3 - Blocking] `generate:docs` instead of `generate:component-docs`**
- **Found during:** Task 2
- **Issue:** `generate:component-docs` writes only into the gitignored `apps/docs/scripts/.temp/`; the site's pages are written by `generate:docs`, which also moves the output, regenerates navigation, validates links and formats.
- **Fix:** ran `yarn workspace @openvaa/docs generate:docs`; the only changes were the five video and table-of-contents pages.
- **Commit:** ca18378d5

**3. [Scope] The CI job also copies the Edge Functions' `.env`**
- The plan said to copy the visual-regression job; that job does not copy `apps/supabase/supabase/functions/.env`. `--project perm-question-video-webkit` pulls in the whole perm chain before the video dataset, including `candidate-mail` and `contestant-email-registration`, which call the Edge Functions as they do in `e2e-tests`, so the job copies that step from `e2e-tests` too. Its timeout is `e2e-tests`' 70 minutes rather than the visual job's 10.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register (T-221-14-02 is mitigated by the guard in `lint:check`).

## Self-Check: PASSED

- Files: scripts/assert-video-webkit-wiring.mjs and the three new docs pages exist.
- Commits: b7bd19db6 and ca18378d5 are in the log.
- 14 PNGs extracted under tests/e2e-runs/221-deferred-perm-question-video/attachments/ and opened.
