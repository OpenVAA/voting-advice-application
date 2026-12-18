# Phase 222: Walk record of the video player

The player of a question video (`Video`, `VideoControls`, `VideoCaptions`, `VideoSettings`) walked by keyboard, by touch, with macOS VoiceOver and on an iPhone. Each finding is fixed at its cause and listed with the commit that fixed it.

| Section | Walked by | Head | Tools |
| ------- | --------- | ---- | ----- |
| Keyboard | Plan 222-12 | 309d3b4a4 (green run 222-12-perm-question-video-3) | Playwright Chromium, `perm-question-video (keyboard and touch walk — unauthenticated)`; CI `webkit-video` runs the same spec in WebKit |
| Touch | Plan 222-12 | 309d3b4a4 (green run 222-12-perm-question-video-3) | Playwright Chromium with `phoneUse(COMMON_PHONE)` (390x844, `hasTouch`, `isMobile`) and a 320x640 viewport |
| macOS VoiceOver | Plan 222-15 | 4e5405535f (green run voiceover-video-20261217-230332, 12 passed, no phrase "Loading" in the five spoken logs) | `yarn test:e2e:voiceover:video`, Guidepup 0.41.0 and the real VoiceOver in Playwright's WebKit 26.6, macOS 26.5.1, Apple M3 Max |
| iPhone | Plan 222-15 | 85c3871da6 (operator, 2026-12-18; rows I1-I4 fixed and re-proved in 222-full-6, 222-15-wk-iphone-4 and CI run 50254231058) | Operator's iPhone, served by a dev server on the Mac's hotspot address |

## Keyboard

| # | Where | Do | Expected | Found | Fix (commit) |
| - | ----- | -- | -------- | ----- | ------------ |
| K1 | q1, the controls' play/pause button | Let the video autoplay, focus the play/pause button, press Enter | The button is named "Pause" while the video plays, and Enter pauses it | Named "Play" while the video plays, and pressing it never pauses (red run 222-12-perm-question-video-red: no "Pause" button within 15 s in the slider and Tab tests; the trace shows the play icon over a playing video). Cause: `playing` is derived from `!!video && currentTime > 0 && …`; its first read happens before `bind:this` sets the non-reactive `video`, so the read short-circuits, the derived records no dependency and stays `false` | 15fda0ff9 (red unit tests a74accfd0) |
| K2 | q1, the progress bar | Tab to the progress bar and press arrow, Page and Home/End keys | A seekable slider that speaks its value | A `role="progressbar"` div: not focusable, not seekable (A14) | f3aeeb40c, a0db7d03b (the slider's hit area on the app's pixel spacing scale) |
| K3 | q1, paused, the seek slider | End, Home, ArrowRight, ArrowLeft, PageUp | The video moves to the end, 0, 5 s, 0, 0.8 s and stays paused; the value reads "0:00 of 0:08" after Home | Every seek landed at 0 in the test browser (green attempt 222-12-perm-question-video-2). Cause: the test fixture served clips as a plain 200 without byte ranges, so Chromium kept `seekable` at [0, 0]; a production storage server answers ranges. Not a player defect | 309d3b4a4 (fixture serves byte ranges) |
| K4 | q1, paused | Tab from the first control through the row | Every button and the slider in visual order, none skipped | No finding (after K1 and K2) | no finding |

## Touch

| # | Where | Do | Expected | Found | Fix (commit) |
| - | ----- | -- | -------- | ----- | ------------ |
| T1 | q1 at 320x640 | Look at the controls row | Every control on screen, no horizontal scrolling | The fullscreen button lies outside the viewport (viewport ratio 0): the row of eight touch-size buttons is wider than the player | 395b3ca99, a0db7d03b (2.25rem buttons in a player narrower than 30rem) |
| T2 | q1 on a phone, video playing | Tap the right and the left third of the picture at the height of the caption | The video jumps forward, then back, by cue | No seek: the tap toggles play instead, because the player thinks the video is not playing (the cause of K1); after that fix the seeks still landed at 0 in the test browser (K3) | 15fda0ff9, 309d3b4a4 |
| T3 | q1 on a phone | Tap the settings button, tap the 150% size option, close | The dialog opens, the option is chosen, the drawn caption grows to 150% | No finding | no finding |
| T4 | q1 on a phone, video playing | Tap the drawn caption itself | The middle tap zone under the caption layer toggles play | No finding: the layer is `pointer-events-none`, and the bottom caption stays above the button row, also with the taller slider (a0db7d03b dropped the row's bottom padding) | no finding |

## macOS VoiceOver

| # | Where | Do | Expected | Found | Fix (commit) |
| - | ----- | -- | -------- | ----- | ------------ |
| V1 | q1, WebKit on macOS | Open the question (run voiceover-video-20261217-211822, 54fffea40) | The video plays | The player shows its error panel. The test clips `*.webm` were VP9 Profile 1 (RGB), which WebKit on macOS loads but never plays; a test-media fault, not the player's. Re-encoded clips play in headless WebKit and Chromium | 9a74938f5a |
| V2 | q1, before the player is reached | The same run, and voiceover-video-20261217-224130 (d009a95978): 4 of the 5 walk tests fail in each | VoiceOver moves into the page and Tab reaches the controls | Second run: VoiceOver stays the frontmost application after Guidepup's item chooser and takes every Tab press (confirmed on the real page: with the browser brought to the front, Tab reaches the controls), and the caption test looks for Play or Pause after the 8 s clip has ended, when the button reads Replay. Both are faults of the walk, not the player. The first run's failures came earlier, in the item chooser and on the home page, and did not recur; their cause is not established | 4107411760 (12 passed in voiceover-video-20261217-225811) |
| V3 | q1, video playing | Move the VoiceOver cursor past the controls (voiceover-video-20261217-225811) | Only what is on screen is spoken | VoiceOver speaks "Loading…" although nothing loads: the idle spinner was only transparent | 1d8d1d3513 (red-first unit test) |
| V4 | q1 and q5 | The five walk tests (voiceover-video-20261217-225811) | Controls, slider value, settings groups, focus return, transcript and the `noSpeech` description are spoken; drawn captions are not | As expected | no finding |
| V5 | q1, the settings dialog after the iPhone redesign (I4) | The five walk tests again, by the operator (voiceover-video-20261218-123358, head 7f67583bf8, 12 passed, wrapper exit 0) | The two sliders spoken with their label, value and role; the thumbnail groups as radio groups | As expected: "Normal Playback speed slider", "100% Caption size slider", "White on black selected radio button, 1 of 3 Caption colour group", "Semi-transparent selected radio button, 2 of 3 Caption background group" | no finding |

## iPhone

| # | Where | Do | Expected | Found | Fix (commit) |
| - | ----- | -- | -------- | ----- | ------------ |
| I1 | `/en`, q1 | Look at the control buttons | Each icon centred in its round button | Every icon sat right of centre (operator's screenshot). Measured in WebKit at an iPhone 15 viewport: 6px right in each 36px button; `Button`'s icon variant packs the icon at the start | a2f2a39b74 (centred; E2E test "phone: each control's icon sits at the centre of its round button", red evidence the 6px probe) |
| I2 | `/en`, q1, captions at 200 % | Watch the captions with the controls showing | Captions never cover the controls | A large caption painted over the control buttons: the captions were the only layer with a stacking order | a2f2a39b74 (controls drawn over the captions, operator's ruling: no guidance names a winner once captions have risen above the controls) |
| I3 | `/en`, q1 | Both English cues at once | — | Operator asked whether both cues should show together, and in that order. By design: the fixture's hostile cue has `line:0` (the top stack, 3.1rem from the top) and the first cue is at the bottom; at 200 % on a phone-sized picture the three-line top cue grows down to meet the bottom one | none (answered) |
| I4 | Video settings | Use the dialog | — | Operator's design changes: playback speed first, as a stepped slider; caption size as a stepped slider; colour and background as square rounded-sm thumbnails side by side | e6c9da57f4 |

Every other row of B3 (1-14) passed as expected (operator, 2026-12-18).

## CI evidence and the closing runs (plan 222-16)

Evidence heads are single commits on `origin/main` holding the feature head's tree without `.planning/`, pushed to `ci-evidence/222-webkit-video-<n>`. Each CI finding was reproduced or measured before it was fixed.

| # | Run (evidence branch, head) | Job | Found | Cause | Fix (commit) |
| - | --------------------------- | --- | ----- | ----- | ------------ |
| C1 | 50164087957 (`-2`, 4e5405535f) | secret-scan | One unverified Postgres finding at `apps/supabase/scripts/databaseUrl.test.ts:25` | A placeholder `DATABASE_URL` on `db.example.test`, from the base | 10c0e603c8 (exact-path exclusion with a measured note) |
| C2 | 50164087957 | frontend-and-shared-module-validation | `yarn format:check` fails on the docs workflows page | The CI jobs table from the base, not formatted by the docs workspace's Prettier | 10c0e603c8 |
| C3 | 50164087957 | e2e-visual | voter results desktop and mobile, contestant preview desktop: page heights differ | (a) At 1280 px the whole app laid out in a 616 px column: the video wrapper became a query container, so the layout root inside the centred app wrapper lost its width. (b) The base's ScoreGauge wraps category names instead of truncating them (7ddf345a0a, CMP-7), which the baselines predate | (a) cb403b66e8; (b) 70dd1bcfa9 re-baselines the two voter results PNGs from run 50178132095's Linux actuals (the container script has the slot-1 ports hard-coded; nothing regenerated on the Mac) |
| C4 | 50164087957 | webkit-video | autoplay-policy test: a client error "Importing a module script failed." | Leaving a page before it hydrates cancels its module loads; WebKit rejects each just after `beforeunload` (measured in the Linux Playwright image) | f4e2718562 (the reporter drops what the window raises for 1 s after `beforeunload`) |
| C5 | 50164087957 | webkit-video | 2x caption test: the checkpoint met a video at its end | Linux WebKit can hold `play()`'s promise and the `playing` event until the media ends while playback runs (bare `<video>`, MP4 and both WebM encodings) | fa17da71b2 (the helpers follow `currentTime`) |
| C6 | 50164087957, 50178132095 | webkit-video | phone touch test: a side tap seeks nothing | (a) After a seek Linux WebKit keeps `readyState` at 2 while playing, so the player never counted the video as playing; (b) the test tapped within ~250 ms of a restart, while the player's bound time was still 0 (macOS WebKit run 222-16-wk-2) | (a) 4613b9f34f (advancing time counts as playing); (b) 16b4ab4f73 (the tap waits for Pause) |
| C7 | 50164087957 | e2e-tests | admin-access cold entry still showed Loading after 5 s | CI's parallel workers | cfbe029f29 (slow-page timeout) |
| C8 | 50178132095, 50185695488, 50186586545 | frontend-and-shared-module-validation | The WebKit wiring guard's listing failed | Four test files built the admin client at module load or in a describe body; it throws without `SUPABASE_URL`, and the validation job has no root `.env` | d7baf8b9a1, c15b3e1729 (the guard prints the cause), e9f4685634 (clients made when the tests run) |
| C9 | 50188649690 (`-7`, 16b4ab4f73) | frontend-and-shared-module-validation | Four dev-seed unit tests fail without `SUPABASE_URL` | The tests relied on the root `.env`; the first run whose dev-seed tests were not a turbo cache hit | 8f07d2a4c3 |
| C10 | 50196224329 (`-8`, 8f07d2a4c3) | frontend-and-shared-module-validation | Uncaught `ReferenceError: document is not defined` in the frontend unit run | A modal's initial-focus timer was never cleared, so a modal unmounted while open read `document` after the test's DOM was gone | bd08a67b58 |
| C11 | 50198126732 (`-9`, bd08a67b58) | frontend-and-shared-module-validation | The account-access client's three unit tests fail without `SUPABASE_URL` | The test relied on the root `.env` | 1bd307f307 |
| C12 | 50202738145 (`-10`, 1bd307f307) | frontend-and-shared-module-validation | One case of `scripts/tests/hostedSettingsParityGate.test.ts` timed out at 5 s | Its cases run the guard in a subprocess with a 15 s budget under vitest's 5 s default; the file took 16.5 s in CI, 1.2 s locally | 9cfc9be9e3 |
| C13 | 50204461026 (`-11`, 9cfc9be9e3) | webkit-video | phone touch test: the central tap never paused the video | The tap landed just after the back jump, while the player counted the video as not playing (Linux WebKit's ready state stays 2 until time is seen to advance) and showed Play, so the tap took the Play action. The player acted as it displayed; the test raced it | daea6e89ea (the central tap waits for Pause, like the side taps) |
| C14 | 50249050368 (`-13`, e6c9da57f4, after the iPhone fixes and the sub-match gauge grid bff7b251e8) | e2e-visual; frontend-and-shared-module-validation | voter results desktop and mobile differ; the comment-hygiene guard rejects StepSlider's lone `@component` line | The gauge grid changes the results page's layout, as intended; the doc comment's first line was empty | 85c3871da6 (re-baselined from that run's Linux actuals), c080741846 |

Runs 50188649690 (`-7`), 50196224329 (`-8`), 50198126732 (`-9`) and 50202738145 (`-10`) were green in every job but validation, each failing on the next finding above, and 50204461026 (`-11`) in every job but webkit-video (C13); their e2e-tests jobs each passed 1110.

**Closing evidence run after the iPhone fixes: 50254231058 (`ci-evidence/222-webkit-video-14`, evidence commit 5d07f4af0e, the tree of 85c3871da6 without `.planning/`) concluded `success` in all twelve jobs:** webkit-video 594 passed (31.6 min), e2e-tests 1111 passed (39.2 min) plus the consent-free analytics run's 7.

**Closing evidence run: 50210216491 (`ci-evidence/222-webkit-video-12`, evidence commit de66f8daa1, the tree of daea6e89ea without `.planning/`) concluded `success` in all twelve jobs:** webkit-video 592 passed (31.0 min), e2e-tests 1110 passed (56.8 min; the job used 62 of its 70 minutes) plus the consent-free analytics run's 7, e2e-visual, validation, secret-scan and the rest.

| Local run | Head | Result |
| --------- | ---- | ------ |
| 222-16-visual-probe | 4e5405535f | visual-regression red 4/8 (reproduces C3 on the Mac) |
| 222-16-visual-fix | 10c0e603c8 | visual-regression red 4/8: full width back, wrapped labels remain (C3b) |
| 222-full-2 | 10c0e603c8 | 1110 passed, not void |
| 222-16-wk-phone | d7baf8b9a1 | not evidence: `Video.svelte` was edited during the run and Vite swapped it in 7 s before its one failure |
| 222-16-wk-2 | 4613b9f34f | perm-question-video-webkit (macOS WebKit) 1 failed / 591 passed: C6b |
| 222-16-wk-3 | 16b4ab4f73 | perm-question-video-webkit (macOS WebKit) 592 passed |
| 222-full-3 | 16b4ab4f73 | 1110 passed, not void |
| 222-full-4 | bd08a67b58 | 1110 passed, not void; the final head 1bd307f307 changes only a vitest unit file no Playwright project loads |
| 222-16-wk-4 | daea6e89ea | perm-question-video-webkit (macOS WebKit) 592 passed |
| 222-full-5 | daea6e89ea | 1110 passed (30.4 min), not void, stack restore ok |
| 222-full-6 | e6c9da57f4 (the iPhone fixes) | 1111 passed (32.3 min), not void, stack restore ok; +1 is the new icon-centring test |
| 222-15-wk-iphone | 85c3871da6 | perm-question-video-webkit (macOS WebKit) 2 failed / 592 passed |
| 222-15-wk-iphone-2 | 85c3871da6 | 2 failed / 592 passed, other tests |
| 222-15-wk-iphone-3 | 85c3871da6 (phone dev server stopped) | 1 failed / 593 passed |
| 222-15-wk-iphone-4 | 88ed88e421 (the walk waits for hydration) | perm-question-video-webkit (macOS WebKit) 594 passed, not void |

W1, the macOS WebKit failures of 222-15-wk-iphone to -3: in each, the walk's first press of a question's Next button left the page where it was. The traces show the category start link loading the question as a new document about 100 ms before the press; the server-rendered Next button does nothing until the page hydrates, and the walk pressed it first. The phone's dev server and the turbo watcher's rescans were ruled out: the failure recurred with the dev server stopped, and the green run 222-15-wk-iphone-4 logged as many rescans (300) as the red ones (270-310). Fixed in the spec: `walkToQuestion` and the visibility walk wait for the post-navigation focus reset before their first Next press.

