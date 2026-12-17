# Phase 222: Walk record of the video player

The player of a question video (`Video`, `VideoControls`, `VideoCaptions`, `VideoSettings`) walked by keyboard, by touch, with macOS VoiceOver and on an iPhone. Each finding is fixed at its cause and listed with the commit that fixed it.

| Section | Walked by | Head | Tools |
| ------- | --------- | ---- | ----- |
| Keyboard | Plan 222-12 | (filled at the plan's close) | Playwright Chromium, `perm-question-video (keyboard and touch walk — unauthenticated)`; CI `webkit-video` runs the same spec in WebKit |
| Touch | Plan 222-12 | (filled at the plan's close) | Playwright Chromium with `phoneUse(COMMON_PHONE)` (390x844, `hasTouch`, `isMobile`) and a 320x640 viewport |
| macOS VoiceOver | Plan 222-15 | | Operator's Mac |
| iPhone | Plan 222-15 | | Operator's iPhone |

## Keyboard

| # | Where | Do | Expected | Found | Fix (commit) |
| - | ----- | -- | -------- | ----- | ------------ |
| K1 | q1, the controls' play/pause button | Let the video autoplay, focus the play/pause button, press Enter | The button is named "Pause" while the video plays, and Enter pauses it | Named "Play" while the video plays, and pressing it never pauses (red run 222-12-perm-question-video-red: no "Pause" button within 15 s in the slider and Tab tests; the trace shows the play icon over a playing video). Cause: `playing` is derived from `!!video && currentTime > 0 && …`; its first read happens before `bind:this` sets the non-reactive `video`, so the read short-circuits, the derived records no dependency and stays `false` | (pending) |
| K2 | q1, the progress bar | Tab to the progress bar and press arrow, Page and Home/End keys | A seekable slider that speaks its value | A `role="progressbar"` div: not focusable, not seekable (A14) | (pending) |

## Touch

| # | Where | Do | Expected | Found | Fix (commit) |
| - | ----- | -- | -------- | ----- | ------------ |
| T1 | q1 at 320x640 | Look at the controls row | Every control on screen, no horizontal scrolling | The fullscreen button lies outside the viewport (viewport ratio 0): the row of eight 44 px buttons is wider than the player | (pending) |
| T2 | q1 on a phone, video playing | Tap the right and the left third of the picture at the height of the caption | The video jumps forward, then back, by cue | No seek: the tap toggles play instead, because the player thinks the video is not playing (the cause of K1) | (pending) |

## macOS VoiceOver

| # | Where | Do | Expected | Found | Fix (commit) |
| - | ----- | -- | -------- | ----- | ------------ |

## iPhone

| # | Where | Do | Expected | Found | Fix (commit) |
| - | ----- | -- | -------- | ----- | ------------ |
