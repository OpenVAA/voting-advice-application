---
phase: 201-nomination-editor-integrity
plan: 05
subsystem: e2e
tags: [axe, a11y, phone-width, nomination-editor]
requires: [201-04]
provides: [16 scan entries, 4 phone states, holdNextSave/holdParentOptions/releaseHeldRequests, mainButtonBox]
affects: [201-06, 201-07]
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/201-nomination-editor-integrity/evidence/201-05-scans.md
    - .planning/workstreams/contestant-production/phases/201-nomination-editor-integrity/evidence/201-05-scans-red.patch
    - .planning/workstreams/contestant-production/phases/201-nomination-editor-integrity/evidence/201-05-phone-red.py
  modified:
    - tests/tests/specs/perm/perm-contestant-nominations/scans.spec.ts
    - tests/tests/specs/perm/perm-contestant-nominations/phone.spec.ts
    - tests/tests/fixtures/contestant/contestantNominationEditor.fixture.ts
decisions:
  - "D-201-13: a held save is aborted, a held read let through, both before the describe's restore; the holds live in a page-keyed registry so the after-each's fixture instance releases them"
  - "D-201-14: invalid scanned for the party, removed for the candidate"
  - "D-201-15: the leave prompt stays Phase 200's limit"
  - "The rebuild frame after changed is a stated limit, its loading face covered by nomination-details-loading"
metrics:
  completed: 2026-12-01
---

# Phase 201 Plan 05: scans and phone widths of the editor's unscanned states Summary

Sixteen new `declareScans` entries scan every editor state that no scan covered, in both themes, for 32 new scan tests. Four new phone states are measured at 320 and 390 px, for 8 new tests. Holding the write or the options read in the browser makes the saving and loading states scannable. A held save is always aborted before the restore.

## Tasks

| Task | Commit | Result |
|---|---|---|
| 1 scan entries + hold steps | d0b8639f3, 28d974898 (the two-pickers entry, added at the phase close) | typecheck:tests, eslint, prettier, a11y-scan-wiring clean; red patch in evidence (applies) |
| 2 phone states | ca415bc12 | typecheck, lint clean; phone red script in evidence (dry-run applies) |
| red run / covering green run | deferred | commands and expected counts in the evidence |

## New titles

- Scans: `axe accessibility scan — <name>` and ` (dark)` for: nomination-elections-checked, nomination-elections-from-constituency, nomination-constituencies-several-pickers, nomination-constituencies-group, nomination-constituencies-no-election, nomination-details-empty-group, nomination-details-other-named, nomination-details-required-error, nomination-details-options-error, nomination-details-saving, nomination-details-loading, nomination-constituencies-kept, nomination-details-moved, nomination-details-unlisted-parent, nomination-details-removed-candidate, nomination-details-invalid-organization.
- Phone: the four `phone ${w}:` titles listed in the evidence, at 320 and 390.

## Deviations from Plan

- `expectSaving()` / `expectLoading()` were not added. The existing `expectEditorState('saving' | 'loading')` asserts the same marker.
- The red patch and the phone script are kept in the evidence folder (planning-only paths), not only in the scratchpad, so the orchestrator's merged-tree run can apply them.

## NOT REACHABLE (for 201-06)

None of the plan's list. Stated limits: the rebuild frame after `changed` (its loading face is scanned), and the leave prompt (Phase 200).

## Deferred E2E

- Red run `201-05-red`: expected the 32 new scan titles red on `image-alt`, the existing scan titles green, and the 8 new phone titles red.
- Covering green run `201-05-perm-contestant-nominations`: expected perm-contestant-nominations = 106 + 3 + 7 + 32 + 8 = **156**, including every `states:` (201-04) and `concurrent:` (201-03) title. This run is 201-04's green run too (D-201-21; the hand-over check, recorded, prints no apps/packages commit).
- These entries have not run in a browser. The reaches at most risk of needing test-side adjustment on the first merged run: start-from-constituency addresses (elections-from-constituency, constituencies-group, constituencies-no-election), unlisted-parent (option kinds and hint), and the kept section.
- Status: **complete** (deferred E2E made on the merged wave B tree: `tests/e2e-runs/waveB-final-full` (872/872, exit 0, no void marker)).

## Self-Check: PASSED
