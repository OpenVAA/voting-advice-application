# Phase 252 deferred items

## From 252-05: voter context selection flags after a document load (2026-12-14)

At `6af02a29e`, a document load of `/intro` on the `e2e/base` dataset kept the server render's step list after hydration. The list lacked `Select your constituency`, though the root layout's `$effect` had filled the data root. `voterCtx.constituenciesSelectable` (`#constituenciesSelectable = $derived(this.#dataRoot.elections?.some(...))` in `voterContext.svelte.ts`) never turned true in that document. A client-side entry from `/` shows the step. 252-05 gates the intro list on `voterCtx.dataRoot.elections.length > 0`, so the list's first read comes after the data, and the E2E case is green. The derived's staleness itself was not diagnosed.

`VoterNav.svelte` reads the same two flags with no gate. Measure whether its menu shows the empty data root's steps after a document load (evidence: `tests/e2e-runs/x-252-05-intro-diag-2/stdout.log`, the `DIAG-` lines), and if it does, find why the derived misses the data context's `#version` bump on hydration.
