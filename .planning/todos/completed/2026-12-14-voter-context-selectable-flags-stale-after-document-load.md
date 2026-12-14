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
resolves_phase: 253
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

## Measurement (2026-12-14, plan 253-05, at `04fd7ad3d`): no stale flag found

Nothing went red that names the flags, so no test and no code change were committed.

- **Menu, HEAD (`tests/e2e-runs/253-05-menu-red`, wrapper-exit 0, 8 passed):** a case that loads `/intro` by document, waits for hydration (`waitForNavigationFocusReset`), opens the voter menu and waits for `Select an election` and `Select your constituency` was green. `VoterNav` shows the base dataset's steps after a document load.
- **Intro without its gate, working tree only (`tests/e2e-runs/253-05-intro-ungated`, wrapper-exit 1):** 252-05's intro case and a variant asserting the document-load list ends with `Select your constituency` were both red, and both read only the server render's list.
- **Cause of that red, with temporary logging (`x-253-05-diag-2`, `x-253-05-diag-3`):** the browser logged `#constituenciesSelectable` evaluating `false` on the empty data root, then `true` with two elections (constituency counts 2 and 4) after the root layout's data bump, and the intro page's `$effect` reading `voterCtx.constituenciesSelectable` as `false` and then `true`. The `#version` bump reaches the derived and its consumers. The red came from the cases' one-second settle window: on a document load in the dev server the server-rendered list can stay unchanged for over a second before the page hydrates, so the record was read before hydration. In `x-253-05-diag-2` the logs arrive after the record was read; in `x-253-05-diag-3` the variant, which waits for hydration before settling again, recorded the server list then the full list and passed, while 252-05's case (no hydration wait) was red again with the server list only.
- **Consequence:** the 252 diagnostic (`x-252-05-intro-diag-2`) observed the same pre-hydration window, not a stale derived. The intro gate (`intro/+page.svelte:42`) still earns its place: without it a document load shows the server render's steps, then the data's, which is the flicker 252-05's case forbids. Its comment (the server render has not yet received the elections) is accurate.
- **Suggested disposition:** close as not reproducible at HEAD at the milestone ledger, citing these runs; left pending here because the plan closes the todo only with a red-first case.

## Resolution (phase 253, 2026-12-14): not reproducible

Closed as not reproducible, on 253-05's measurement (above). After a document load of `/intro`, `electionsSelectable` and `constituenciesSelectable` do update when the root layout fills the data root: `#dataRoot` is a getter over `this.#appContext.dataRoot`, not a stored alias, and the `#version` bump reaches both deriveds. The menu case (document load, hydration wait, open the menu, both selection items shown) was green at HEAD (`253-05-menu-red`), so no case was committed. The browser log in `x-253-05-diag-2` shows the deriveds going from `0 false` to `2 true` after hydration; the phase-252 observation was a test settle window read before hydration (`x-253-05-diag-3`: with a hydration wait the ungated variant is green). The intro gate stays: without it a document load shows the server render's list, then the data's. No code changed.
