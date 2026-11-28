---
phase: 200
slug: accessible-component-patterns-and-scan-coverage
status: draft
nyquist_compliant: true
wave_0_complete: false
created: 2026-11-28
---

# Phase 200 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (jsdom) for frontend components; Vitest (node) for `tests/tests/utils`; Playwright + @axe-core/playwright 4.13 for E2E |
| **Config file** | `apps/frontend/vitest.config.ts`, `tests/vitest.config.ts`, `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace @openvaa/frontend vitest run src/lib/components/tabs src/lib/components/expander src/lib/utils/focusNavigationTarget.test.ts` and `yarn test:unit:tests nonTextContrast` |
| **Targeted E2E command** | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>`. Make one run per project, because the wrapper keeps only its last `--project`. Run `openvaa-stack-up` first |
| **Full suite command** | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch`. This runs only at phase close, after Phase 197 (PERF-05) is green |
| **Estimated runtime** | Quick: about 30 s. One targeted project: about 2-6 min. Full suite: about 42 min on this host (`E2E_SLOW_HOST=1`) |

---

## Sampling Rate

- **After every task commit:** run the component's vitest file. Add `yarn workspace @openvaa/frontend check` (typecheck) when types change.
- **Per plan:** run each new test red first (the negative control), then green, then one targeted green run per affected project after the plan's last code commit. Record each project's test-count deltas and title pins against the last full run.
- **After every plan wave:** targeted runs only. The phase-wide operator ruling forbids full runs inside a phase.
- **Before `/gsd:verify-work`:** the phase's final plan makes one complete full-suite run, which must be green. It is judged against the last full run with the summed deltas.
- **Max feedback latency:** about 30 s for unit tests, about 6 min for one targeted project.

---

## Per-Task Verification Map

Task IDs are assigned. Plans: Wave 1: 200-01 Tabs (A11Y-11), 200-02 Expander (A11Y-12), 200-03 Control edges (A11Y-09; executes after Phase 199's `input/` plans). Wave 2: 200-04 Scan coverage (A11Y-10) + the profile-edge measurement + docs + todos + the phase's full run.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 200-01-01 | 01 | 1 | A11Y-11 | T-200-02 | N/A | unit (jsdom) | `yarn workspace @openvaa/frontend vitest run src/lib/components/tabs` (roles, `aria-selected`, roving tabindex, Arrow/Home/End with wrap, `aria-controls`, `tabPanelAttributes`) | ✅ extend `Tabs.svelte.test.ts` | ⬜ pending |
| 200-01-02 | 01 | 1 | A11Y-11 | T-200-01 | Results subtree not remounted | unit (jsdom) | `yarn workspace @openvaa/frontend vitest run src/lib/utils/focusNavigationTarget.test.ts src/lib/dynamic-components/entityDetails "src/routes/(voters)/(located)/layout.tracking.test.ts"` (focus stays on a tab; control: a focused control outside a tablist still loses focus) | ✅ file, ❌ W0 case (written red first in the task) | ⬜ pending |
| 200-01-03 | 01 | 1 | A11Y-11 | T-200-01 | N/A | E2E keyboard + regression | `--project a11y-smoke` (results tabs and drawer tabs by keyboard; red run `200-01-red` first), then targeted: `voter-journey`, `voter-journey-mobile`, `voter-results-redraw`, `voter-alliance`, `voter-nominations`, `perm-localisation-positive`, `contestant-a11y-scan` | ❌ new tests | ⬜ pending |
| 200-02-01 | 02 | 1 | A11Y-12 | T-200-04, T-200-05 | `type="button"`: an Expander inside a form does not submit it | unit (jsdom) | `yarn workspace @openvaa/frontend vitest run src/lib/components/expander` | ❌ W0 `Expander.svelte.test.ts` (created red first in the task) | ⬜ pending |
| 200-02-02 | 02 | 1 | A11Y-12 | — | N/A | static | `yarn typecheck:tests`, eslint on the fixtures, `yarn assert:comment-hygiene` (fixtures moved to the button) | ✅ | ⬜ pending |
| 200-02-03 | 02 | 1 | A11Y-12 | T-200-06 | N/A | E2E keyboard + regression | `--project contestant-a11y-scan` (Enter/Space on a category expander; red run `200-02-red` first), then targeted: `a11y-smoke`, `voter-journey`, `voter-journey-mobile`, `contestant-journey`, `contestant-entity-selection`, `voter-prefs-tracking`, `contestant-terms-gate-phone`, `perm-interactive-info`, `perm-org-matching`, `perm-show-feedback-survey`, `perm-disable-allow-open`, `perm-organization-editing`, `perm-hide-hero`, `perm-question-video`, `perm-answers-locked`, `perm-contestant-nominations`, `perm-localisation-positive` | ❌ new test | ⬜ pending |
| 200-03-01 | 03 | 1 | A11Y-09 | T-200-07 | Signed-out, read-only reach | E2E computed contrast (red) | `yarn typecheck:tests && yarn test:unit:tests nonTextContrast`; red run `--project contestant-entry-scan` into `200-03-red` (ratios near 1.25 / 1.32 against the borderless row; radio control via a scratch edit). The boundary helper runs inside `locator.evaluate`, which the node unit config cannot host, so its negative control is this red run | ✅ spec, ❌ new tests | ⬜ pending |
| 200-03-02 | 03 | 1 | A11Y-09 | T-200-09 | N/A | E2E computed contrast (green) + regression | `--project contestant-entry-scan`, then targeted: `contestant-a11y-scan`, `a11y-smoke`, `contestant-entry-phone`, `contestant-email-registration`, `contestant-code-registration`, `contestant-password-recovery`, `invitation-landing`, `contestant-journey`, `contestant-entity-selection`, `perm-organization-editing`, `perm-contestant-nominations`, `perm-localisation-positive`, `admin-account-flows`, `admin-access`, `voter-journey` | ✅ | ⬜ pending |
| 200-04-01 | 04 | 2 | A11Y-10, A11Y-09 | T-200-10, T-200-11, T-200-12 | Scans hold the clock and never press Log out or Save, so the shared stored session and base answers are untouched | E2E axe + contrast | `--project contestant-a11y-scan` (unsaved-logout over profile and question, both themes; profile field edge) and `--project perm-unnominated-entities` (`nominated-questions-empty`, both themes); red runs `200-04-red-a11y`, `200-04-red-perm` first | ❌ new entries | ⬜ pending |
| 200-04-02 | 04 | 2 | all | — | N/A | docs | `yarn workspace @openvaa/docs generate:docs && yarn workspace @openvaa/docs validate:links` | ✅ | ⬜ pending |
| 200-04-03 | 04 | 2 | all | T-200-13 | N/A | E2E full suite | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/200-full --no-db-reset --no-watch` (green, judged against the last full run with summed deltas; only after PERF-05 is green) | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

Expected deltas (as planned):
- `a11y-smoke`: +2 (results tabs and drawer tabs keyboard tests, plan 01).
- `contestant-a11y-scan`: +6 (Expander keyboard test, plan 02; four unsaved-logout scans and the profile-edge test, plan 04).
- `contestant-entry-scan`: +3 contrast tests (plan 03).
- `perm-unnominated-entities`: +2 (`nominated-questions-empty` and its dark twin, plan 04; no partial-answers state, which A11Y-10 does not ask for).
- Total +13.
- No test is removed.
- Title pins: `axe accessibility scan — <name>` and `… (dark)`.

---

## Wave 0 Requirements

- [ ] `apps/frontend/src/lib/components/expander/Expander.svelte.test.ts`: new (A11Y-12).
- [ ] A boundary-measuring helper in `tests/tests/utils/nonTextContrast.ts` (A11Y-09). It runs inside `locator.evaluate`, which the node unit config cannot host, so its negative control is the red E2E run of task 200-03-01 rather than a unit case.
- [ ] A tablist carve-out case in `apps/frontend/src/lib/utils/focusNavigationTarget.test.ts` (A11Y-11).

The rest of the infrastructure already exists: Vitest, Playwright, axe-core, `declareScans`/`declareEntryScans` and `measureBorderContrastInSchemes`. Nothing is installed.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| The browser's native `window.confirm` from `PreventNavigation` | A11Y-10 | axe cannot reach a native dialog. Its behaviour is already asserted by `contestant-profile` `leaveThroughMenu` and `save-and-leave.spec.ts`. Record it as a stated limit in the `contestant-a11y.spec.ts` docblock, not as a zero | None in this phase. The keyboard and screen-reader walk is Phase 206 (A11Y-08/A11Y-13) |
| The visual acceptability of the `--color-secondary` control edge (Assumption A4) | A11Y-09 | Aesthetic judgement. The ROADMAP says Operator: none, so this is Claude's discretion unless the planner adds a checkpoint | Carried to Phase 206's manual sitting (the roadmap says Operator: none for this phase, so no checkpoint here) |
| Visual regression baselines (`voter-results-*`, `contestant-preview-*`, forms) | A11Y-09/11 | `visual-regression` is opt-in (`PLAYWRIGHT_VISUAL`) and not in the default run | Recorded as stale in the 200-03 and 200-04 SUMMARYs and carried to Phase 206's sitting |

Every other phase behaviour has automated verification.

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags (`--no-watch` on every E2E run; `vitest run`, never `vitest` watch)
- [ ] Every new test seen red before green (negative control)
- [ ] Feedback latency < 30 s for unit tests
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** planner sign-off 2026-11-28 (execution statuses are filled by task 200-04-03)
