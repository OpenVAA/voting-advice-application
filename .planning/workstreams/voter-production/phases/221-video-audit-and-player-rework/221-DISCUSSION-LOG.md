# Phase 221: Video Audit and Player Rework - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-13
**Phase:** 221-video-audit-and-player-rework
**Areas discussed:** Waiting loop and autoplay, Play rejection & errors, Sizing & layout, Audit scope & evidence

---

## Waiting loop and autoplay

| Question | Options | Selected |
|---|---|---|
| How is the loop switched on? | Per video + kill switch / Per video only / Project setting only | Per video + kill switch |
| Main video without a loop | Keep muted autoplay / Poster + play button / Make it a setting | Make it a setting |
| On press with a loop | Main from 0, sound on / Main from 0, muted | Main from 0, sound on |
| Stopping the loop (2.2.2) | Visible pause toggle / Play button doubles as stop / You decide | Visible pause toggle |

## Play rejection & errors

| Question | Options | Selected |
|---|---|---|
| What the voter sees | Poster + big play button / + a note | Poster + big play button |
| Where it is reported | Client error relay, filtered / Relay for all rejections / Analytics event | Client error relay, filtered |
| Load-error status | Keep, audit its a11y / Add a retry control | Keep, audit its a11y |

## Sizing & layout

| Question | Options | Selected |
|---|---|---|
| Pre-load space | Configured ratio → poster → 16:9 / Configured ratio → 1:1 | Free text: "1, but if aspect is missing the video will be fitted to available area with a per video overridable alignment option (default center)" |
| Bounds | Keep current clamps / Viewport-relative cap / You decide | Free text: "Should be container query based from now on, with the fitted version preferred" |
| Ratio mismatch | Silent: measured wins / Dev-only warning | Silent: measured wins |
| Clarification: fit model | Fitted box, ratio places controls / Fitted box, then snug to ratio / Describe | Free text: "If ratio is given, use the current behaviour (but container query, not viewport units); without ratio, fitted box with object cover" |
| Alignment values | Nine-point / Vertical only | Nine-point |

## Audit scope & evidence

| Question | Options | Selected |
|---|---|---|
| iOS evidence | WebKit E2E + stubs, device walk later / Real device in this phase | WebKit E2E + stubs, device walk later |
| Library examination | Short recorded rationale / Spike a library | Spike a library |
| Spike library | Vidstack / Vidstack + Plyr / All three | Vidstack |
| Spike criteria (multi) | Feature parity, Captions for 222, Weight & SSR, A11y & iOS | All four |
| Audit form | 221-AUDIT.md, plan 01 / Inline in RESEARCH.md | 221-AUDIT.md, plan 01 |
| #726 playlist | Defer; keep API open / Fold scoped callbacks only | Defer; keep API open |

## Claude's Discretion

- The names and placement of the settings and the alignment field; the final component split; one versus two `<video>` elements; the `preload` policy.

## Deferred Ideas

- Real-iPhone walk → Phase 222. #726 playlist → later. Retry control → not taken.
