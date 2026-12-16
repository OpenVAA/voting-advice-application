---
tags: [voter, frontend, ui, contexts, bug]
keywords: [intro, cls, data-ready, layout-shift, steps-list]
resolves_phase: 252
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "voter"
  type: "bug"
  type2: "ux"
  size: S
  prod_risk: L
  user_visible: yes
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "adj v2.20:FRONT-02"
  note: "Visible CLS; fix alongside front-page steps list in v2.20"
---

# Intro step list renders an incomplete list for ~½ s on client-side entry

**Captured:** 2026-08-09
**Source:** DEF-133-01 root-cause investigation (`.planning/phases/133-fix-phase-132-code-review-gaps/deferred-items.md`)
**Type:** product / CLS

## Observation

On client-side entry to `/intro` (home → Start), the step `<ol>` renders with the
**wrong number of steps** and then corrects itself. Measured: `<li>` count goes
**4 → 5 at t=529 ms** after the intro CTA becomes visible.

## Mechanism

`apps/frontend/src/routes/(voters)/intro/+page.svelte` builds the list from
`voterCtx.constituenciesSelectable` / `voterCtx.electionsSelectable`:

```ts
#constituenciesSelectable = $derived(this.#dataRoot.elections?.some((e) => !e.singleConstituency));
```

`dataRoot` is populated by a `$effect` in `apps/frontend/src/routes/+layout.svelte`
that runs **after mount**. Until it fires, `dataRoot.elections` is empty, so
`.some(...)` returns `false` and the constituencies step is **omitted**. When the
effect lands, the step appears.

`electionsSelectable` has the mirror-image hazard: `dataRoot.elections?.length !== 1`
is `true` on an empty array, so a single-election VAA renders the elections step
and then removes it.

## Why it matters

The user sees a wrong instruction list, then a visible reflow. It is a genuine
CLS/content-flash defect on the first page that explains the flow to the voter.

## Why it was not fixed with DEF-133-01

DEF-133-01 turned out to be a *test-budget* defect, not this. Fixing this
properly needs a product decision — gate the intro list on data readiness
(skeleton / suspend), or make the pre-hydration state indistinguishable — which
is more than a flake fix should decide.

## Note

Not currently caught by any spec: the E2E flow clicks through the intro CTA at
~20 ms, well before the 529 ms correction, so the suite never observes the flip.

## Resolution (phase 252, 2026-12-14)

252-05, test `37d9873a0`, fix `0e389a69f`. The `<ol data-testid="voter-intro-steps">` in `routes/(voters)/intro/+page.svelte` renders only once `voterCtx.dataRoot.elections.length > 0`, so a server render shows no list and the list renders once, after the data. The fix stays inside the intro page, so v2.20 FRONT-02 can reuse it.

The measured defect differs from the observation: a client-side entry already showed the final list; a document load of `/intro` kept the empty data root's steps after hydration. Red, then green: `the intro step list is shown once, with the same steps on a client-side entry as on a document load` (`cold-entry-dataroot.spec.ts`) red in `tests/e2e-runs/252-05-intro-red` (the document load lacked `Select your constituency`), green in `252-05-intro-green` and `252-05-cold-entry-dataroot`.

Why the voter context's two selectable flags stay stale after a document load was not diagnosed; filed as [[2026-12-14-voter-context-selectable-flags-stale-after-document-load]].
