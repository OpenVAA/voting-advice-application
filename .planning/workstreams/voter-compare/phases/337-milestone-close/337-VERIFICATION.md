---
phase: 337-milestone-close
status: passed
---

# Phase 337: Milestone close

- **Full E2E run:** 1,463 of 1,463 passed on 2026-12-30 (1.9 h, 3 workers, no traces: `GITHUB_ACTIONS=true E2E_SLOW_HOST=1`, `--workers 3`). The source tree is the one of the pull request's head; only `.planning/` changed after it.
- **Unit tests, `lint:check`, `svelte-check`:** pass on the same tree.
- **Pull request:** #1041, draft, to `akita-ship-wip`.

## Found by the full runs and fixed

- The clip that hides a column before it slides in lay over the header too, so a focus outline check failed there. It is now below the header alone.
- A choice in an entity's opinions was not described by the name of who picked it. It now is, in display mode as in answer mode.
- `infra/scripts/posthog-read.sh` lacked the two new sensitive events, `entity_bookmark` and `question_pin`.
- Three tests held the old markup or a modal drawer at desktop width. The consent prompt over a column has its own test.

## Not tried

Safari, Firefox, a screen reader, right-to-left text.
