---
phase: 206-candidate-flow-sign-off-language-fit-and-accessibility
plan: 13
subsystem: planning record, E2E full run
tags: [gap-round, full-run, a11y, i18n, phase-close]
requires:
  - 206-12 (F-01 fixed; covering run 1018/1018)
provides:
  - evidence/206-13-carry.md (F-02/F-03 decisions, C.16–C.20 coverage map)
  - evidence/206-13-full-run.md (206-full 1018/1018, reconciled)
  - phase 206 closed
affects:
  - 207-09 (walks C.16–C.19 and C.20; deploys the HEAD of 206-full)
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-13-carry.md
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-13-full-run.md
    - .planning/todos/pending/2026-12-08-206-dialog-delayed-autofocus-takes-focus-from-a-field-in-use.md
  modified:
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-FINDINGS.md
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-WALK.md
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-VALIDATION.md
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/deferred-items.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-09-PLAN.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1-guide.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-08-full-run.md
    - .planning/workstreams/contestant-production/ROADMAP.md
    - .planning/workstreams/contestant-production/REQUIREMENTS.md
    - .planning/workstreams/contestant-production/STATE.md
    - .planning/todos (five todos, one moved to completed/)
    - apps/docs/src/routes/(content)/developers-guide/** (12 generated pages, formatting only)
decisions:
  - "F-02: C.16–C.19 carried by name to 207-09 beside a local coverage map by test title; no new E2E test"
  - "F-03: C.20 is 207-09 step 10 (Phase 202's column walk), named C.20 there"
  - "A non-pass outcome of C.16–C.19 at 207-09 becomes a pending todo naming A11Y-08; it does not reopen 206"
  - "207-09 deploys the HEAD of 206-full (d8666e2dd), not be0fb64ab"
  - "I18N-11, A11Y-08 complete; I18N-10, A11Y-13 waived (OD-206-10-2, OD-206-10-1), unticked"
metrics:
  duration: ~76 min (17:24Z to 18:40Z, of which the full run 61 min)
  completed: 2026-12-08
  tasks: 3
requirements: [I18N-10, I18N-11, A11Y-08, A11Y-13]
---

# Phase 206 Plan 13: Gap round close Summary

Phase 206 closed on one green full-suite run, `tests/e2e-runs/206-full` 1018/1018 at `d8666e2dd`, reconciled against `207-full` (1017, `perm-candidate-editing` +1 from `656ffd9fa`), with the staging rows C.16–C.20 carried by name to 207-09 and the requirements ticked or waived per the operator ruling.

## Tasks

| Task | Commit | Outcome |
|---|---|---|
| 1. Carry the staging rows, file the dialog-focus item | `4cb1ed04b` | `evidence/206-13-carry.md`: one section per row C.16–C.20 with the tests that pin part of it (project, file:line, exact `--list` title), what they cannot show, and the decision. FINDINGS § Gap round decisions; WALK C.16–C.20 "Carried to 207-09." (5); ROADMAP § Phase 207 "Carried from Phase 206" paragraph and the 202 paragraph no longer offers C.20 to 206; 207-09 gains the truth line, the record sentence and step 3a; the session guide gains § Phase 206's staging rows (C.16–C.19), the `ROW C.1x=` lines and a "Have ready" row. The dialog delayed-autofocus todo filed; `deferred-items.md` points to it. |
| 2. Gates and the full run | `d8666e2dd` (fix), `14bdef289` (record) | `yarn format:check` was red at `1ba2d1c6a` (12 generated docs pages committed unformatted by operator commits); fixed by `prettier --write` in `d8666e2dd`. All gates then green on `d8666e2dd`. Full run once: 1018/1018, wrapper exit 0, no void, restore ok, 61 min. |
| 3. Requirements, todos, validation, 207-09 deploy commit, phase complete | `875494abf` | As the plan says; see below. |

## The full run

- Command: `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up && bash tests/e2e-runs/206-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/206-full --no-db-reset --no-watch'`, then `node tests/scripts/e2e-evidence.mjs tests/e2e-runs/206-full`.
- `tests/e2e-runs/206-full`: total 1018, passed 1018, failed / flaky / skipped / didNotRun 0, wrapper exit 0, no `VOID-host-suspend.txt`, preflight 1/0, `restore: ok`.
- Per-project against `207-full`: `perm-candidate-editing` 36 → 37 (`656ffd9fa`); all other 137 projects equal. Against `209-full-2` (973): +39 `contestant-entry-phone`, +4 `contestant-identity-provider`, +1 `voter-portrait-cache`, +1 `perm-candidate-editing`.
- Titles against `207-full`: 11 removed, 12 added, all attributed (`656ffd9fa` 8 → 9; `e5a3cfca2` one rename in `perm-contestant-nominations`; 206-12 `3f80765d5` two renames in `perm-organization-editing`). Equal to 206-12's covering run's title set.
- `206-run-check.py --green` PASS with `contestant-entry-phone=67`, `contestant-identity-provider=48`, `voter-portrait-cache=1`, `perm-candidate-editing=37`.

## Requirements and todos

- I18N-11 `[x]` Complete; A11Y-08 `[x]` "Complete (C.16–C.19 carried to 207-09)"; I18N-10 `[ ]` "Waived (OD-206-10-2)"; A11Y-13 `[ ]` "Waived (OD-206-10-1)"; each with a note line saying what is not shown.
- Keyboard/screen-reader todo resolved and moved to `completed/` (`resolved: 2026-12-08`). Native-names (fi/sv resolved; da/et/fr/lb open), 179.1 (sv resolved; da open) and 320 px (fi/sv/en resolved, F-01 fixed; da/et/fr/lb open) stay pending with `## Resolved parts`. Browser-suggested passwords stays pending with `## Status` (OD-206-10-1).
- Docs and skills check: `grep -rn 'role="button"\|announced as a button' apps/docs/src .claude/skills tests/README.md` outside the generated pages finds nothing; the components skill says nothing about `Button`'s role; the generated Button page already states the behaviour as built (206-12). No change needed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `yarn format:check` red before the run**
- **Found during:** Task 2 gates
- **Issue:** twelve generated pages under `apps/docs/src/routes/(content)/developers-guide/` committed unformatted by operator commits `159142881`, `de9f601a3`, `d96392bea`, `656ffd9fa`, `63b6c44ad`.
- **Fix:** `prettier --write` on those files; every gate re-run green on the new HEAD before the run.
- **Commit:** `d8666e2dd`

**2. [Rule 1 - Record] `completed_phases` left at 14, not +1**
- The plan said +1 (to 15), but ROADMAP has 14 phases ticked of 16 after this plan; the frontmatter's 14 had overcounted by one before. Set to the true count 14; the body's "Phases Complete" line now reads 14 of 16. `completed_plans` 106 → 107 (total 108 already counted 206-12 and 206-13), percent 99.

**3. Commit content:** the `git mv` of the keyboard/screen-reader todo was staged before Task 2's commit and landed in `14bdef289` (a pure rename); its `resolved:` line and closing paragraph are in `875494abf`. No history rewritten.

**4. STATE by hand:** the SDK state helpers treat phase 207 as current, so STATE.md was edited directly (as the 206-12 executor advised); the 206-12 Decisions line already existed, one 206-13 line added.

## Deferred Issues

None new beyond the filed dialog-focus todo. `deferred-items.md`'s 206-12 entry (46 generated component pages behind their docstrings) stays for a docs plan; this plan's formatting fix touched only formatting of 12 pages.

## Self-Check: PASSED

- FOUND: evidence/206-13-carry.md, evidence/206-13-full-run.md, the dialog-focus todo, the completed keyboard todo
- FOUND commits: 4cb1ed04b, d8666e2dd, 14bdef289, 875494abf
- Task 1, 2 and 3 automated verifies: OK
