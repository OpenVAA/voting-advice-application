---
created: 2026-12-14T00:00:00.000Z
updated: 2026-12-15T00:00:00.000Z
title: voter-journey reload under a host sleep — the operator questions left open
area: e2e / harness
severity: minor
source: split from 2026-10-10-voter-journey-category-intro-red-under-load-on-a-cold-server.md by phase 254 plan 02
files:
  - tests/scripts/e2e-run.sh
  - tests/tests/specs/voter/voter-journey.spec.ts
  - apps/frontend/src/lib/contexts/voter/voterContext.svelte.ts
tags: [voter, tests, contexts, harness]
keywords: [e2e, host-sleep, vite-reload, category-selection, void-run]
triage:
  date: 2026-12-14
  package: "e2e"
  app: "voter"
  type: "test"
  size: S
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Operator ruled 2026-12-15: Q1 void on a power-log Sleep, Q2 keep the socket, Q3 persist the category selection, Q4 leave as read. Q1 and Q3 are filed as their own todos."
---

## Where this comes from

[`2026-10-10-voter-journey-category-intro-red-under-load-on-a-cold-server.md`](../completed/2026-10-10-voter-journey-category-intro-red-under-load-on-a-cold-server.md)
(diagnosed in `.planning/debug/voter-journey-category-intro.md`) traced the red to a host sleep transition that
closed the page's Vite socket; the Vite dev client reloaded the page and the voter's category selection, kept as
plain `$state`, came back with every category. Phase 254 plan 02 made five loaded runs on a cold dev server
and found no socket loss and no red (see its section `## Resolution (phase 254, 2026-12-14)` and
`254-02-SUMMARY.md`). The source todo is closed by plan 13; the questions below were its open items and need
the operator's decision.

## Open questions

1. **A closed lid.** No sleep assertion prevents the sleep a closed lid forces, and when that transition
   leaves the CPU running the heartbeat cannot void the run: it is red, with `pmset -g log` naming the cause.
   Two of the three dated socket losses were of this kind. Should such a run be void by a marker of its own
   (a Sleep entry of the power log inside the run window)? That is a change to the void rule.
2. **The dev client's reload.** Serving the suite without Vite's socket would remove the unrequested reload.
   It would not remove the rest of what a sleep transition does to a browser, and it makes the served
   application differ from `yarn dev` once more (option 5 of `.planning/debug/172-closing-run-red-on-slow-host.md`).
   Do it or not?
3. **The selection across a reload — a product question.** A voter who reloads in the middle of the
   questions gets every category back, while the answers, the first-question id and the election scope
   survive. The source says why it is not persisted (`bind:group` through a persisted store dropped writes).
   Should the category selection survive a reload?
4. **Unknown: which end closes the socket** (Chromium's documented handling of a suspend is the reading; it
   was not observed), and whether an idle display sleep alone does it. Worth observing, or left as read?

## Operator rulings (2026-12-15)

1. **A closed lid: void it.** A run whose window contains a Sleep entry of the host's power log is void by a
   marker of its own, exactly as a heartbeat gap is: mechanical, never judgement. This amends the void rule in
   `CLAUDE.md` § E2E Hard Rule. Filed as `2026-12-15-e2e-void-on-power-log-sleep.md`.
2. **The dev client's reload: keep the socket.** The suite keeps being served as `yarn dev` serves it; the
   reload happens only on a host sleep, which ruling 1 voids.
3. **The selection across a reload: persist it.** The voter's category selection survives a reload like the
   answers do, without a `bind:group` through a persisted store. Filed as
   `2026-12-15-persist-voter-category-selection.md`.
4. **Which end closes the socket: left as read.** Rulings 1 and 2 decide what is done either way.

With the rulings recorded and the two actionable items filed, this todo can move to `completed/`.
