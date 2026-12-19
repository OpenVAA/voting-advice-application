---
phase: 218-static-banner-and-settings-driven-top-bar
plan: 02
subsystem: ui
tags: [header, banner, svelte, snippets]
requires:
  - phase: 218-01
    provides: the static Header the banner sits in
provides:
  - "A static `Banner` that renders an `actions` snippet and imports no app context"
  - "`Layout` → `Header` → `Banner` `actions` snippet plumbing; each root layout supplies its app's actions"
  - "`apps/frontend/src/lib/dynamic-components/topBarActions/`: `VoterTopBarActions`, `ContestantTopBarActions`, `AdminTopBarActions` and the shared `VideoTranscriptAction`, `FeedbackAction`, `HelpAction`, `ReturnAction`, `CancelAction`"
key-files:
  created:
    - apps/frontend/src/lib/dynamic-components/topBarActions/ (8 components, ReturnAction.type.ts, index.ts, TopBarActions.svelte.test.ts)
  modified:
    - apps/frontend/src/lib/layouts/main/Banner.svelte
    - apps/frontend/src/lib/layouts/main/Banner.svelte.test.ts
    - apps/frontend/src/lib/layouts/main/Header.svelte
    - apps/frontend/src/lib/layouts/main/Layout.svelte
    - apps/frontend/src/lib/layouts/main/Layout.type.ts
    - apps/frontend/src/routes/(voters)/+layout.svelte
    - apps/frontend/src/routes/contestant/+layout.svelte
    - apps/frontend/src/routes/admin/+layout.svelte
    - apps/frontend/src/routes/admin/layout.svelte.test.ts
    - apps/frontend/src/routes/contestant/layout.svelte.test.ts
key-decisions:
  - "The Banner's logout cases moved into one `TopBarActions.svelte.test.ts` that mounts each app's composition, instead of two files. The voter cases (results disabled until available, feedback and help following their actions, no logout) were added there."
  - "The Admin App's composition has no video toggle (it loads no video), and only the Voter App's has the results link. Before this change, a contestant page that set `results: 'show'` would have shown a disabled link; no page sets it."
requirements-completed: [BAR-01]
completed: 2026-12-13
---

# Phase 218 Plan 02: A static Banner with per-app actions Summary

**`Banner` is static and renders the `actions` snippet each app's root layout supplies. The three apps compose their actions from shared buttons. The test ids, the button order and the E2E contract are unchanged, and all seven targeted projects are green with 0 deltas.**

## Task Commits
1. **Tasks 1 and 2 (action components, static Banner, plumbing)**: `aeee14f43` feat(218-02)

## Deviations
- The contestant layout's unit test needed the same `topBarActions` barrel mock as the admin layout's. Its stand-in `Layout` renders nothing, but importing the real actions pulled in `TimedModal`, whose `svelte/motion` import reads `window.matchMedia`, which jsdom lacks.
- The Banner's static test reads its source through `join(import.meta.dirname, …)`: under vitest, `import.meta.url` is not a `file:` URL.

## Gates
- `yarn workspace @openvaa/frontend test:unit`: 12256 passed, 33 skipped
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings
- ESLint and Prettier clean on every touched file
- `grep -n "getVoterContext\|getContestantContext\|getAdminContext\|appType" Banner.svelte`: empty

## Targeted E2E (each `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/218-02-<p> --no-db-reset --no-watch --project <p>`)
| project | head | result | project count vs 217-full |
|---|---|---|---|
| perm-header-show-help | aeee14f43 | exit 0, 459 passed | 1 = 1 |
| perm-show-feedback-survey | 222746dc9 | exit 0, 456 passed | 6 = 6 |
| voter-journey | 222746dc9 | exit 0, 5 passed | 3 = 3 |
| contestant-journey | 222746dc9 | exit 0, 7 passed | 3 = 3 |
| perm-question-video | 222746dc9 | exit 0, 482 passed | 4 = 4 |
| contestant-a11y-scan | 222746dc9 | exit 0, 55 passed | 45 = 45 |
| admin-access | 222746dc9 | exit 0, 872 passed | 17 = 17 |

No run is void, and none has a failed, flaky or did-not-run test. `222746dc9` adds only `.planning/todos` moves on top of `aeee14f43`. Deltas: 0 tests, 0 title pins.
