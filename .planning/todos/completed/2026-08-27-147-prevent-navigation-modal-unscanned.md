---
created: 2026-08-27T16:03:00.000Z
title: The PreventNavigation unsaved-changes modal is unscanned on both candidate routes that raise it
area: E2E / a11y
severity: minor
source: Phase 147 (147-SCOUT-INVENTORY.md § 6 "Reachable-but-not-scanned states"; filed by 147-05)
files:
  - tests/tests/specs/a11y/candidate-a11y.spec.ts
tags: [contestant, tests, ui, improvement]
keywords: [a11y, axe, prevent-navigation, modal, unsaved-changes]
resolves_phase: 200
completed: 2026-11-29
resolved: 2026-11-29
---

## The gap

The `PreventNavigation` unsaved-changes modal is raised on **two** of the seven scanned candidate
`(protected)` routes — the profile and the single-question pages — when the user attempts to
navigate away from a dirty form. Phase 147's 14 scans never rendered it: every scan `settle` reaches
its surface and stops, and none dirties a form or attempts a navigation.

Its accessibility state is an unknown, not a zero. Modals are also the state class where a11y
regressions concentrate (focus trap, `aria-modal`, restore-focus-on-dismiss), so a zero on the
underlying page says little about it.

## The lever

**An extra `settle` step**, and nothing more — no dataset change, no identity change, no ordering
change. The scan entry would: reach the route, edit one field, attempt a navigation, wait for the
modal, then scan with the modal open.

This is the cheapest of the six unscanned states to reach *mechanically*; the care needed is in
leaving the page in a state the following scan does not inherit.

## Solution

Add two scan entries (profile-dirty, question-dirty) in both themes, each with a `settle` that
dirties the form and triggers the guard. Assert the modal's own marker as the entry's content
anchor so a modal that fails to appear fails the scan by name rather than silently scanning the
page behind it — the same discipline `assertCandidateReach` applies to authentication.

## Note

Filed alone: actionable without reading any of the other unscanned-state todos.

## Update 2026-10-11 — a third route raises the same confirm; still scanned nowhere (Phase 177 close)

The details step of the nomination editor (`…/nominations/(edit)/details/+page.svelte`) uses `PreventNavigation` and asks before a user leaves with changes that are not saved. In a browser it is the browser's own confirm, outside the page's document, so no axe scan can reach it; the spec asserts the prompt and what staying and leaving do (`leave: leaving with unsaved changes asks first, staying keeps the draft, and Cancel leaves without asking` in `contestant-nominations.spec.ts`). The component is thus raised on three routes and scanned on none. A full page load from that step with a draft meets the browser's `beforeunload` prompt as well; no test does that.

## Resolution

Resolved under A11Y-10 as amended on 2026-11-28 by operator ruling. The prompt `PreventNavigation` raises on the profile, a question page and the nomination details is the browser's own `window.confirm`: it is outside the document, so no axe scan can reach it, and it is recorded as a stated limit in the docblock of `tests/tests/specs/a11y/contestant-a11y.spec.ts`, covered by the behaviour tests (the profile's leave-through-menu test in `perm-organization-editing.spec.ts`, the question page's prompt test in `contestant-entity-selection.spec.ts`, and the `leave:` tests of `perm-contestant-nominations/save-and-leave.spec.ts`). The DOM modal unsaved changes raise is the logout modal in its unsaved-changes state, which consults the same guard registry; it is scanned in both themes over all three routes: `cand-profile-unsaved-logout` and `cand-question-unsaved-logout` in `contestant-a11y-scan`, and `nomination-details-unsaved-logout` in `perm-contestant-nominations`. Each reach holds the page clock still and routes the sign-out request to a failure before the press, so no stored session is signed out. Landed in plan 200-04.
