---
created: 2026-12-14
title: "The voter context's electionsSelectable and constituenciesSelectable do not update after a document load"
area: frontend
severity: medium
source: "Phase 252, plan 252-05 deferred item (intro step list)"
files:
  - apps/frontend/src/lib/contexts/voter/voterContext.svelte.ts
  - apps/frontend/src/lib/dynamic-components/navigation/voter/VoterNav.svelte
  - apps/frontend/src/routes/(voters)/intro/+page.svelte
resolves_phase: null
tags: [voter, frontend, svelte5, reactivity, bug]
keywords: [constituencies-selectable, elections-selectable, data-root, version, hydration, read-alias, document-load]
triage:
  date: 2026-12-14
  package: "frontend"
  app: "voter"
  type: "bug"
  size: S
  prod_risk: M
  user_visible: yes
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Suspect the dataRoot read-alias trap; VoterNav reads the flags ungated"
---

# The voter context's two selectable flags stay stale after a document load

## Problem

At `6af02a29e`, a document load of `/intro` on the `e2e/base` dataset kept the server render's step list after hydration: the list lacked `Select your constituency`, although the root layout's `$effect` had filled the data root. `voterCtx.constituenciesSelectable` (`#constituenciesSelectable = $derived(this.#dataRoot.elections?.some(...))` in `voterContext.svelte.ts`) never turned true in that document, and `electionsSelectable` stayed at the empty data root's `true`. A client-side entry from `/` shows the right step list.

252-05 (`0e389a69f`) gated the intro list on `voterCtx.dataRoot.elections.length > 0`, so that list's first read comes after the data; the flags themselves were not fixed.

## Where else it shows

`VoterNav.svelte` reads the same two flags with no gate. Measure whether its menu shows the empty data root's steps after a document load (diagnostic evidence: `tests/e2e-runs/x-252-05-intro-diag-2/stdout.log`, the `DIAG-` lines).

## Suspected cause

The derived reads `this.#dataRoot`, an alias of the data context's identity-stable `dataRoot`. That is the read-alias trap of CLAUDE.md § Context Destructuring Rule: the reference does not change when the data context's `#version` bumps, so the derived is not notified. Read `ctx.dataRoot.<prop>` through the data context inside the derived, prove it with an E2E case that loads `/intro` (and the nav menu) by document, red first, and then consider dropping the intro page's gate.

## Code review WR-05 (2026-12-14)

The phase 252 code review (`252-REVIEW.md` WR-05) raised this as a warning and left it here, not fixed.

**Reviewer's evidence:** the intro gate (`apps/frontend/src/routes/(voters)/intro/+page.svelte:42`) fixes the intro page by ordering, not by tracking: it delays the list's first read of `voterCtx.constituenciesSelectable` until after the data. `VoterNav.svelte:57-60` and the results page read the same two derived values (`voterContext.svelte.ts:126-130`) with no gate, so the step menu can still show the empty data root's steps after a document load. The comment at the intro page's line 41 gives a reason (the server render has no elections) that does not explain why the derived stayed stale on the client.

**Reviewer's suggested fix:** diagnose why `#constituenciesSelectable` / `#electionsSelectable` do not re-run on the data root's version bump, and make them read a tracked version (for example `this.#dataRoot.elections` through an accessor that reads `#version`). Then drop the intro gate, or keep it with an accurate comment. Add the `VoterNav` document-load case to the E2E project (`cold-entry-dataroot`).
