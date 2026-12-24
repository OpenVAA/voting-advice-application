---
phase: 229-milestone-close
plan: 09
subsystem: Preparation of the device walk
tags: [walk, voiceover, safari, dev-seed, CLOSE-02]
requires: [229-07]
provides:
  - "229-WALK.md, the checklist for Kalle"
  - "device-walk-seed.ts: eight named states of the voter app"
affects: [229-10, 229-11]
key-files:
  created:
    - .planning/workstreams/voter-production/phases/229-milestone-close/229-WALK.md
    - tests/tests/utils/deviceWalkStates.ts
    - tests/tests/utils/deviceWalkStates.test.ts
  modified:
    - tests/scripts/device-walk-seed.ts
    - tests/scripts/device-walk-media.sh
decisions: []
metrics:
  completed: 2026-12-23
  tasks: 2
---

# Phase 229 Plan 09: Device Walk Preparation Summary

Kalle can now seed eight named states with one command each and walk them with a 37-row checklist (22 iPhone, 15 Mac) and eight design questions. CLOSE-02 stays open: nobody has made the walk.

## For the orchestrator

- **Hand `229-WALK.md` to Kalle now.** It works only after this branch is pushed: its first step pulls the branch. This plan pushed nothing.
- A product or test change that comes out of the walk reopens CLOSE-01 and owes the affected gates, a new evidence branch and a new full run. Changes that arrive before plan 11's full run starts are folded in before it.

## Commits

| Commit | What |
| --- | --- |
| 8573a9d0bd | test: the states of the walk, red (module missing) |
| 57291ab228 | test: seed the states by name; the media script also copies the page video's captions |
| 56d9be517a | test: the constituency state shows the warning in the results too |
| d3d953e500 | docs: the checklist |

## States

Seen in Chromium at 390 and 1280 px. No page scrolled sideways.

| State | Template | Path | Seen |
| --- | --- | --- | --- |
| front | perm-front-page | `/en` | Logo, poster, three steps, two partner logos, light and dark |
| pages | perm-content-pages | `/en/about` | About image; results video with captions and text version, playing on across tabs |
| video | perm-question-video | `/en/questions` | Player, two sliders in the settings, 200 % captions |
| question | perm-question-weights | `/en/questions` | Importance, tooltip, live results, "Your importance: 2×" |
| ranking | perm-org-matching | `/en/questions` | Live results; the two candidates change places after question 3 |
| elections | perm-missing-nominations | `/en/elections` | Election 2 disabled, "No candidates yet" |
| constituency | perm-small-ports | `/en/constituencies` | The note, the ranking question, the warning in the results |
| research | perm-analytics-tracking | `/en?testCondition=B&trackingId=walk_1` | Both privacy lines; on reload the steps appear once, after the page |

The Admin App rows were seen at 1280 px on the default project with the demo data: colour saved, About image saved and shown on `/en/about`, "Needs confirmation (1)" in light and dark.

## Preparation steps

- **Followed here:** slot check, install, build, `db:start`, `db:reset`, key-name check, media script, seeding, all three server forms (each served the intended project), demo data and import file, closing steps. The iPhone form ran with a stand-in for `ipconfig`; without a Wi-Fi address it stops with a message.
- **Not followed:** fetch, switch and pull; the real `ipconfig`; a stack started on a slot (only its port arithmetic was checked); zsh, which is not installed here (the blocks were parsed and run with bash); anything in Safari, on an iPhone, or with VoiceOver. What VoiceOver should say is derived from Chromium's accessibility tree for the question, ranking and elections states, and from the page text for the others.

## Human items of 229-RESEARCH

| Item | Rows |
| --- | --- |
| H1 Share | M2, M3. iPhone and Android: after deployment |
| H2 Look of front page and heroes | P1, P2, P3, M1. 320 px was judged from screenshots in plan 07 |
| H3 Page video | P4, P5, P6 |
| H4 Content pages group | M13 |
| H5 Player on the iPhone | P7 to P11, P22 |
| H6 Answers and Importance | P12 to P15, M4, M5 |
| H7 Live results | P16 to P20, M6, M7 |
| H8 Disabled election, constituency note | M8, M9 |
| H9 Research lines, switch of settings | M10, M11 |
| H10 Admin kit under branding | M12, M14, M15 |
| H11 Election name | P21 |

## Findings, not fixed

1. **Answer labels split inside words on common phones.** The 7-point scale splits at every width measured from 320 to 480 px, and the ordinary 5-point scale at 360 and 375 px ("SOMEWHA/T"). `wrap-anywhere` in `QuestionChoices.svelte` applies at all widths, the smaller letters only below 360 px. Tried in the page: the smaller letters everywhere mend the 5-point scale at all eight widths from 320 to 430 px, but the 7-point scale only at 430. Decide 1.
2. **Image boxes in the Admin App's branding page ignore the project's colour.** "Add an image" stays blue after another primary colour is saved. Probable cause, from reading: the boxes set `data-theme`, which brings back the built-in palette, while the project's palette is written for the root element only. M12 tells Kalle to expect it; drop that sentence if it is fixed first.
3. **Typo on the privacy page:** "We would like to collected usage data" (`apps/frontend/messages/en/common.json`, line 133).
4. **"Choose another file" is back in the import dialog.** Kalle asked for its removal in the acceptance test of phase 248, and 248-15-SUMMARY records it as removed. On this branch the button is in `ImportDialog.svelte` and in all it needs, and `admin-questions.spec.ts` line 3221 expects it. The other change checked from that request, the red "Needs confirmation" heading with its icon, is there. How the button came back was not traced; other changes of 248-15 may be missing too.

## Gates

- **Run, green on the last code:** `deviceWalkStates` 45 tests, `typecheck:tests`, ESLint and Prettier on `tests/scripts` and `tests/tests/utils`, `assert:comment-hygiene` 0, the checklist's own check.
- **Not run:** E2E and the full unit suite. No app source, spec or fixture changed.

## Deviations from Plan

- The checklist defines a short shell command, `seed`, so that the tables stay readable.
- The constituency state also shows the warning in the results, for Decide 3.
- The media script copies one more caption file, because the first one holds deliberately odd test text.
- Checking the Admin App rows needed `db:reset` and demo data in this container's default project. It was reset again afterwards, so it holds only the seed file's data.

## Self-Check: PASSED

The created files exist, the four commits are in the log, the walk's last state is removed and the stack is running.
