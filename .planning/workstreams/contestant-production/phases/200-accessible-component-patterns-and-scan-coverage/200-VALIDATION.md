---
phase: 200
slug: accessible-component-patterns-and-scan-coverage
status: draft
nyquist_compliant: false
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

Task IDs are placeholders until the planner assigns them. The plans follow RESEARCH's recommendation. Wave 1: 01 Tabs (A11Y-11), 02 Expander (A11Y-12), 03 Control edges (A11Y-09). Wave 2: 04 Scan coverage (A11Y-10) + the profile-edge measurement + the full run.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 200-01-01 | 01 | 1 | A11Y-11 | — | N/A | unit (jsdom) | `yarn workspace @openvaa/frontend vitest run src/lib/components/tabs` (roles, `aria-selected`, roving tabindex, Arrow/Home/End, `aria-controls`) | ✅ extend `Tabs.svelte.test.ts` | ⬜ pending |
| 200-01-02 | 01 | 1 | A11Y-11 | — | N/A | unit (jsdom) | `yarn workspace @openvaa/frontend vitest run src/lib/utils/focusNavigationTarget.test.ts` (focus stays on a tab inside a tablist; control: a focused control outside one still loses focus) | ✅ file, ❌ W0 case | ⬜ pending |
| 200-01-03 | 01 | 1 | A11Y-11 | — | N/A | E2E keyboard | `--project a11y-smoke` (results tabs: ArrowRight changes the plural, the new tab is focused and `aria-selected`; drawer tabs by keyboard) | ❌ new tests | ⬜ pending |
| 200-01-04 | 01 | 1 | A11Y-11 | — | N/A | E2E regression | targeted: `voter-journey`, `voter-journey-mobile`, `voter-results-redraw`, `voter-alliance`, `perm-localisation-positive`, `contestant-a11y-scan` (preview), plus any other project driving Tabs | ✅ | ⬜ pending |
| 200-02-01 | 02 | 1 | A11Y-12 | — | `type="button"`: an Expander inside a form does not submit it | unit (jsdom) | `yarn workspace @openvaa/frontend vitest run src/lib/components/expander` (a button, `aria-expanded` toggles, `aria-controls` only while open, content absent while collapsed, callbacks) | ❌ W0 `Expander.svelte.test.ts` | ⬜ pending |
| 200-02-02 | 02 | 1 | A11Y-12 | — | N/A | E2E keyboard | `--project contestant-a11y-scan` (category expander) or `--project a11y-smoke` (filter drawer): Enter and Space toggle | ❌ new test | ⬜ pending |
| 200-02-03 | 02 | 1 | A11Y-12 | — | N/A | E2E regression | targeted: every project whose fixtures move from the checkbox to the button: `voter-journey`, `voter-journey-mobile`, `contestant-journey`, `contestant-entity-selection`, `perm-interactive-info`, `perm-org-matching`, `perm-show-feedback-survey`, `perm-disable-allow-open`, `perm-organization-editing`, `perm-hide-hero`, `perm-question-video`, `perm-answers-locked`, `perm-contestant-nominations`, `voter-prefs-tracking`, the project running `contestant-terms-tracking.spec.ts`, `a11y-smoke`, `contestant-a11y-scan` | ✅ | ⬜ pending |
| 200-03-01 | 03 | 1 | A11Y-09 | — | N/A | unit | `yarn test:unit:tests nonTextContrast` (the boundary helper finds the bordered self-or-ancestor; seen failing on a borderless fixture) | ✅ file, ❌ W0 case | ⬜ pending |
| 200-03-02 | 03 | 1 | A11Y-09 | — | N/A | E2E computed contrast | `--project contestant-entry-scan` (email, password and code fields and the register screen controls: at least 3:1 on the shaded page, light and dark; red against the borderless row first) | ✅ spec, ❌ new tests | ⬜ pending |
| 200-03-03 | 03 | 1 | A11Y-09 | — | N/A | E2E regression | targeted: the form-bearing projects (entry, profile, settings, registration, questions) + `contestant-entry-scan`, `contestant-a11y-scan`, `a11y-smoke` | ✅ | ⬜ pending |
| 200-04-01 | 04 | 2 | A11Y-10 | — | Scans never press Log out and hold the clock, so the shared stored session is never signed out | E2E axe | `--project contestant-a11y-scan` (unsaved-changes logout modal over a dirty profile and a dirty question, × 2 themes) | ❌ new entries | ⬜ pending |
| 200-04-02 | 04 | 2 | A11Y-10 | — | N/A | E2E axe | `--project perm-unnominated-entities` (`nominated-questions-empty` questions intro, × 2 themes; optional `nominated-questions-partial`) | ❌ new entry | ⬜ pending |
| 200-04-03 | 04 | 2 | A11Y-09 | — | N/A | E2E computed contrast | `--project contestant-a11y-scan` (profile field edge on the unshaded page, light and dark) | ❌ new test | ⬜ pending |
| 200-04-04 | 04 | 2 | all | — | N/A | E2E full suite | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch` (green, judged against the last full run with summed deltas; after PERF-05 is green) | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

Expected deltas, per RESEARCH:
- `contestant-a11y-scan`: +4 scans, plus the profile-edge test, plus the Expander keyboard test if it is placed there.
- `perm-unnominated-entities`: +2, or +4 with the partial state.
- `contestant-entry-scan`: +N contrast tests.
- `a11y-smoke`: +1 or +2 keyboard tests.
- No test is removed.
- Title pins: `axe accessibility scan — <name>` and `… (dark)`.

---

## Wave 0 Requirements

- [ ] `apps/frontend/src/lib/components/expander/Expander.svelte.test.ts`: new (A11Y-12).
- [ ] A boundary-measuring helper in `tests/tests/utils/nonTextContrast.ts`, with a case in `nonTextContrast.test.ts` (A11Y-09).
- [ ] A tablist carve-out case in `apps/frontend/src/lib/utils/focusNavigationTarget.test.ts` (A11Y-11).

The rest of the infrastructure already exists: Vitest, Playwright, axe-core, `declareScans`/`declareEntryScans` and `measureBorderContrastInSchemes`. Nothing is installed.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| The browser's native `window.confirm` from `PreventNavigation` | A11Y-10 | axe cannot reach a native dialog. Its behaviour is already asserted by `contestant-profile` `leaveThroughMenu` and `save-and-leave.spec.ts`. Record it as a stated limit in the `contestant-a11y.spec.ts` docblock, not as a zero | None in this phase. The keyboard and screen-reader walk is Phase 206 (A11Y-08/A11Y-13) |
| The visual acceptability of the `--color-secondary` control edge (Assumption A4) | A11Y-09 | Aesthetic judgement. The ROADMAP says Operator: none, so this is Claude's discretion unless the planner adds a checkpoint | Optional `checkpoint:human-verify` with before/after screenshots of `/contestant/login/email` and the profile, in light and dark |
| Visual regression baselines (`voter-results-*`, `contestant-preview-*`, forms) | A11Y-09/11 | `visual-regression` is opt-in (`PLAYWRIGHT_VISUAL`) and not in the default run | Regenerate the baselines deliberately, or record that they are stale |

Every other phase behaviour has automated verification.

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags (`--no-watch` on every E2E run; `vitest run`, never `vitest` watch)
- [ ] Every new test seen red before green (negative control)
- [ ] Feedback latency < 30 s for unit tests
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
