---
phase: 205-candidate-editing-experience
plan: 07
subsystem: docs, tests/README, dev-seed README, todos
tags: [UX-01, UX-02, UX-03, UX-04, docs, phase-close]
requires: [205-01, 205-02, 205-03, 205-04, 205-05, 205-06]
provides:
  - features page bullets and regenerated component pages
  - tests/README perm-candidate-editing link, three project rows, scans paragraph
  - todos moved; evidence/205-07-full-run.md (deferred)
affects: []
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/contestant/components/autosaveStatus/AutosaveStatus/+page.md
    - .planning/workstreams/contestant-production/phases/205-candidate-editing-experience/evidence/205-07-full-run.md
    - .planning/workstreams/contestant-production/phases/205-candidate-editing-experience/deferred-items.md
  modified:
    - apps/docs/src/routes/(content)/about/features/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/input/Input/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/input/parts/SelectMultiplePart/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/input/parts/MultilingualTextPart/+page.md
    - tests/README.md
    - packages/dev-seed/README.md
    - .planning/todos/ (three moved to completed/, one edited in pending/)
decisions:
  - "The closing full-suite run is deferred to the orchestrator's merged-tree run (wave B rules); the evidence file says PHASE_E2E=deferred and holds the expected deltas"
  - "VALIDATION.md sign-off is left for the green full run, as the plan asks"
metrics:
  completed: 2026-12-01
  status: complete (task 2 closing full run made: tests/e2e-runs/waveB-final-full, 872/872)
---

# Phase 205 Plan 07: Docs, todos and the closing run Summary

The features page names the four editing features; the generated component pages of `Input`, `SelectMultiplePart`, `MultilingualTextPart` and the new `AutosaveStatus` (with its index entry) match their docblocks; `tests/README.md` describes the `perm-candidate-editing` link (its place as the last `PERM_CHAIN` entry, before `data-setup-perm-analytics-tracking`), its three projects and its six scan entries, and the nominations link's neighbour sentence names it; `packages/dev-seed/README.md` lists the template. Three todos moved to `completed/`; the autosave-and-date todo keeps only its `DateQuestion` half, with no `resolves_phase`.

## Commits

| Task | Commit | Subject |
|------|--------|---------|
| 1 | 61404fd22 | docs(205-07): document the candidate editing features and close their todos |
| 2 | — | made on the merged wave B tree: `tests/e2e-runs/waveB-final-full` 872/872 |

## Fast verification

- `yarn format:check`: only `apps/docs/src/routes/(content)/developers-guide/quick-start/+page.md` warns, a pre-existing file this phase does not touch (`deferred-items.md` item 1).
- `git diff --stat` of `apps/docs` (vs. the branch base): the features page, the generated index, `Input`'s page, the two input-part pages whose docblocks this phase changed, and the new `AutosaveStatus` page. The generator also rewrote ~45 unrelated pages with formatting drift; those were restored.
- `grep -c "perm-candidate-editing" tests/README.md`: 8; dev-seed README: present. Three todos under `completed/`; the pending one has no `resolves_phase`.
- `yarn test:unit` (root): every workspace green except `@openvaa/dev-seed`'s integration-tier wiring test (environment: no root `.env`; item 2); turbo stopped before the frontend, whose whole suite then ran alone at `61404fd22`: 357 files, 9901 passed, 33 skipped, 0 failed.

## Deferred E2E

The closing full run, as the plan states it, for the orchestrator on the merged wave tree:

```bash
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/205-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/205-full --no-db-reset --no-watch'
```

Expected deltas against `196-full` (773/773 at `94df882d2`): `perm-candidate-editing` +28 (01 +5, 02 +6, 03 +8, 04 +0, 05 +5, 06 +4), `data-setup-perm-candidate-editing` +1, `data-teardown-perm-candidate-editing` +1, `contestant-a11y-scan` +0 with the rewritten reach of `cand-question-unsaved-logout`, every other project +0 — so 773 + 30 for this phase alone, plus the merged siblings' deltas. Afterwards: confirm the e2e/base candidate's stored answers equal the base template's (205-06), write `PHASE_E2E=green` and the reconciliation into `evidence/205-07-full-run.md`, and sign off `205-VALIDATION.md`.

## Deviations from Plan

1. The generator writes `input/parts` pages too (the plan expected it not to); the two parts whose docblocks this phase changed are kept, the rest restored.
2. The ROADMAP's 205-07 line is left unticked: its closing run is the orchestrator's.

## Self-Check: PASSED

## Wave B close (2026-12-02)

**Status: complete.** `PHASE_E2E=green` on `tests/e2e-runs/waveB-final-full` (872/872, 0 failed, 0 did not run, exit 0, no void marker; reconciled against `196-full` 773 with the summed wave B deltas, +99); `perm-candidate-editing` +28, its setup and teardown +1 each, every other project +0. Wave B fix commit on this phase's code: `0f54f56b8` (the every-question page's validity binding). Frontend unit suite on the same tree: 10133 passed, 33 skipped. The perm-chain red-first browser runs are not shown (operator ruling 2026-12-02 § 5). VALIDATION signed off. Details: `evidence/205-07-full-run.md` § Wave B final full run.
