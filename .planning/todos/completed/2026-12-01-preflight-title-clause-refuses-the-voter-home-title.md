---
created: 2026-12-01T00:00:00.000Z
completed: 2026-12-02
status: completed
title: The E2E preflight's title clause refuses the voter home's own title, so a run after an interrupted one aborts
area: tests / E2E harness
severity: major
milestone: current
source: phase 190.1 plan 14 (run tests/e2e-runs/190.1-14-full-20261201T110302Z, wrapper exit 6)
files:
  - tests/tests/support/preflight.ts
  - apps/frontend/src/lib/layouts/main/MainContent.svelte
  - apps/frontend/src/routes/(voters)/+page.svelte
tags: [tests, e2e, preflight, defect]
keywords: [preflight, title-sanity, clause-c, interrupted-run, void-run, teardown, e2e-run]
---

## Problem

On 2026-12-01 a full run (`tests/e2e-runs/190.1-14-full-20261201T110302Z`) aborted at the preflight, exit 6, with
`the served <title> "Election Compass – Election Compass" is not one of the app names in this checkout's message
catalogue`. The server was this checkout's (its module root matched), and it was scoped to the E2E project.

Measured the same day, with a cold dev server scoped to the E2E project on a spare port: 15 of 15 requests to `/` served
the voter home (`data-testid="voter-home"`) with the single title `Election Compass – Election Compass`. That is
`MainContent`'s `{title} – {t('dynamic.appName')}`, where the voter home passes the app name as its title. Svelte 5's SSR
emits one `<title>`, the innermost.

The voter home renders server-side when the E2E project already holds the base dataset at the preflight. That is the
state a run stopped between `data-setup-base` and its teardown leaves behind. Here it was the previous run, made void by
a host sleep after 3 minutes (`190.1-14-full-20261201T105846Z`): 2 elections, 26 questions and 63 nominations were left.
Every earlier run started from an emptied project and passed the clause.

This contradicts CLAUDE.md's statement that clearing the database is not a precondition of a run. After any interrupted
run (a void run, a SIGINT, a crash), the next `--no-db-reset` run cannot start. And the data cannot be cleared through
Playwright, because the global preflight runs before any teardown project.

The cause is not the SvelteKit 3 migration: no title line changed in it. Plan 14 got past it with the wrapper's own
`yarn db:reset` (a run without `--no-db-reset`).

## Solution

Make clause (c) accept the application's own title shapes: a bare `appName`, and `<page title> – <appName>` with
`appName` from the catalogue (the maintenance suffix `<appName> – <maintenance title>` too). It is a sanity check
subordinate to clause (b), and the negative control that clause (b) catches stays as it is. Prove it red first, with a
preflight unit case serving the voter home's title on the old clause, then green. Alternatively, or as well, have the
wrapper run the base teardown before the preflight when a previous run left `test-e2e-base-` rows.

## Closed

Closed by phase 190.1.1 plan 07 (`190.1.1-07-PLAN.md`, decision D-B2). Clause (c) of `tests/tests/support/preflight.ts`
now accepts exactly the application's own title shapes, every name read from this checkout's catalogue: a bare
`appName`, `<page title> – <appName>` with a non-empty page title (`MainContent`, `SingleCardContent`), and
`<appName> – <maintenance title>` (the root layout's `documentTitle` under maintenance), where `appName` is any
locale's `dynamic.appName` and the maintenance title any locale's `maintenance.title`. Clause (b) stays the proof and
its negative control is unchanged.

Unit cases in `tests/tests/utils/preflight.test.ts`: the voter home's `Election Compass – Election Compass` (seen red on
the old clause first, then green), `Questions – Election Compass`, `Election Compass – Under Maintenance`, and the
refusals `Vite + React`, `Home – Election Compas`, ` – Election Compass` and `Valkompass`. Evidence:
`.planning/workstreams/deployment/phases/190.1.1-address-tech-debt/evidence/190.1.1-07-gate-tests.md`. The wrapper
alternative (running the base teardown before the preflight) is not taken. The browser proof is the phase-end full run,
whose global setup runs the preflight.
