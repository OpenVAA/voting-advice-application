---
created: 2026-12-02T12:30:00.000Z
title: Autosave's follow-up save after a running save uses whichever entity is loaded then
area: Contestant App / answers
severity: minor
source: Phase 205 verification (205-VERIFICATION.md, warning 1)
owner: Phase 207 (it owns the autosave write cadence in the load model)
files:
  - apps/frontend/src/lib/contestant/utils/autosave.svelte.ts
  - apps/frontend/src/lib/contexts/contestant/answerStore.svelte.ts
tags: [contestant, contexts, bug]
keywords: [autosave, UX-02, entity, write-queue]
resolves_phase: 207
resolved: 2026-12-06 by 207-03 (348dc5c34 red, 858b527a7 green): answerSaver() binds the entity and draft at stage time; a write queued for a left entity carries the version its last stored write answered
---

When more text is typed while an autosave write is running, the helper saves again once that write
finishes. `save` and `saveAnswers` capture their entity when called, but the follow-up is called after
the running write ends, so it captures whichever entity is loaded at that moment. If the candidate left
the entity in that window, the last edit is not written; it stays in the browser's local draft and
shows on return as an unsaved change needing Save. Nothing is lost, but UX-02's "no extra save step"
does not hold in that window. No test covers it.

Fix: capture the entity (and its draft) when the text is typed, and have the follow-up save target that
entity; add a unit case that leaves the entity during a held write, seen red first. Check file paths
against the tree; the names above are the verifier's reading.
