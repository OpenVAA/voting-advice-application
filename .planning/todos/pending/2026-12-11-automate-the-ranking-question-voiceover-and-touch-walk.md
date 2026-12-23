---
created: 2026-12-11
title: Automate the ranking question's VoiceOver and touch walk
area: testing
severity: minor
tags: [frontend, accessibility, screen-reader, touch, e2e, ranking]
keywords: [preference-order, ranking-input, voiceover, input-05, touch, drag, aria-live]
source: "v2.19 milestone audit; operator ruling 2026-12-11 (Phase 216, INPUT-05 SC4)"
requirements: [INPUT-05]
files:
  - .planning/milestones/v2.19-phases/216-ranking-questions-end-to-end-seed-data-specs-sign-off-and-do/216-VOICEOVER-WALK.md
  - .planning/milestones/v2.19-phases/216-ranking-questions-end-to-end-seed-data-specs-sign-off-and-do/216-VERIFICATION.md
  - .planning/milestones/v2.19-MILESTONE-AUDIT.md
  - apps/frontend/src/lib/components/ranking
  - tests/tests/specs
triage:
  date: 2026-12-13
  package: "frontend"
  app: "voter"
  type: "a11y"
  type2: "test"
  size: M
  prod_risk: M
  user_visible: yes
  needs_decision: yes
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "INPUT-05 half deferred from Phase 216; automation of a screen-reader walk is partial at best"
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
---

# Automate the ranking question's VoiceOver and touch walk

## Problem

INPUT-05 (v2.19, workstream `preference-order`) asks that the ranking input be accessible: axe-clean, localised,
and usable with a screen reader and by touch. The axe half (route-level scans in light and dark) and the locale half
(29 keys in seven locales) were met in Phase 216. The screen-reader and touch half was scripted for a person in
`216-VOICEOVER-WALK.md` (15 macOS Safari + VoiceOver steps M1–M15, 8 iOS Safari + VoiceOver steps I1–I8, 6 touch
steps T1–T6) and never walked.

**Operator ruling 2026-12-11:** Phase 216 is closed with the walk deferred to a follow-up that automates it.
INPUT-05 stays unchecked in the archived requirements (`.planning/milestones/v2.19-REQUIREMENTS.md`) and is marked partial; the milestone audit records it as
accepted, operator-deferred debt (`216-VERIFICATION.md` `operator_ruling`, `overrides_applied: 1`).

## Solution

Turn each step of `216-VOICEOVER-WALK.md` into an automated assertion wherever a machine can observe what the step
expects, and keep a short manual residue only for what cannot be observed.

- **Speech and focus (M1–M15, I1–I8):** most expected outcomes are the accessible name, role and description of a
  control, the text of the input's live region after an action, and where focus lands. Playwright's accessibility
  snapshot (`toMatchAriaSnapshot`), `getByRole` names and `document.activeElement` checks cover these on both apps'
  question pages, the voter drawer's comparison table and the info/preview lists, on the base dataset's
  `Base opinion 9 — Ranking` and `[qu-info-ranking]`. Evaluate driving a real screen reader in CI (for example
  Guidepup with VoiceOver on a macOS runner) for the announcements' actual speech; record the verdict either way.
- **Touch (T1–T6):** Playwright's mobile device emulation with `hasTouch` and touch-event dispatch covers the drag
  handle, scroll-not-drag outside the handle, tap-to-rank, the drag ghost inside a dialog, and the 320 px reflow.
  Rotation can be approximated by a viewport change mid-ranking.
- Each new assertion is seen red under a local mutation of the behaviour it pins, as the Phase 216 axe scans were.
- Whatever remains manual is listed with its reason. When every step is automated or ruled N/A, INPUT-05 may be
  checked in `.planning/milestones/v2.19-REQUIREMENTS.md` by the operator.
