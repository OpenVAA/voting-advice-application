---
phase: 221-video-audit-and-player-rework
plan: 01
subsystem: video
tags: [video, audit, requirements, planning]
requires: []
provides:
  - "221-AUDIT.md: 35 dispositioned findings (A1-A35) with closing plans, Pitfall 5 mapping, decisions, Library decision placeholder"
  - "VIDEO-03 and ROADMAP SC 3 reworded to the configured-ratio and fitted sizing modes"
affects: [221-03, 221-04, 221-05, 221-08, 221-09, 221-10, 221-11, 221-12, 221-13, 221-14, 221-15]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/workstreams/voter-production/phases/221-video-audit-and-player-rework/221-AUDIT.md
  modified:
    - .planning/workstreams/voter-production/REQUIREMENTS.md
    - .planning/workstreams/voter-production/ROADMAP.md
decisions:
  - "Video element strategy: two elements, the decorative loop mounted only in the loop phase (A8)"
  - "Playback phase (idle..ended) kept separate from the buffering status (normal, buffering, error-pending, error)"
  - "Settings video.waitingLoop (default true) and video.startMode autoplay|click (default autoplay); per-video nine-point alignment"
  - "Fitted-mode box height min(36rem, 100cqw) as --video-fittedHeight, confirmed at the 221-14 UI checkpoint"
  - "Loop pause persists in sessionStorage (key video-loopPaused) for the tab session"
  - "VIDEO-03 no-shift guarantee in configured mode qualified to a matching ratio (RESEARCH Pitfall 4)"
metrics:
  duration: ~10 min
  completed: 2026-12-13
  tasks: 2
  files: 3
---

# Phase 221 Plan 01: Video Audit and Requirement Rewording Summary

VIDEO-03 and Phase 221 success criterion 3 now describe two sizing modes: with a configured ratio, the measured ratio replaces it; with none, the box fills its container and the video covers it. `221-AUDIT.md` records 35 dispositioned findings, each checked against the current `Video.svelte` line numbers and tied to its closing plan, along with the design decisions left to Claude's discretion.

## Deviation from CONTEXT (for the user)

CONTEXT (`221-CONTEXT.md` line 13) says:

> "The planner updates VIDEO-03 in REQUIREMENTS.md and success criterion 3 in ROADMAP.md § Phase 221 to say: with a configured ratio, the measured ratio replaces it once loaded; without one, the box fills its container and the video covers it with the configured alignment. In both cases the page does not shift on load."

The new VIDEO-03 wording is:

> "The player sizes itself in one of two modes. With a configured aspect ratio, the box takes that ratio before load and the video's measured ratio replaces it once its metadata has loaded, so the page does not shift on load when the configured ratio matches the video. Without a configured ratio, the box fills its container and the video covers it (object-fit cover) at the configured nine-point alignment, so the box never depends on the video and the page never shifts on load."

**Reason (RESEARCH Pitfall 4):** a box sized before load cannot know that the video's ratio differs from the configured one. When they differ, replacing the configured ratio with the measured one resizes the box after first paint, which is a layout shift. "In both cases the page does not shift" therefore cannot hold in configured mode unless the two ratios match. The fitted mode never shifts.

**Your option:** if a guaranteed no-shift matters more than the video's true shape, drop the measured-ratio replacement and keep the configured ratio at all times. The configured mode then never shifts either, but a wrongly configured ratio letterboxes the video. Plan 221-13 implements whichever you choose; today's wording follows D-09/D-11 (the measured ratio wins).

**Resolved (2026-12-13):** the user chose the configured ratio (D-18 in `221-CONTEXT.md`). With a configured ratio the box keeps it and the video is letterboxed inside (`object-fit: contain`); the measured ratio never resizes the box, so the page never shifts on load in either mode. VIDEO-03 and ROADMAP success criterion 3 were reworded to match, and plans 221-07, 221-13 and 221-14 were revised.

## Baseline precondition

- `ls .planning/workstreams/voter-production/phases/219-*/219-*-SUMMARY.md 2>/dev/null | wc -l` → `0`
- `git log --oneline a91b62b99..HEAD | grep -c "(219-"` → `0`

The precondition held. No Phase 219 plan has landed, so `218-full` (1027) is still the E2E baseline for this phase.

## Tasks

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Reword VIDEO-03 and ROADMAP SC 3 (D-09, D-10, D-11) | 79ae1e267 | REQUIREMENTS.md, ROADMAP.md |
| 2 | Write 221-AUDIT.md | 92e800f80 | 221-AUDIT.md |

## What was done

- **REQUIREMENTS.md:** only the VIDEO-03 sentence changed. The checkbox, the bold id and the traceability row are unchanged.
- **ROADMAP.md:** success criterion 3 in § Phase 221 is reworded, and the phase-list line now reads "sized from the video or its container". Nothing under § Phase 219 was touched.
- **221-AUDIT.md** has five sections:
  - § Scope and evidence, which includes the D-14/D-17 evidence policy.
  - § Findings: 35 rows.
    - 24 `fix-in-221`, each with a closing plan from 221-04 to 221-13.
    - 6 `fix-in-222`.
    - 4 `accepted`, each with a reason: A4, A7, A28, A31.
    - 1 pending for plan 221-05: A30.
    - The table is followed by the Pitfall 5 → A1/A2/A4/A5/A6/A7/A8 mapping.
  - § Decisions: 8 entries.
  - § Library decision: a placeholder for plan 221-05.
  - § Carried to Phase 222.
- **Evidence check:** I re-checked every research evidence line against the current 916-line `Video.svelte`.
  - All held except A12, which moved from `:670-675` to `:673-675`.
  - I made A19's range precise (`:765-836`, the icon row).
  - I added evidence for rows that had none in research: A9 `:720-724`, A16 `:689`, A29 `:714`.

## Deviations from Plan

None in execution. The plan itself anticipated the deliberate narrowing of CONTEXT's no-shift wording, and it is recorded above for the user.

**Requirements left Pending (Rule 1):** the executor's `requirements.mark-complete VIDEO-01 VIDEO-03` step ticked both requirements, and I reverted that change. VIDEO-01 needs every audit row fixed or dispositioned, but the 24 `fix-in-221` rows are open until plan 221-15. VIDEO-03 is reworded only, and plan 221-13 implements it. Both stay `[ ]` / Pending until those plans close them.

## Verification

- `grep -c "fills its container" REQUIREMENTS.md` returns 1, on the `- [ ] **VIDEO-03**:` line. `measured ratio` is present.
- `grep -c "takes its shape from its own metadata" ROADMAP.md` returns 0. SC 3 contains "fills its container" and "does not shift".
- Audit: 35 `| A` rows, and 0 rows without a disposition.
  - 0 accepted rows have an empty reason.
  - `min(36rem, 100cqw)` and `sessionStorage` are both present.
- No E2E run: only planning documents changed, so no served code changed.

## Self-Check: PASSED

- FOUND: 221-AUDIT.md, REQUIREMENTS.md and ROADMAP.md edits
- FOUND: commits 79ae1e267, 92e800f80
