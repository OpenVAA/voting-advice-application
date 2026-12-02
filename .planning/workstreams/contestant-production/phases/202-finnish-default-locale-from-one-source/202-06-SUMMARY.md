---
phase: 202-finnish-default-locale-from-one-source
plan: 06
subsystem: phase-close
tags: [e2e, todos, hand-off]
requires: ["202-01", "202-02", "202-03", "202-04", "202-05"]
provides:
  - "evidence/202-06-full-run.md (gate, migrations, fast checks; PHASE_E2E=green on waveB-final-full)"
  - "STATE.md carried bullet for Phases 207/210"
  - ".planning/todos/pending/2026-12-02-nuorten-2027-default-locale-fi.md"
affects: [207, 210]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/202-finnish-default-locale-from-one-source/evidence/202-06-full-run.md
    - .planning/workstreams/contestant-production/phases/202-finnish-default-locale-from-one-source/deferred-items.md
    - .planning/todos/pending/2026-12-02-nuorten-2027-default-locale-fi.md
  modified:
    - .planning/todos/completed/2026-05-30-paraglide-baselocale-vs-runtime-default-divergence.md
    - .planning/todos/completed/2026-10-09-175-three-unconnected-default-locales.md
    - .planning/workstreams/contestant-production/STATE.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/environmental-variables/+page.md
decisions:
  - "Downstream hand-off already sent 2026-12-01 (operator decisions § 3); the pending todo is the upstream record"
metrics:
  completed: 2026-12-02
  tasks: 2
---

# Phase 202 Plan 06: Phase close Summary

Gate recorded (`GATE=197-green`, baseline `196-full` 773/773), the tree's eight migrations applied and pgTAP green (67 files / 3072), lint green, one formatting defect of 202-04 fixed; the closing full-suite E2E run is deferred to the orchestrator. Both `resolves_phase: 202` todos are closed with a Phase 202 resolution, and the Finnish production default is carried to Phases 207/210 with a pending downstream todo.

**Status: complete** (deferred E2E made on the merged wave B tree: `tests/e2e-runs/waveB-final-full` (872/872, exit 0, no void marker)) (`PHASE_E2E=deferred`; the phase is not marked complete here).

## Commits

| | Commit |
|---|---|
| fix (Rule 1) | `0199f974f` style(202-04): pad the environment variable table to its widest row |
| Task 1 | `32dd169f4` docs(202-06): phase-close gate and fast checks, full run deferred (also carries the two pure `git mv`s, staged earlier) |
| Task 2 | `83125f88f` docs(202-06): close the two default-locale todos, carry the Finnish default to 207/210 |

## Fast checks

- pgTAP (locked, after `yarn db:reset`; applied = tree, `00008_project_default_locale` incl.): PASS `Files=67, Tests=3072`.
- `TURBO_ENV_MODE=loose yarn lint:check`: rc 0.
- `yarn format:check`: only the pre-existing `quick-start/+page.md` warning after `0199f974f`.
- `yarn test:unit` (locked, root `.env` copied in): every workspace green except 8 frontend tests in 2 identity-provider page files under concurrent load; the frontend suite alone is green (9857 passed) and the two files alone 159/159, with and without `.env`. Not touched by this phase → `deferred-items.md`.

## Count table (for the deferred full run)

| Project | Baseline `196-full` | Delta | Source |
|---|---|---|---|
| `voter-locale-prefix` | new | +3 | 202-02 |
| all others | baseline | +0 | 202-01, 03, 04, 05 |

Phase 202 alone: 776 expected. Log scan expected: 0 lines `but this build's base locale is`; NULL warnings counted.

## Todos and hand-off

- Moved to `.planning/todos/completed/`: `2026-05-30-paraglide-baselocale-vs-runtime-default-divergence.md`, `2026-10-09-175-three-unconnected-default-locales.md` (each `## Resolution (Phase 202)`).
- STATE.md § Carried to later phases: "**Phases 207/210 (staging and production sitting):** `projects.default_locale = 'fi'` … `BOOTSTRAP_DEFAULT_LOCALE=fi` in `infra/envs/nuorten-2027` …".
- Downstream todo: `.planning/todos/pending/2026-12-02-nuorten-2027-default-locale-fi.md` (names `deploy-nuortenvaalikone`); the message to the downstream session was sent 2026-12-01.

## Deviations from Plan

- **[Wave-B rules]** Full run deferred (`PHASE_E2E=deferred`, not `green`); fast checks instead.
- **[Rule 1 - format]** 202-04's `BOOTSTRAP_DEFAULT_LOCALE` docs row was not padded to the table width; fixed with the docs workspace's Prettier.
- **[Rule 3]** No root `.env` in the worktree made dev-seed's integration guard fail; copied the stack's `.env` (git-ignored) and re-ran under the lock.
- The downstream todo records the hand-off as sent (operator ruling § 3) instead of awaiting the operator's copy.

## Self-Check: PASSED

## Wave B close (2026-12-02)

**Status: complete.** `PHASE_E2E=green` on `tests/e2e-runs/waveB-final-full` (872/872, 0 failed, 0 did not run, exit 0, no void marker; reconciled against `196-full` 773 with the summed wave B deltas, +99); `voter-locale-prefix` +3, every other project +0 from this phase. Log scan: 0 lines with `but this build's base locale is`, 0 NULL warnings. Wave B fix commit on this phase's specs: `23f94c48e`. The served `yarn dev` column walk of 202-05 Task 2 was not made and is carried to Phase 206/207 (ROADMAP § Phase 207, "Carried from Phase 202"); red A of 202-02 not made (perm chain, § 5). VALIDATION signed off with that one row carried. Details: `evidence/202-06-full-run.md` § Wave B final full run.
