---
phase: 263-analytics-project-stamping
plan: 02
subsystem: analytics
tags: [multi-tenant, analytics, review-lens, e2e]
requires: ["263-01"]
provides:
  - "Criterion anl-envelope in the analytics review lens"
affects: []
tech-stack:
  added: []
  patterns: []
key-files:
  created: []
  modified:
    - .claude/skills/openvaa-review/references/lenses/analytics.md
decisions: []
metrics:
  completed: 2026-12-13
  tasks: "1 of 2 (Task 2 is the orchestrator's)"
  files: 1
---

# Phase 263 Plan 02: Review lens and browser proof Summary (partial)

**Status: partial.** Task 1 is done by the worktree executor. Task 2 (the three targeted E2E runs, the stamped log line and the phase-closing full run in two invocations) is owned by the orchestrator, on the integrated `feat/multi-tenant-foundations` tip, and has not been run. The orchestrator completes this file with the tip sha, the baseline used, the table of the five runs, the title pins and the log-line evidence.

## Task 1: the review lens names the server-set envelope

Commit `da4fc8d42`, `docs: add the server-set envelope criterion to the analytics review lens`.

- `anl-envelope` added after `anl-gates`: envelope members set on the server only; both mappers write `openvaa.app`, `openvaa.project` and `openvaa.host` after the attributes and a new provider's mapper keeps that order; any builder of an `AnalyticsEvent` takes its project and host from `requestStamp`, per request and never stored at module level; the stamp stays out of `events.schema.ts` and `batch.schema.ts`; `critical` when a client value can reach a provider or an event can be queued without the stamp.
- "Where to look" names `apps/frontend/src/lib/server/analytics/` (the relay, `stamp.ts`, `providers/`) and `apps/frontend/src/lib/server/clientErrors/`.
- Every cited file and symbol exists on the tree as plan 263-01 left it.
- The revised automated check passes: one line outside headings holds `anl-envelope`, `stamp.ts` exports `requestStamp`, and the lens names `server/analytics`. `.claude/` is outside prettier's scope, so the file was matched to its existing formatting by hand.

## The reading of success criterion 2

"A client-sent value is overwritten" is proven in two layers by plan 263-01's unit tests. A forged `openvaa.project` / `openvaa.host` from the browser never reaches the queue (as an event attribute the event is dropped; as an envelope member the request is refused with 400), and the mappers overwrite an envelope that carries one. The strict client vocabulary stays.

## Task 2: not run (orchestrator-owned)

No E2E command was run and the stack was not started, stopped or reset from the worktree. Expected from plan 263-01: no file under `tests/` changed, so the test-count delta is 0 for every project and no title pin moves. Unobserved here: the three targeted runs, the stamped page view line in `devserver.log`, and both invocations of the full run.

## Task 2, run by the orchestrator (2026-12-13)

On the integrated tip `363314e97`: full run `tests/e2e-runs/264-full` 1034 passed, 0 failed, 0 did not run; consent-free invocation `264-full-consent-free` 7 passed. Delta for this phase 0. The three separate targeted runs were not made; the full run covers `voter-pageview-only`, `client-error-reporting` and `voter-prefs-tracking`.

Observed in that run's `devserver.log`: 2071 lines carry `"openvaa.project":"00000000-0000-0000-0000-0000000000e2"`, the suite's project. Stamped events were therefore observed, not only unit-tested.

Reading of criterion 2 (orchestrator ruling, for the operator to overrule): the strict client vocabulary stays, so a forged project or host from the browser is dropped before the queue rather than rewritten, and the mappers overwrite an envelope that carries one.
