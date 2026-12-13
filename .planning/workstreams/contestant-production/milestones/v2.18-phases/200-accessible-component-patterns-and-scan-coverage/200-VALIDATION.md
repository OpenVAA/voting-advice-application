---
phase: 200
slug: accessible-component-patterns-and-scan-coverage
status: complete
nyquist_compliant: true
wave_0_complete: true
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
| **Targeted E2E command** | `flock "$HOME/.openvaa-e2e.lock" tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>`. Make one run per project, because the wrapper keeps only its last `--project`. Run `flock "$HOME/.openvaa-e2e.lock" openvaa-stack-up` first. Every red step's temporary checkout or scratch edit, its run and its restore (`trap … EXIT`) go inside one locked `bash -c` |
| **Full suite command** | `flock "$HOME/.openvaa-e2e.lock" tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch`. This runs only at phase close, after Phase 197 (PERF-05) is green |
| **Estimated runtime** | Quick: about 30 s. One targeted project: about 2-6 min. Full suite: about 42 min on this host (`E2E_SLOW_HOST=1`) |

---

## Sampling Rate

- **After every task commit:** run the component's vitest file. Add `yarn workspace @openvaa/frontend check` (typecheck) when types change.
- **Per plan:** run each new test red first (the negative control), then green, then one targeted green run per affected project after the plan's last code commit. Record each project's test-count deltas and title pins against the last full run.
- **After every plan wave:** targeted runs only. The phase-wide operator ruling forbids full runs inside a phase.
- **Before `/gsd:verify-work`:** the phase's final plan makes one complete full-suite run, which must be green. It is judged against the last full run with the summed deltas.
- **Tree-state rule:** a green run (targeted or full) counts only if, at its start, `git status --porcelain -- apps packages tests` prints nothing and no plan of this or a sibling phase has an open red window (red-first tests committed, fix not yet committed). Otherwise it is not counted and is made again under a new run dir.
- **Planning-id gate (every plan):** `git diff "$PLAN_BASE"..HEAD -- apps tests | grep -E '^\+' | grep -v '^+++' | grep -E 'Phase [0-9]|D-[0-9A-Z]|CR-[0-9]|A11Y-[0-9]|DISC-[0-9]|\.planning/|(^|[^0-9A-Fa-f-])[0-9]{3}(\.[0-9]+)?-[0-9]{2}([^0-9]|$)'` prints nothing.
- **Max feedback latency:** about 30 s for unit tests, about 6 min for one targeted project.

---

## Per-Task Verification Map

Task IDs are assigned. Plans: Wave 1: 200-01 Tabs (A11Y-11), 200-02 Expander (A11Y-12; the component and its fixture migration land in one commit), 200-03 Control edges (A11Y-09; its Task 1 pre-flight stops it unless 199-02 and 199-03 have landed). Wave 2: 200-04 Scan coverage (A11Y-10 as amended 2026-11-28; its Task 1 pre-flight requires 199-01 and 199-03 commits in `git log HEAD`) + the profile-edge measurement + docs + todos + the phase's full run.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 200-01-01 | 01 | 1 | A11Y-11 | T-200-02 | N/A | unit (jsdom) | `yarn workspace @openvaa/frontend vitest run src/lib/components/tabs` (roles, `aria-selected`, roving tabindex, Arrow/Home/End with wrap, `aria-controls`, `tabPanelAttributes`) | ✅ extend `Tabs.svelte.test.ts` | ✅ green (200-01-SUMMARY) |
| 200-01-02 | 01 | 1 | A11Y-11 | T-200-01 | Results subtree not remounted | unit (jsdom) | `yarn workspace @openvaa/frontend vitest run src/lib/utils/focusNavigationTarget.test.ts src/lib/dynamic-components/entityDetails "src/routes/(voters)/(located)/layout.tracking.test.ts"` (focus stays on a tab; control: a focused control outside a tablist still loses focus) | ✅ file, ❌ W0 case (written red first in the task) | ✅ green (200-01-SUMMARY) |
| 200-01-03 | 01 | 1 | A11Y-11 | T-200-01 | N/A | E2E keyboard + regression | `--project a11y-smoke` (results tabs and drawer tabs by keyboard; red run `200-01-red` first), then the derived targeted set (fixture/tab grep + `playwright test --list`), at least: `voter-journey`, `voter-journey-mobile`, `voter-results-redraw`, `voter-alliance`, `voter-nominations`, `perm-localisation-positive`, `contestant-a11y-scan`, `perm-disable-allow-open`, `contestant-journey`, `perm-organization-editing`, `perm-org-matching`, `perm-show-feedback-survey`, `voter-prefs-tracking`, `analytics-consent-free` | ❌ new tests | ✅ green (200-01-SUMMARY) |
| 200-02-01 | 02 | 1 | A11Y-12 | T-200-04, T-200-05 | `type="button"`: an Expander inside a form does not submit it | unit (jsdom) | `yarn workspace @openvaa/frontend vitest run src/lib/components/expander` | ❌ W0 `Expander.svelte.test.ts` (created red first in the task) | ✅ green (200-02-SUMMARY) |
| 200-02-02 | 02 | 1 | A11Y-12 | — | N/A | static | `yarn typecheck:tests`, eslint on the fixtures, `yarn assert:comment-hygiene` (fixtures moved to the button) | ✅ | ✅ green (200-02-SUMMARY) |
| 200-02-03 | 02 | 1 | A11Y-12 | T-200-06 | N/A | E2E keyboard + regression | `--project contestant-a11y-scan` (Enter/Space on a category expander; red run `200-02-red` first), then the derived targeted set (voter question walk + expander fixture grep, fixture imports followed, `playwright test --list --reporter=json` incl. the opt-in `analytics-consent-free`; every exclusion reasoned), at least: `a11y-smoke`, `voter-journey`, `voter-journey-mobile`, `voter-alliance`, `voter-nominations`, `voter-results-redraw`, `voter-dark-mode`, `voter-prefs-tracking`, `analytics-consent-free`, `voter-pageview-only`, `eperm07-term-trigger`, `cold-entry-dataroot`, `cold-entry-dataroot-contestant`, `contestant-journey`, `contestant-entity-selection`, `contestant-terms-gate-phone`, `contestant-entry-scan`, `contestant-email-registration`, `contestant-code-registration`, `contestant-identity-provider`, the voter-walk perm projects `perm-1e1cg1co`, `perm-2e-shared`, `perm-2e-asymmetric`, `perm-startfromcg`, `perm-disjoint-1co`, `perm-disable-election-1co`, `perm-disable-election-2co`, `perm-not-located-2e2cg`, `perm-hide-election-tags`, `perm-hide-category-tags`, and `perm-interactive-info`, `perm-org-matching`, `perm-show-feedback-survey`, `perm-disable-allow-open`, `perm-organization-editing`, `perm-hide-hero`, `perm-question-video`, `perm-answers-locked`, `perm-unnominated-entities`, `perm-contestant-nominations`, `perm-localisation-positive` | ❌ new test | ✅ green (200-02-SUMMARY) |
| 200-03-01 | 03 | 1 | A11Y-09 | T-200-07 | Signed-out, read-only reach | E2E computed contrast (red) | pre-flight gate on 199-02/199-03, then `yarn typecheck:tests && yarn test:unit:tests nonTextContrast`; locked red run `--project contestant-entry-scan` into `200-03-red` (ratios near 1.25 / 1.32 against the borderless row; radio control via a scratch edit). The boundary helper runs inside `locator.evaluate`, which the node unit config cannot host, so its negative control is this red run | ✅ spec, ❌ new tests | ✅ green (200-03-SUMMARY) |
| 200-03-02 | 03 | 1 | A11Y-09 | T-200-09 | N/A | E2E computed contrast (green) + regression | `--project contestant-entry-scan`, then the derived targeted set (form-control fixture grep + `playwright test --list`), at least: `contestant-a11y-scan`, `a11y-smoke`, `contestant-entry-phone`, `contestant-email-registration`, `contestant-code-registration`, `contestant-password-recovery`, `invitation-landing`, `contestant-journey`, `contestant-entity-selection`, `perm-organization-editing`, `perm-contestant-nominations`, `perm-localisation-positive`, `admin-account-flows`, `admin-access`, `voter-journey`, `perm-answers-locked`, `perm-unnominated-entities`, `perm-closed-project`, `contestant-identity-provider`, `voter-dark-mode`, and the `Select` consumers' projects (grep adds `voterIntro|voterNavigation|selectOption|getByRole('combobox')|AdminAppQuestionInfo`): `perm-not-located-2e2cg`, `perm-disjoint-1co`, `perm-2e-asymmetric`, `perm-1e1cg1co` (constituency selector), `admin-access` (admin `LanguageSelector`) | ✅ | ✅ green (200-03-SUMMARY) |
| 200-04-01 | 04 | 2 | A11Y-10, A11Y-09 | T-200-10, T-200-11 | Scans hold the clock, route the sign-out to a failure (`failSignOut()`) before every press and never press Log out or Save, so the stored session and base answers are untouched, the red controls included | E2E axe + contrast | pre-flight gate on 199-01/199-03; `--project contestant-a11y-scan` (unsaved-logout over profile and question, both themes; profile field edge); locked red run `200-04-red-a11y` first (scratch edit deletes only the `commitQuestion`/`commitInfo` lines; the reds fail by the dialog assertion and every other test passes, per `results.json`) | ❌ new entries | ✅ green (200-04-SUMMARY) |
| 200-04-02 | 04 | 2 | A11Y-10 | T-200-10, T-200-11, T-200-12 | Draft-only edits, clock held, sign-out routed to a failure before the press, per-scan restore | E2E axe | `--project perm-contestant-nominations` (`nomination-details-unsaved-logout`, both themes) and `--project perm-unnominated-entities` (`nominated-questions-empty`, both themes); locked red runs `200-04-red-nominations` (scratch edit deletes only the `typeSymbol` line; `failSignOut()` stays, so the red fails by the dialog assertion and the editor session survives) and `200-04-red-perm` (`setAnswers(…, { requiredInfo: true, opinions: 'all' })`, intro absent) first | ❌ new entries | ✅ green (200-04-SUMMARY) |
| 200-04-03 | 04 | 2 | all | T-200-13 | N/A | docs + E2E full suite | `yarn workspace @openvaa/docs generate:docs && yarn workspace @openvaa/docs validate:links`; `flock "$HOME/.openvaa-e2e.lock" tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/200-full --no-db-reset --no-watch` (green, only after PERF-05; reconciled against the named last full run + this phase's deltas + every merged phase's named deltas) | ✅ | ✅ green (docs and links green; full run `200-full` 773/773 at 3954fabd3, reconciled; 200-04-SUMMARY) |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

Expected deltas (as planned):
- `a11y-smoke`: +2 (results tabs and drawer tabs keyboard tests, plan 01).
- `contestant-a11y-scan`: +6 (Expander keyboard test, plan 02; four unsaved-logout scans over profile and question, and the profile-edge test, plan 04).
- `contestant-entry-scan`: +3 contrast tests (plan 03).
- `perm-unnominated-entities`: +2 (`nominated-questions-empty` and its dark twin, plan 04; no partial-answers state, which A11Y-10 does not ask for).
- `perm-contestant-nominations`: +2 (`nomination-details-unsaved-logout` and its dark twin, plan 04).
- Phase total +15. The phase-close reconciliation adds the named deltas of every phase merged since the last full run (for example Phase 199's, from its SUMMARYs).
- No test is removed.
- Title pins: `axe accessibility scan — <name>` and `… (dark)`.

---

## Wave 0 Requirements

- [x] `apps/frontend/src/lib/components/expander/Expander.svelte.test.ts`: new (A11Y-12).
- [x] A boundary-measuring helper in `tests/tests/utils/nonTextContrast.ts` (A11Y-09). It runs inside `locator.evaluate`, which the node unit config cannot host, so its negative control is the red E2E run of task 200-03-01 rather than a unit case.
- [x] A tablist carve-out case in `apps/frontend/src/lib/utils/focusNavigationTarget.test.ts` (A11Y-11).

The rest of the infrastructure already exists: Vitest, Playwright, axe-core, `declareScans`/`declareEntryScans` and `measureBorderContrastInSchemes`. Nothing is installed.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| The browser's native `window.confirm` from `PreventNavigation` (profile, question, nomination details) | A11Y-10 (amended 2026-11-28 by operator ruling: a stated limit) | axe cannot reach a native dialog. Its behaviour is asserted by `contestant-profile` `leaveThroughMenu`, `save-and-leave.spec.ts` and the nominations editor's leave test. Recorded as a stated limit in the `contestant-a11y.spec.ts` docblock, not as a zero; the logout modal's unsaved state is scanned over all three guard routes | None in this phase. The keyboard and screen-reader walk is Phase 206 (A11Y-08/A11Y-13) |
| The visual acceptability of the `--color-secondary` control edge (Assumption A4) | A11Y-09 | Aesthetic judgement. The ROADMAP says Operator: none, so this is Claude's discretion unless the planner adds a checkpoint | Carried to Phase 206's manual sitting (the roadmap says Operator: none for this phase, so no checkpoint here) |
| Visual regression baselines (`voter-results-*`, `contestant-preview-*`, forms) | A11Y-09/11 | `visual-regression` is opt-in (`PLAYWRIGHT_VISUAL`) and not in the default run | Recorded as stale in the 200-03 and 200-04 SUMMARYs and carried to Phase 206's sitting |

Every other phase behaviour has automated verification.

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags (`--no-watch` on every E2E run; `vitest run`, never `vitest` watch)
- [x] Every new test seen red before green (negative control)
- [x] Feedback latency < 30 s for unit tests
- [x] `nyquist_compliant` set to true in frontmatter

**Approval:** planner sign-off 2026-11-28. Execution statuses filled by 200-04 on 2026-11-29 from the plans' run evidence. Approved 2026-11-29: the phase's closing full run `tests/e2e-runs/200-full` (HEAD 3954fabd3, started 2026-11-29T14:15:29Z, under `flock -o "$HOME/.openvaa-e2e-v2.lock"`) passed 773/773 (0 unexpected, 0 flaky, 0 skipped, wrapper exit 0, no VOID marker), after Phase 197 (PERF-05) was closed on evidence by operator decision on 2026-11-29. Its count reconciles per project with the baseline 750 + Phase 199's +8 + this phase's +15 (200-04-SUMMARY § Closing full run). No row is pending; `status: complete`.
