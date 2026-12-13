---
created: 2026-12-11
title: "A press of the confirm page's Continue before hydration can spend the link and leave the browser on the page"
area: auth
severity: minor
tags: [queued-v2.19, auth, confirm-page, hydration, progressive-enhancement, e2e]
keywords: [auth-confirm, use-enhance, native-post, router-start, invitation-landing]
source: "Phase 210 plan 07 full runs 210-full-2 and 210-full-4 (invitation-landing.spec.ts:104), decision 210-07-C"
files:
  - apps/frontend/src/routes/auth/confirm/+page.svelte
  - tests/tests/fixtures/contestant/authConfirmPage.fixture.ts
milestone: v2.19
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "multiple"
  type: "bug"
  size: S
  prod_risk: M
  user_visible: yes
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Seen under heavy load in E2E; disable button until hydrated or handle no-JS flow"
---

# A press of Continue before hydration can strand the user on the confirm page

## Problem

The confirm page's Continue posts a form with `use:enhance`. Pressed before the page has hydrated, the browser
posts it itself: the action verifies the link and answers 303, and the browser follows the redirect chain. In the
trace of `tests/e2e-runs/210-full-4` the router's start in the still-open document then cancelled that chain
(`GET /admin/contestants` never answered) and the browser stayed on `/auth/confirm`, with the link already spent.
Seen twice under a host load average above 20; diagnosed from the trace, not reproduced in isolation. The E2E
fixture now waits for hydration before it presses (`c9e7db150`), so the suite no longer exercises the early press.

## What to do

Reproduce with a slowed client (a delayed `nodes/*.js`) and a press right after the page is shown. If it strands
the browser, choose a fix that keeps the form's no-script path: for example a landing the router's start does not
cancel, or a page that, opened with a spent link and a session, sends the user on to their app.

## Queued for v2.19 (operator, 2026-12-12)

Queued for milestone v2.19, the first production release of Akita, from the v2.18 close (`v2.18-MILESTONE-AUDIT.md`).
