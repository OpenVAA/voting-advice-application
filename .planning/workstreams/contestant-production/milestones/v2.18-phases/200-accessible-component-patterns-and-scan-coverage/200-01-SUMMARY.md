PLAN_BASE=e51050421b00f4fe4cf066c2a3de5791eb7752ed

---
phase: 200-accessible-component-patterns-and-scan-coverage
plan: 01
subsystem: frontend-components / a11y
tags: [a11y, tabs, wai-aria, focus, e2e]
requires: []
provides:
  - "APG-conforming Tabs (tablist/tab/tabpanel, roving tabindex, Arrow/Home/End, automatic activation)"
  - "tabPanelAttributes(id, tabs, activeKey) exported from $lib/components/tabs"
  - "tablist carve-out in focusNavigationTarget"
  - "keepFocus on the results entity-tab goto"
affects:
  - "Phase 205 grouped/one-view layouts and Phase 206 manual walk start from this Tabs"
tech-stack:
  added: []
  patterns:
    - "Consumer marks its own panel by spreading tabPanelAttributes(...) (or {}) on one stable element"
    - "$props.id() for per-instance id bases"
key-files:
  created:
    - apps/frontend/src/lib/components/tabs/tabPanel.ts
  modified:
    - apps/frontend/src/lib/components/tabs/Tabs.svelte
    - apps/frontend/src/lib/components/tabs/Tabs.type.ts
    - apps/frontend/src/lib/components/tabs/index.ts
    - apps/frontend/src/lib/components/tabs/Tabs.svelte.test.ts
    - apps/frontend/src/lib/dynamic-components/entityDetails/EntityDetails.svelte
    - apps/frontend/src/routes/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/+layout.svelte
    - apps/frontend/src/lib/utils/focusNavigationTarget.ts
    - apps/frontend/src/lib/utils/focusNavigationTarget.test.ts
    - tests/tests/specs/a11y/a11y-smoke.spec.ts
decisions:
  - "Tabs use automatic activation for both consumers"
  - "One shared panel id per Tabs instance (`${id}-panel`) that every tab's aria-controls points at"
  - "The results entity-tab goto() carries keepFocus: true; without it SvelteKit resets focus to the body before the post-navigation reset runs"
metrics:
  completed: 2026-11-28
  tasks: 3
  commits: 7
---

# Phase 200 Plan 01: APG Tabs pattern Summary

The shared `Tabs` component is now a `role="tablist"` of native `<button role="tab">` elements. Each tab carries `aria-selected`, `aria-controls` pointing at a shared panel id, and a roving tabindex. ArrowLeft/ArrowRight move to the previous/next tab and wrap; Home/End jump to the first/last; moving focus also activates the tab. Both consumers mark their panel with `tabPanelAttributes`. A focused tab now keeps focus through the results entity-tab navigation, because the post-navigation focus reset leaves tabs alone and the `goto()` carries `keepFocus`.

## Commits

| Task | Commit | Subject |
|---|---|---|
| 1 | c35c71c86 | feat(200-01): follow the WAI-ARIA tabs pattern in Tabs |
| 2 | 146114269 | feat(200-01): mark tab panels and keep focus on a tab after navigation |
| 1 | 8de1dabfe | style(200-01): join the Tabs test docblock onto one line |
| 3 | 9b95b2cab | test(200-01): keyboard tests for the results and entity-detail tabs |
| 3 | 3ef1d1172 | fix(200-01): keep focus on the results entity tab across its navigation |
| 3 | 14a1866ed | test(200-01): wait for the drawer's own focus entry before the tab keys |
| 3 | 45a864e9c | test(200-01): wait for the drawer to focus a tabbable element first |

The last code commit is 3ef1d1172. The two commits after it change only `a11y-smoke.spec.ts`.

## Discretion choices (no CONTEXT.md)

- **Automatic activation for both consumers.** Manual activation was rejected because Enter still calls `goto()`.
- **One shared panel id per Tabs instance** (`${id}-panel`), which every tab's `aria-controls` names. Only the active panel is rendered, and axe 4.13 skips `aria-controls` validation on `aria-selected="false"` tabs.
- **The id base is the optional `id` prop, falling back to `$props.id()`** (`const uid = $props.id(); const baseId = $derived(id ?? uid);`). EntityDetails and the results layout each pass their own `$props.id()`.
- **This plan owns `a11y-smoke.spec.ts` for wave 1.** The filter-drawer comment there no longer names the Expander's checkbox.

## Unit evidence (TDD)

- **Task 1 red** (vitest, `apps/frontend`, `yarn vitest run src/lib/components/tabs`): 10 of 13 failed.
  - The new cases: "renders a tablist of native tab buttons controlling one panel", "selects the active tab and gives only it a tab stop", "moves focus and selection to the next tab on ArrowRight", "wraps with the arrow keys and jumps with Home and End", "ignores other keys".
  - The five existing click and match cases also failed, because their active-tab reader now reads `aria-selected`.
  - The two `tabPanelAttributes` cases and `tabKey` passed, because `tabPanel.ts` was written first so the test file could import it.
  - After the change: 13/13 pass.
- **Task 2 red** (`yarn vitest run src/lib/utils/focusNavigationTarget.test.ts`): "leaves focus on a tab inside a tablist" failed. The control "still moves focus from a button outside any tablist" passed. After the carve-out: 11/11.
- **Final unit runs:**
  - `yarn vitest run src/lib/utils/focusNavigationTarget.test.ts src/lib/dynamic-components/entityDetails "src/routes/(voters)/(located)/layout.tracking.test.ts" src/lib/components/tabs`: 42 passed.
  - `src/routes/(voters)/(located)` after the keepFocus fix: 17 passed.
- **Checks:**
  - `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
  - `yarn typecheck:tests` and `yarn assert:comment-hygiene`: exit 0.
  - eslint and prettier on every touched file: clean.
- **Acceptance greps:**
  - `role="tab"` is present in Tabs.svelte, `<li` 0, `TODO[a11y]` 0, `shouldAnimate(undefined)` 1.
  - The barrel export appears 1 time.
  - `closest('[role="tablist"]')` appears 1 time.
  - `tabPanelAttributes(` is in both consumers.
  - `url` count in the results `+layout.svelte` is 2 before and 2 after.
  - `ArrowRight` appears 4 times in the spec; `role=checkbox` 0 times.

## E2E evidence

Every command runs under `flock -o "$HOME/.openvaa-e2e-v2.lock"`; see Deviations for why this lock replaced the original one.

### Red negative controls (pre-plan Tabs, consumers and focus reset; new spec)

The command, as run (`/tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/red200-01.sh`; only the run dir changed between the three runs):

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p200 && trap "git --literal-pathspecs checkout HEAD -- \"apps/frontend/src/lib/components/tabs/Tabs.svelte\" \"apps/frontend/src/lib/components/tabs/Tabs.type.ts\" \"apps/frontend/src/lib/utils/focusNavigationTarget.ts\" \"apps/frontend/src/lib/dynamic-components/entityDetails/EntityDetails.svelte\" \"apps/frontend/src/routes/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/+layout.svelte\"" EXIT; git --literal-pathspecs checkout e51050421b00f4fe4cf066c2a3de5791eb7752ed -- "apps/frontend/src/lib/components/tabs/Tabs.svelte" "apps/frontend/src/lib/components/tabs/Tabs.type.ts" "apps/frontend/src/lib/utils/focusNavigationTarget.ts" "apps/frontend/src/lib/dynamic-components/entityDetails/EntityDetails.svelte" "apps/frontend/src/routes/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/+layout.svelte" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/200-01-red --no-db-reset --no-watch --project a11y-smoke'
```

| Run dir | Spec at | Result | Failing assertions |
|---|---|---|---|
| `tests/e2e-runs/200-01-red` | 9b95b2cab | 2 failed, 20 passed | results test: `Error: one entity tab is selected` / `Expected: >= 0` / `Received: -1` at `expect(selectedIndex, 'one entity tab is selected').toBeGreaterThanOrEqual(0)`; drawer test: `expect(locator).toBeFocused() failed` / `Received: inactive` at `await expect(lastTab).toBeFocused()` |
| `tests/e2e-runs/200-01-red-2` | 14a1866ed | 2 failed, 20 passed | the same two assertions (spec lines 352 and 397) |
| `tests/e2e-runs/200-01-red-3` | 45a864e9c (final) | 2 failed, 20 passed | the same two assertions (spec lines 352 and 399) |

After each shell exited, `git status --porcelain -- apps packages tests` was empty, so the trap had restored the five paths.

### Diagnostic runs (not evidence, kept for the record)

- `tests/e2e-runs/200-01-diag-focus` and `200-01-diag-focus-2` ran a scratch copy of the spec with a focusin/focusout/keydown logger. The spec was swapped in and restored by `trap "git checkout HEAD -- tests/tests/specs/a11y/a11y-smoke.spec.ts" EXIT` inside one locked shell.
- They showed three things:
  - SvelteKit's `reset_focus` (inside `goto()`) moved focus from the newly selected results tab to `<body>`.
  - `DrawerHost`'s delayed `focusFirstDescendant` took focus from the drawer tab about 225 ms after the drawer opened.
  - `showModal()` first focuses the drawer's untabbable backdrop button.

### First green attempt (failed, superseded)

- `tests/e2e-runs/200-01-a11y-smoke`, on 9b95b2cab: both new tests failed with `toBeFocused` (the two causes above).
- `200-01-g2-a11y-smoke`, on 14a1866ed: the results test passed; the drawer test failed because the backdrop focus satisfied the first wait.
- Runs of other projects made before 3ef1d1172 (`200-01-voter-journey-mobile`, `200-01-voter-results-redraw`) do not count, because the source changed after them.

### Targeted green runs (all start after 3ef1d1172, with a clean tree)

Each run started from a clean tree, checked inside the lock by `test -z "$(git status --porcelain -- apps packages tests)"`. No sibling plan's commits are in this branch's HEAD, so there are no sibling deltas to add.

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p200 && test -z "$(git status --porcelain -- apps packages tests)" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/200-01-<run> --no-db-reset --no-watch --project <project>'
```

`analytics-consent-free` was run with `PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free` before `tests/scripts/e2e-run.sh` in the same shell.

| Run dir | --project | Total | Exit | Projects covered (spec tests) |
|---|---|---|---|---|
| `200-01-g3-a11y-smoke` | a11y-smoke | 22 passed, 0 failed/flaky/skipped | 0 | a11y-smoke 20 |
| `200-01-g2-voter-journey-mobile` | voter-journey-mobile | 3 passed | 0 | voter-journey-mobile 1 |
| `200-01-g2-voter-results-redraw` | voter-results-redraw | 7 passed | 0 | voter-results-redraw 5 |
| `200-01-g2-voter-alliance` | voter-alliance | 3 passed | 0 | voter-alliance 1 |
| `200-01-g2-voter-nominations` | voter-nominations | 3 passed | 0 | voter-nominations 1 |
| `200-01-g2-voter-prefs-tracking` | voter-prefs-tracking | 586 passed, 0 unexpected/flaky/skipped (31.5 min) | 0 | see below |
| `200-01-g2-analytics-consent-free` | analytics-consent-free | 7 passed | 0 | analytics-consent-free 5 |

**Projects the voter-prefs-tracking run covered as dependencies** (spec-test counts from its `results.json`):
- **Derived-set projects:** voter-journey 2, contestant-journey 3, contestant-a11y-scan 35, eperm07-term-trigger 1, perm-per-app-notifications 2, perm-missing-nominations 1, perm-localisation-positive 2, perm-show-feedback-survey 6, perm-header-show-help 1, perm-disable-allow-open 3, perm-interactive-info 4, perm-org-matching 3, perm-organization-editing 47, perm-unnominated-entities 70, voter-prefs-tracking 26.
- **Rest of the anchor and the perm chain**, all passing: admin-account-flows 25, contestant-entity-selection 48, contestant-entry-scan 42, contestant-entry-phone 24, contestant-email-registration 17, contestant-code-registration 6, contestant-password-recovery 6, contestant-terms-gate-phone 2, voter-pageview-only 1, perm-1e1cg1co 1, perm-2e-shared 2, perm-2e-asymmetric 1, perm-startfromcg 6, perm-disjoint-1co 2, perm-disable-election-1co 1, perm-disable-election-2co 1, perm-not-located-2e2cg 5, perm-access-disable 3, perm-answers-locked 6, perm-hide-hero 1, perm-hide-all-nominations 1, perm-hide-if-missing-answers 1, perm-hide-election-tags 1, perm-hide-category-tags 1, perm-question-video 4, perm-contestant-nominations 104.
- Plus the setup and teardown projects.

### Targeted-set derivation

(a) Command: `git grep -lE "entityDetails|resultsPage|organizationDetail|contestantPreviewPage|entityTabs|getByRole\('tab'|tab-[0-9]" -- tests/tests/specs tests/tests/fixtures`
- Fixtures: contestant/contestant-journey.ts, contestantPreviewPage.fixture.ts, perm-l10n.ts, perm-organization-editing.ts, perm-unnominated-entities.ts, voter/entityDetails.fixture.ts, entityFilters.fixture.ts, organizationDetail.fixture.ts, resultsPage.fixture.ts, views.ts.
- Specs: _probes/defaultTemplateResults.probe, a11y/a11y-smoke, a11y/contestant-a11y, contestant/contestant-journey, perm/perm-disable-allow-open, perm-localisation-positive, perm-org-matching, perm-organization-editing, perm-show-feedback-survey, visual/visual-regression, voter/voter-alliance, voter-journey-mobile, voter-journey, voter-prefs-tracking, voter-results-redraw, voter-tracking-consent-free.

(b) Import-following (`git grep -lE "from '…/<module>'"` per module):
- contestant-journey → contestant-journey.spec, visual-regression.spec
- contestantPreviewPage → contestant-journey.ts, perm-organization-editing.ts, perm-unnominated-entities.ts
- perm-l10n → perm-localisation-positive.spec
- perm-organization-editing → perm-organization-editing.spec
- perm-unnominated-entities → perm-unnominated-entities.spec
- entityDetails → contestantPreviewPage, organizationDetail, views, voter-alliance.spec
- entityFilters → views, a11y-smoke.spec, voter-journey-mobile.spec
- organizationDetail → perm-organization-editing.ts
- resultsPage → perm-l10n, organizationDetail, views, voter-alliance, voter-journey-mobile, voter-prefs-tracking, voter-tracking-consent-free specs
- views → defaultTemplateResults.probe, perm-header-show-help, perm-interactive-info, perm-missing-nominations, perm-org-matching, perm-per-app-notifications, perm-show-feedback-survey, eperm07-term-trigger, voter-journey, voter-nominations, voter-results-redraw specs

(c) `cd tests && npx playwright test --list --reporter=json` mapped the spec files to projects. In the default config, `voter-tracking-consent-free.spec.ts` belongs only to the opt-in `analytics-consent-free` project.

**Final set (21):** a11y-smoke, voter-journey, voter-journey-mobile, voter-results-redraw, voter-alliance, voter-nominations, perm-localisation-positive, contestant-a11y-scan, perm-disable-allow-open, contestant-journey, perm-organization-editing, perm-org-matching, perm-show-feedback-survey, voter-prefs-tracking, analytics-consent-free, perm-header-show-help, perm-interactive-info, perm-missing-nominations, perm-per-app-notifications, eperm07-term-trigger, perm-unnominated-entities. Every one ran green above.

**Excluded:**
- `_probes` (defaultTemplateResults.probe): a @probe spec, excluded from `yarn test:e2e` and needing the default template.
- `visual-regression`: opt-in (`PLAYWRIGHT_VISUAL`), with PNG baselines that reproduce only on the CI runner image. It is a blocking CI job and covers the contestant preview Tabs there. If a Tabs pixel change shows up on CI, it needs a re-baseline.

### Test-count deltas and title pins

The baseline is the spec definitions at PLAN_BASE (`playwright test --list`). This plan changes no spec outside a11y-smoke, and no sibling plan's delta is in HEAD.

- **a11y-smoke:** 18 → 20 (**+2**). Title pins:
  - `navigation-a11y — results entity tabs follow the arrow keys and keep focus`
  - `navigation-a11y — entity detail drawer tabs follow the arrow keys`
- **Every other derived project: 0.** voter-journey 2, voter-journey-mobile 1, voter-results-redraw 5, voter-alliance 1, voter-nominations 1, perm-localisation-positive 2, contestant-a11y-scan 35, perm-disable-allow-open 3, contestant-journey 3, perm-organization-editing 47, perm-org-matching 3, perm-show-feedback-survey 6, voter-prefs-tracking 26, analytics-consent-free 5, perm-header-show-help 1, perm-interactive-info 4, perm-missing-nominations 1, perm-per-app-notifications 2, eperm07-term-trigger 1, perm-unnominated-entities 70.

### Planning-id gate

`git diff "$PLAN_BASE"..HEAD -- apps tests | grep -E '^\+' | grep -v '^+++' | grep -E 'Phase [0-9]|D-[0-9A-Z]|CR-[0-9]|A11Y-[0-9]|DISC-[0-9]|\.planning/|(^|[^0-9A-Fa-f-])[0-9]{3}(\.[0-9]+)?-[0-9]{2}([^0-9]|$)'` prints nothing.

## Deviations from Plan

1. **[Rule 1 - Bug] The results tab-change `goto()` now passes `keepFocus: true`.** The plan said this call would stay unchanged. The real-browser test plus a focus log showed SvelteKit's own `reset_focus` (in `goto()` without `keepFocus`) moving focus to `<body>` before the root `afterNavigate` reset runs. The tablist carve-out alone could not keep focus on the tab. The change is in commit 3ef1d1172. `noScroll` is kept, and no URL read was added (the `url` count is still 2; `layout.tracking.test.ts` passes).
2. **[Rule 1 - Test race] The drawer test waits for the drawer's own focus entry before pressing keys.** `DrawerHost` moves focus to the dialog's first tabbable element `DELAY.sm` after opening, and `showModal()` first focuses the untabbable backdrop button. The test now polls until focus sits on a tabbable element inside the open dialog (commits 14a1866ed, 45a864e9c). It also focuses the first tab directly (the drawer's default), rather than `getByRole('tab', { selected: true })`, so that against the old markup it fails on an assertion instead of an action timeout.
3. **[Rule 1] The results panel wrapper spreads `tabPanelAttributes(...)` or `{}`** rather than four separate conditional attributes. With separate attributes, svelte-check raised `a11y_no_noninteractive_tabindex`, because it cannot see a dynamic role. The `<div>` itself is unconditional, as required, and voter-results-redraw is green (5/5).
4. **[Rule 3] Worktree setup.** vitest would not start until `yarn svelte-kit sync` generated the untracked `apps/frontend/.svelte-kit/tsconfig.json` in the fresh worktree.
5. **Red-step order.** `tabPanel.ts` was written before the Task 1 red run so the test file could import it. The spec was committed (9b95b2cab) before the E2E red run, so the tree was clean while the run was blocked. The red step only swaps the five source paths, so this does not weaken it.
6. **Lock substitution (orchestrator instruction).** The plan prescribed `flock "$HOME/.openvaa-e2e.lock"`. That lock deadlocked: `dockerd` and `containerd`, started by a locked `openvaa-stack-up`, inherited its descriptor. With the user's approval, the orchestrator resolved it and ruled that every lock now runs as `flock -o "$HOME/.openvaa-e2e-v2.lock" …`. Every run in this plan uses the new form.
7. **Dependency coverage (approved by the orchestrator).** The plan asked for one wrapper run per project. Fifteen derived projects were instead covered by the dependency chain of the single `--project voter-prefs-tracking` run (listed above with counts). The six remaining leaves ran separately.
8. **Red controls repeated.** The red control was made three times (`200-01-red`, `-red-2`, `-red-3`), so that the final spec (45a864e9c) is the one shown red against the pre-plan sources.

## Known Stubs

None.

## Threat Flags

None. The change adds roles, ids and focus handling only (T-200-01 mitigated: unconditional panel wrapper, voter-results-redraw green, tracking guard green).

## Self-Check: PASSED

- Files exist: `tabPanel.ts`, `Tabs.svelte`, `focusNavigationTarget.ts`, `a11y-smoke.spec.ts`, and this SUMMARY.
- Commits exist on gsd/v2.18-phase-200: c35c71c86, 146114269, 8de1dabfe, 9b95b2cab, 3ef1d1172, 14a1866ed, 45a864e9c.

## Orchestrator record

The orchestrator owns STATE.md, ROADMAP.md and REQUIREMENTS.md. Please record:
- **REQUIREMENTS.md:** tick **A11Y-11** (Tabs APG pattern), proved by plan 200-01.
- **ROADMAP.md:** Phase 200 has 1/4 plans complete (200-01). Success criterion 3 is shown by the jsdom keyboard tests and by the two a11y-smoke keyboard tests, which were red before the change and are green now.
- **STATE.md decisions:**
  - Tabs use automatic activation with one shared `${id}-panel` per instance, and consumers mark their panel with `tabPanelAttributes`.
  - A tab-driven `goto()` must pass `keepFocus: true`; `focusNavigationTarget` leaves focus on a tab inside a tablist.
- **STATE.md, cross-phase test-count delta for the closing full run:** a11y-smoke +2 (titles above); every other project 0.
- **STATE.md, conventions:** the lock is now `flock -o "$HOME/.openvaa-e2e-v2.lock"`. A `--project voter-prefs-tracking` run covers the whole anchor and the perm chain.
