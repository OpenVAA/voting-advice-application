---
phase: 201-nomination-editor-integrity
plan: 06
subsystem: e2e
tags: [a11y, i18n, phone-width, ui-contract]
requires: [201-05]
provides: [locales.spec.ts, keys attribute tests, Phase 206 carry paragraph text]
affects: [206]
key-files:
  created:
    - tests/tests/specs/perm/perm-contestant-nominations/locales.spec.ts
    - .planning/workstreams/contestant-production/phases/201-nomination-editor-integrity/evidence/201-06-reads.md
    - .planning/workstreams/contestant-production/phases/201-nomination-editor-integrity/evidence/201-06-red.py
  modified:
    - tests/tests/specs/perm/perm-contestant-nominations/keyboard-focus.spec.ts
    - tests/tests/fixtures/contestant/contestantNominationEditor.fixture.ts
    - tests/tests/fixtures/contestant/contestantNominationsPage.fixture.ts
    - tests/tests/fixtures/contestant/contestantEntityHomePage.fixture.ts
decisions:
  - "D-201-16: one locales test per non-English locale"
  - "D-201-17: row 8 is an operator ruling, carried"
  - "D-201-18: the pre-registration page no longer exists; only the voter election page, carried"
  - "D-201-19 superseded by the wave-B rules: the ROADMAP Phase 206 paragraph is handed to the orchestrator, not written here"
  - "D-201-22: rows 4 and 5 split; the keyboard-alone walk and the pointer half carried by name"
metrics:
  completed: 2026-12-01
---

# Phase 201 Plan 06: the UI-contract reads, as browser assertions or named carries Summary

Six `locales:` tests measure the editor and the nominations view at 320 px in da, et, fi, fr, lb and sv: no horizontal scroll, and no heading, paragraph, legend, label or list item clipped. Two `keys:` tests assert the accessibility attributes the UI contract named: the parent group's accessible name with its Required word, hints as option descriptions, Keep described by the removed status line, the live message region, and the role `list` of the home's tasks, the view's nominations and the cards. Every read no browser can make is carried by name to Phase 206.

## Tasks

| Task | Commit | Result |
|---|---|---|
| 1 locales + attribute tests | d1524fa03 | typecheck:tests, eslint, prettier, a11y-scan-wiring clean; red script in evidence (applies) |
| 2 carry + green run | evidence only | carry paragraph prepared; green run deferred |

## Deviations from Plan

- **ROADMAP.md not edited.** The wave-B rules ("In ROADMAP.md tick only your own phase's plan lines") override D-201-19, so the "Carried from Phase 201" paragraph is in the evidence and below for the orchestrator to insert into Phase 206's section.
- **Row 11 carried** (`CARRY: row 11`, reason in the evidence) rather than tested.

## Carried to Phase 206

**Carried from Phase 201** (201-06 SUMMARY § Carried to Phase 206): what a screen reader announces, in English, for the nomination editor's parent group, for Remove and Keep, for the details step's message region and for the editor as a whole (reads rows 4-7); the keyboard-alone walk of row 4 (define a nomination, choose Other and type a name, remove a nomination and keep it again, and press the main button with a card unfinished, each completed with the keyboard alone), for the keyboard walk; the pointer half of row 5 (where focus is after a parent is chosen with the pointer, and that the chosen row's fill can be told from the others in light and dark); the operator's one ruling on `role="status"` for the constituency step's "no election here" sentence and the election step's hint, which has none (row 8); the home's task list, the nominations view's list and the details step's cards under VoiceOver in Safari (row 9); whether a `Button` with an `href` should be announced as a button, for every such Button (row 10); the voter's election page with an election name longer than a phone is wide at 320 px (row 11, carried: see 201-06 evidence); the nominations view's seventh state (no facts in the page data), unreachable because a layout above shows an error view in its place, and the transient rebuild frame after a `changed` refusal, whose loading face alone is scanned, both as stated limits; and the wording of the `changed` message where the election or constituency step shows it after a forwarded refusal ("They are shown here as they are now"). Rows 12 and 13 (visual baselines, native review) are already Phase 206's.

## Deferred E2E

- Red run `201-06-red` (script in the evidence): all 6 `locales:` tests and both new `keys:` tests expected red.
- Green run `201-06-perm-contestant-nominations`: expected perm-contestant-nominations **164** (106 + 3 + 7 + 40 + 8).
- New titles: the six `locales: the editor and the nominations view fit 320 px in <da|et|fi|fr|lb|sv>`, and the two `keys:` titles in the evidence.
- These have not run in a browser. Two assumptions carry the most risk: a non-English locale other than fi shows the list election's English name as its fallback (used as the card reference), and the shared `expectNothingClipped` heuristic. A real-tree red in a locale is a finding to fix in the owning component, as the plan says.
- Status: **complete** (deferred E2E made on the merged wave B tree: `tests/e2e-runs/waveB-final-full` (872/872, exit 0, no void marker)).

## Self-Check: PASSED
