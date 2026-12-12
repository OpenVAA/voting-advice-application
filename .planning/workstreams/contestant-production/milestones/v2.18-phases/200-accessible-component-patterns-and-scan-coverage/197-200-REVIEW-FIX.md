---
phase: 197-200 (workstream contestant-production)
fixed_at: 2026-11-29T16:55:00Z
review_path: .planning/workstreams/contestant-production/phases/200-accessible-component-patterns-and-scan-coverage/197-200-REVIEW.md
iteration: 1
findings_in_scope: 7
fixed: 5
skipped: 2
status: partial
---

# Phases 197-200: Code Review Fix Report

**Fixed at:** 2026-11-29T16:55:00Z
**Source review:** `.planning/workstreams/contestant-production/phases/200-accessible-component-patterns-and-scan-coverage/197-200-REVIEW.md`
**Iteration:** 1
**Branch:** `feat/v2.18-contestant-production`, from `51c6f3411`

**Summary:**
- Findings in scope: 7 (WR-01 to WR-07; the operator chose to fix all seven warnings)
- Fixed: 5 (WR-02, WR-03, WR-04, WR-05, WR-07)
- Skipped: 2 (WR-01 and WR-06). Each was checked against the code and turned out to be wrong, so neither was changed.
- Info findings IN-01 to IN-08 were not fixed. Each one is filed as a todo under `.planning/todos/pending/2026-11-29-*.md`, all in commit `893c297a3`.

## Fixed Issues

### WR-02: `getOverride` renders a missing plural or number argument as "0", and returns argument-free templates unformatted

**Files modified:** `apps/frontend/src/lib/i18n/overrides.ts`, `apps/frontend/src/lib/i18n/tests/overrides.test.ts`
**Commit:** `6098fe7f5`
**Applied fix:**
- Number, plural and selectordinal elements (ICU types 2 and 6) now join date and time in a `REQUIRED_TYPES` set. When one of those arguments is missing or null, the override returns `undefined`, and `t()` falls back to the compiled message.
- A plain argument or a select argument that is missing still renders as an empty string.
- An override without arguments now goes through `format.format()`, so `It''s` resolves to `It's`.
- The TSDoc now states the contract the code keeps.
- The earlier test "formats a plural with its count omitted" was replaced. New tests cover a missing plural, selectordinal and number, a name used both plainly and as a plural, and ICU quoting without arguments. Four of the tests fail against the code before the fix.

### WR-03: The entity layout's keep-last-good fallback can show the previous entity's data, and logs from inside `$derived`

**Files modified:** `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+layout.svelte`, `.../layout.svelte.test.ts`
**Commit:** `fc5c50f88`
**Status:** fixed: requires human verification (this is a logic fix)
**Applied fix:**
- Refreshes are now counted per entity id, in a plain `Map`.
- The fallback applies only when three things hold: the last resolved data's `entity.id` equals `page.params.entityId` (read from `$app/state`), and a refresh of that entity is in flight.
- The derivation now returns `{ validity, keptOver }`. A `$derived` primitive `keptOver` drives an `$effect` that logs, so the log runs once per kept failure and not on every re-derivation.
- Two new tests fail before the fix:
  - another entity's failed read that arrives while a refresh is in flight shows the read-failure view;
  - a kept failure handed over twice is logged once.
- The test file mocks `$app/state` with reactive params.

### WR-04: Load docs made stale by the new entity refresh

**Files modified:** `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/+layout.ts`, `apps/frontend/src/lib/contestant/utils/entityDependency.ts`, `apps/frontend/src/routes/contestant/README.md`
**Commit:** `f1a4bfb8d`
**Applied fix:**
- The editor guard's doc now says that it reruns whenever the entity load reruns, which happens after every navigation inside the entity, and that its redirect can therefore fire between two steps.
- The doc for the `entityDependency.ts` key now says "every load below it that awaits `parent()`".
- The routes README made the same "runs once per entry" claim for the `(nominated)` load. It was corrected too.

### WR-05: The `Expander` `edgeToEdge` prop is unused and applies the class three times, nested

**Files modified:** `apps/frontend/src/lib/components/expander/Expander.svelte`, `Expander.type.ts`, `Expander.svelte.test.ts`, `apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/expander/Expander/+page.md`
**Commit:** `ae8be3aa9`
**Applied fix:**
- The prop, its derived class, its docstring line, its type and its test are removed.
- One test now pins that a caller's class reaches the wrapper alone. Another test, which fails before the fix, pins that `edgeToEdge` adds no class.
- The generated doc was regenerated with `yarn workspace @openvaa/docs generate:docs`. The only change in it is the removed line.

### WR-07: The unsaved-changes logout scans can let the deadline cookie expire on the browser's real clock

**Files modified:** `tests/tests/specs/a11y/contestant-a11y.spec.ts`
**Commit:** `834ebfa14`
**Status:** fixed: E2E-only, not yet run. Docker is down, and the orchestrator's full run is the proof.
**Applied fix:**
- Both scans now open the modal through a spec-local step, `openUnsavedLogoutModal`, which does the following:
  1. holds the clock still;
  2. fails the sign-out request;
  3. presses Log out and waits for the dialog;
  4. asserts that the count's two cookies were written (`expectLogoutDeadlineSet`);
  5. removes `logout-pending` and `logout-deadline` with `context.clearCookies({ name })`;
  6. asserts that both are gone, then makes the existing modal and no-sign-out assertions.
- With no pending id stored, `logoutDeadlineState` is `'none'`, and `logoutDeadlineHandle` never signs out, however long the scan takes.
- No timeout was raised and no retry was added. The step lives in the spec because no other spec uses it.

## Skipped Issues

### WR-01: Expander `read-more` and `question` titles lost their zero horizontal padding

**File:** `apps/frontend/src/lib/components/expander/Expander.svelte:104-113,122`
**Reason:** The finding is wrong.
- The review tested the merge with the stock `twMerge`. The component calls `cn` from `apps/frontend/src/lib/utils/components.ts`, which uses `extendTailwindMerge` with `SPACING_WORD_NAMES` (`md` included) added to the theme's spacing scale.
- That merge dedupes `px-md` against `px-0`. The same string gives `... py-16 text-center cursor-pointer px-0 text-primary` with the repo config and keeps both classes with the stock one.
- Mounting the component confirms this. The `read-more` and `question` buttons render `px-0` with no `px-md`, and their content blocks render `p-md px-0`.
- No consumer passes a `titleClass` with horizontal padding.
- Nothing was changed.

**Original issue:** The base title class's `px-md` was said to beat the variant's `px-0` in the cascade, because tailwind-merge did not recognise `md`.

### WR-06: Every tab panel is a tab stop, including the results list panel

**File:** `apps/frontend/src/lib/components/tabs/tabPanel.ts:15`
**Reason:** The finding is wrong against the guidance it cites.
- The APG tabs pattern (w3c/aria-practices, `tabs-pattern.html`) says: "When the tabpanel does not contain any focusable elements **or the first element with content is not focusable**, the tabpanel should set tabindex="0"". Its keyboard section says Tab moves "to the tabpanel unless the first element containing meaningful content inside the tabpanel is focusable".
- In every current panel, the first element with content is not focusable:
  - the results list panel starts with the `<h3>` "N candidates shown" heading;
  - the drawer's info panel starts with info text;
  - the opinions panel starts with a question heading;
  - the children panel starts with an `<h3>` count.
- So `tabindex="0"` is what APG prescribes for all of them.
- Nothing was changed. The a11y-smoke expectations are unaffected.

**Original issue:** `tabPanelAttributes` always returns `tabindex: 0`, which was said to add an extra tab stop before the results cards.

---

## Gates

- Whole frontend unit suite (`npx svelte-kit sync && TURBO_ENV_MODE=loose yarn test:unit`): 9721 passed, 33 skipped, 0 failed.
- `TURBO_ENV_MODE=loose yarn lint:check`: exit 0.
- `yarn assert:comment-hygiene`: 0 violations.
- `yarn workspace @openvaa/frontend check` (svelte-check `--fail-on-warnings`): 0 errors, 0 warnings.
- `yarn typecheck:tests`: exit 0.
- `yarn workspace @openvaa/docs validate:links`: 0 findings.
- Grep for the removed `edgeToEdge` and `edgetoedge-x` on the Expander in unit tests and E2E fixtures: only the Expander's own test has them.

## E2E projects touched (no E2E was run)

- **`contestant-a11y-scan`:** WR-07 changes the spec. WR-05 changes the Expander that `cand-questions` and the expander keyboard test drive.
- **The Contestant App projects that render the entity layout or its loads** (WR-03 and WR-04): `contestant-journey`, `contestant-entity-selection`, `cold-entry-dataroot-contestant`, `perm-contestant-nominations`, `perm-unnominated-entities`, `perm-organization-editing` and `perm-answers-locked`.
- **Projects that render an Expander** (WR-05; the change removes an unused prop, so the DOM is the same for every consumer): `voter-journey`, `voter-journey-mobile`, `a11y-smoke`, `voter-dark-mode`, `perm-interactive-info` and `visual-regression`.
- **WR-02** changes runtime translation overrides. No E2E spec sets an override.

_Fixed: 2026-11-29T16:55:00Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
