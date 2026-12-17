# Phase 222: Walk record of the video player

The player of a question video (`Video`, `VideoControls`, `VideoCaptions`, `VideoSettings`) walked by keyboard, by touch, with macOS VoiceOver and on an iPhone. Each finding is fixed at its cause and listed with the commit that fixed it.

| Section | Walked by | Head | Tools |
| ------- | --------- | ---- | ----- |
| Keyboard | Plan 222-12 | 309d3b4a4 (green run 222-12-perm-question-video-3) | Playwright Chromium, `perm-question-video (keyboard and touch walk — unauthenticated)`; CI `webkit-video` runs the same spec in WebKit |
| Touch | Plan 222-12 | 309d3b4a4 (green run 222-12-perm-question-video-3) | Playwright Chromium with `phoneUse(COMMON_PHONE)` (390x844, `hasTouch`, `isMobile`) and a 320x640 viewport |
| macOS VoiceOver | Plan 222-15 | 4e5405535f (green run voiceover-video-20261217-230332, 12 passed, no phrase "Loading" in the five spoken logs) | `yarn test:e2e:voiceover:video`, Guidepup 0.41.0 and the real VoiceOver in Playwright's WebKit 26.6, macOS 26.5.1, Apple M3 Max |
| iPhone | Plan 222-15 | | Operator's iPhone |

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

## iPhone

| # | Where | Do | Expected | Found | Fix (commit) |
| - | ----- | -- | -------- | ----- | ------------ |
