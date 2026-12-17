PLAN_BASE=21f6165ca64a0ff9554e6e43ee70315f2d0d667e

---
phase: 200-accessible-component-patterns-and-scan-coverage
plan: 02
subsystem: frontend-components / a11y
tags: [a11y, expander, disclosure, wai-aria, e2e]
status: complete
requires: []
provides:
  - "Expander as a WAI-ARIA disclosure: native button of type button, aria-expanded, aria-controls only while open"
  - "Expander `title: string | Snippet` and `edgeToEdge` option"
  - "contestantQuestionsOverviewPage fixture: expandAllCategories, getCategoryToggle, expectCategoryOpen, expectCategoryClosed"
affects:
  - "Phase 205 grouped info-question and one-view opinion layouts build on this Expander"
tech-stack:
  added: []
  patterns:
    - "$props.id() for the per-instance content id"
    - "Fixtures select a disclosure toggle by `button[aria-expanded]` (one reasoned lint exception per fixture)"
key-files:
  created:
    - apps/frontend/src/lib/components/expander/Expander.svelte.test.ts
    - .planning/workstreams/contestant-production/phases/200-accessible-component-patterns-and-scan-coverage/deferred-items.md
  modified:
    - apps/frontend/src/lib/components/expander/Expander.svelte
    - apps/frontend/src/lib/components/expander/Expander.type.ts
    - tests/tests/fixtures/contestant/contestantQuestionsOverviewPage.fixture.ts
    - tests/tests/fixtures/contestant/contestantTermsOfUsePage.fixture.ts
    - tests/tests/fixtures/voter/entityFilters.fixture.ts
    - tests/tests/fixtures/voter/questionInfo.fixture.ts
    - tests/tests/specs/voter/voter-journey.spec.ts
    - tests/tests/specs/a11y/contestant-a11y.spec.ts
decisions:
  - "Native button of type button (not details/summary, not role=button); content absent while collapsed; aria-controls only while expanded; no role=region; no headingLevel prop"
  - "DaisyUI collapse classes removed; the variant paddings are plain utilities merged with cn(); the category title inherits the wrapper's radius (rounded-[inherit]) because nothing clips it any more"
  - "common.expandOrCollapse stays in the catalog (QuestionOpenAnswer uses it)"
metrics:
  completed: 2026-11-29
  tasks: 3
  commits: 2
---

# Phase 200 Plan 02: Expander disclosure pattern Summary

The Expander now follows the WAI-ARIA disclosure pattern. Its toggle is a native button of type `button`, named by the title. `aria-expanded` reflects the state, and `aria-controls` names the content element only while it is rendered. Enter and Space work natively, and a toggle inside a form does not submit it. The title can also be a snippet, and an `edgeToEdge` option applies `edgetoedge-x` to the wrapper, the button and the content. Every fixture and spec that drove the hidden checkbox now drives the button. A browser keyboard test in `contestant-a11y-scan` failed against the old Expander and passes against the new one.

**Status: complete.** Every project of the derived set is green. The first anchor run was blocked by two `contestant-entity-selection` logout tests. They came from 199-01's in-entity refresh (2287178d4) without its follow-up b2a8eaf0e, which this branch did not yet carry. The orchestrator then merged the 199 branch again (HEAD f0ff7524e), and the closing run `200-02-contestant-identity-provider-2` is 641/641 green (see "Closing run").

## Commits

| Task | Commit | Subject |
|---|---|---|
| 1+2 | 3f34d4552 | feat(200-02): make the Expander a WAI-ARIA disclosure button |
| 3 | 16b2dbe74 | test(200-02): Enter and Space operate a category expander in the browser |

As the plan requires, Task 1's files (component, type, jsdom test) and Task 2's six test files are in the same commit. No earlier commit of this plan touches `Expander.svelte`. 16b2dbe74 is the last code commit.

## Discretion choices (no CONTEXT.md, from the plan's objective)

- **The toggle is a native `<button type="button">`,** not `<details>`/`<summary>` and not `role="button"`.
- **Content stays absent while collapsed** (`{#if expanded}`).
- **`aria-controls` is set only while expanded.**
- **No `role="region"` and no `headingLevel` prop.**
- **The DaisyUI `collapse`, `collapse-title` and `collapse-content` classes are removed.** The title's old 1rem block padding becomes `py-16`. The wrapper's `min-h-touch` moves to the button. A focus-visible outline (`outline-2`, offset 2, `outline-base-content`) replaces the one `.collapse` drew around the hidden input.
- **`common.expandOrCollapse` stays in the catalog.** `QuestionOpenAnswer.svelte` still uses it (count 1). No catalog file is modified.
- **No `a11y-smoke.spec.ts` edits.** That file belongs to 200-01.

## Unit evidence (TDD, Task 1)

- **Red** (`apps/frontend`: `yarn vitest run src/lib/components/expander`, against the pre-plan component): 9 of 10 failed. For this run only, the test carried a `vi.mock('$lib/contexts/component', …)` line so that the old component (which calls `getComponentContext`) would mount. The final test has no mock, because `Icon` reads no context.
  - The 9 failing cases:
    - "renders a native button of type button named by the title"
    - "reflects the state in aria-expanded and controls the rendered content while expanded"
    - "names no controlled element while collapsed"
    - "renders expanded with its content when defaultExpanded is set"
    - "calls onExpand and onCollapse once per corresponding toggle"
    - "does not submit a surrounding form"
    - "renders a title given as a snippet inside the button"
    - "keeps caller attributes on the wrapper and applies edgeToEdge to wrapper, button and content"
    - "renders no checkbox"
  - All failed on the missing toggle button, except the last, which failed on the checkbox.
  - "applies no edge-to-edge class by default" passed.
- **Green:** 10/10 pass.
- **`yarn workspace @openvaa/frontend check`:** 0 errors, 0 warnings.
- **Acceptance greps on `Expander.svelte`:**
  - `collapse-title|collapse-content|type="checkbox"|getComponentContext`: 0
  - `type="button"`: 1
  - `aria-expanded`: 2

## Task 2 checks

- `yarn typecheck:tests`: exit 0.
- `yarn eslint tests/tests/fixtures tests/tests/specs/voter/voter-journey.spec.ts tests/tests/specs/a11y/contestant-a11y.spec.ts`: 0 errors. The one warning is pre-existing (`headerLogout.fixture.ts:338`, `no-force-option`).
- `yarn assert:comment-hygiene`: at first, exit 1 on a file this plan does not touch (`contestant-journey.spec.ts:598`, from 199-02's 5796cb70a). After the re-merge at f0ff7524e it reports **0 violations** (resolved by 4a0ce8b9e).
- `yarn assert:a11y-scan-wiring`: 0 violations.
- `grep -ni "expand or collapse"` over the plan's six test files: no line.
- `button[aria-expanded]`: 1 in `entityFilters.fixture.ts` and 1 in the overview fixture (inside its one `disclosureToggle` helper).
- `getByRole('checkbox')` in the overview fixture and `questionInfo.fixture.ts`: 0. The remaining `getByRole('checkbox'` uses in the six files are the filter option checkboxes and the voter category-filter checkbox, which are correct.
- **Planning-id gate:** `git diff "$PLAN_BASE"..HEAD -- apps tests | grep -E '^\+' | grep -v '^+++' | grep -E 'Phase [0-9]|D-[0-9A-Z]|CR-[0-9]|A11Y-[0-9]|DISC-[0-9]|\.planning/|(^|[^0-9A-Fa-f-])[0-9]{3}(\.[0-9]+)?-[0-9]{2}([^0-9]|$)'` prints nothing.

## E2E evidence

Every command below runs under `flock -o "$HOME/.openvaa-e2e-v2.lock"` (see Deviations).

### Red negative control (pre-plan Expander, plan's fixtures and new test at 16b2dbe74)

The command, as run:

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p200 && trap "git checkout HEAD -- apps/frontend/src/lib/components/expander/Expander.svelte apps/frontend/src/lib/components/expander/Expander.type.ts" EXIT; git checkout 21f6165ca64a0ff9554e6e43ee70315f2d0d667e -- apps/frontend/src/lib/components/expander/Expander.svelte apps/frontend/src/lib/components/expander/Expander.type.ts && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/200-02-red --no-db-reset --no-watch --project contestant-a11y-scan'
```

`tests/e2e-runs/200-02-red`: 5 failed, 41 passed.
- The new test, "the category expander of the questions list opens and closes with Enter and Space", failed on the button locator: `locator.getAttribute: Test timeout of 180000ms exceeded … waiting for getByTestId('contestant-questions-category-expander').first().locator('button[aria-expanded]').first()` (in `expandAllCategories`, line 77 of the overview fixture).
- `cand-questions`, `cand-question` and their dark twins failed on the same locator, as expected: they reach the page through the migrated `expandAllCategories`.
- After the shell exited, `git diff HEAD -- apps/frontend/src/lib/components/expander` was empty and `git status --porcelain -- apps packages tests` was empty.

### Targeted green runs (all at HEAD 16b2dbe74, clean tree)

Each run used this form. Inside the lock, it checks that the tree is clean, re-points the stack at this checkout, then runs the wrapper:

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c "cd /home/user/vaa-wt/p200 && test -z \"\$(git status --porcelain -- apps packages tests)\" && git rev-parse --short HEAD && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/200-02-<project> --no-db-reset --no-watch --project <project>"
```

The `analytics-consent-free` run used:

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p200 && test -z "$(git status --porcelain -- apps packages tests)" && git rev-parse --short HEAD && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && env PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/200-02-analytics-consent-free --no-watch --project analytics-consent-free'
```

That run reset the database, as its config docblock says.

| Run dir | --project | Result | Exit | Project tests |
|---|---|---|---|---|
| `200-02-a11y-smoke` | a11y-smoke | 22 passed | 0 | a11y-smoke 20 |
| `200-02-voter-journey-mobile` | voter-journey-mobile | 3 passed | 0 | voter-journey-mobile 1 |
| `200-02-voter-alliance` | voter-alliance | 3 passed | 0 | voter-alliance 1 |
| `200-02-voter-nominations` | voter-nominations | 3 passed | 0 | voter-nominations 1 |
| `200-02-voter-results-redraw` | voter-results-redraw | 7 passed | 0 | voter-results-redraw 5 |
| `200-02-voter-dark-mode` | voter-dark-mode | 3 passed | 0 | voter-dark-mode 1 |
| `200-02-cold-entry-dataroot` | cold-entry-dataroot | 5 passed | 0 | cold-entry-dataroot 3 |
| `200-02-cold-entry-dataroot-contestant` | cold-entry-dataroot-contestant | 5 passed | 0 | cold-entry-dataroot-contestant 1 |
| `200-02-analytics-consent-free` | analytics-consent-free | 7 passed | 0 | analytics-consent-free 5 |
| `200-02-contestant-identity-provider` | contestant-identity-provider | **2 failed, 256 passed, 383 did not run** | 1 | see below |
| `200-02-contestant-entity-selection` | contestant-entity-selection | **2 failed, 54 passed** (a repeat to rule out chance) | 1 | the same two tests |

**What the `contestant-identity-provider` run covered.** This run's dependency closure contains the closure of `voter-prefs-tracking` (shown with `npx playwright test --list --project <p>`), so it is the one run planned for the anchor and the perm chain.
- **Green (every test ran and passed):** admin-account-flows 25, **contestant-a11y-scan 36** (including the new keyboard test, passed in 6.2 s), contestant-code-registration 6, contestant-email-registration 17, contestant-entry-phone 28, contestant-entry-scan 42, contestant-journey 3, contestant-password-recovery 6, contestant-terms-gate-phone 2, eperm07-term-trigger 1, voter-journey 2, voter-pageview-only 1.
- **Red:** contestant-entity-selection, 46 passed and 2 failed (below).
- **Did not run** (cascade from the anchor): contestant-identity-provider 44, voter-prefs-tracking 26, and the whole perm chain:
  - perm-1e1cg1co, perm-2e-shared, perm-2e-asymmetric, perm-startfromcg, perm-disjoint-1co
  - perm-disable-election-1co, perm-disable-election-2co, perm-not-located-2e2cg
  - perm-hide-election-tags, perm-hide-category-tags, perm-hide-hero, perm-hide-all-nominations, perm-hide-if-missing-answers
  - perm-interactive-info, perm-org-matching, perm-show-feedback-survey, perm-disable-allow-open
  - perm-organization-editing, perm-question-video, perm-answers-locked
  - perm-unnominated-entities, perm-contestant-nominations, perm-localisation-positive
  - perm-header-show-help, perm-missing-nominations, perm-per-app-notifications, perm-access-disable

### Closing run (on HEAD f0ff7524e, after the blocker was resolved)

The orchestrator merged `gsd/v2.18-phase-199` again. The merge brought 199-01's b2a8eaf0e ("read nothing from the server on a Back or Forward inside the entity") and the rest of 199-01, 199-04, 199-05 and 199-06. Since 16b2dbe74, it changed no file of this plan except one: the overview fixture's `expectPageVisible` now waits `TIMEOUTS.slowPage` (199-01's 5d8795cb7). The command, as run, from a clean tree:

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c "cd /home/user/vaa-wt/p200 && test -z \"\$(git status --porcelain -- apps packages tests)\" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/200-02-contestant-identity-provider-2 --no-db-reset --no-watch --project contestant-identity-provider"
```

`tests/e2e-runs/200-02-contestant-identity-provider-2`: **641 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run** (39.0 min), wrapper exit 0, no void marker, `head` f0ff7524e, tree clean afterwards. Project counts:
- **Contestant and voter:** admin-account-flows 25, contestant-a11y-scan 36 (keyboard test included), contestant-code-registration 6, contestant-email-registration 17, contestant-entity-selection 48, contestant-entry-phone 28, contestant-entry-scan 42, contestant-identity-provider 44, contestant-journey 3, contestant-password-recovery 6, contestant-terms-gate-phone 2, eperm07-term-trigger 1, voter-journey 2, voter-pageview-only 1, voter-prefs-tracking 26.
- **Perm:** perm-1e1cg1co 1, perm-2e-asymmetric 1, perm-2e-shared 2, perm-access-disable 3, perm-answers-locked 6, perm-contestant-nominations 104, perm-disable-allow-open 3, perm-disable-election-1co 1, perm-disable-election-2co 1, perm-disjoint-1co 2, perm-header-show-help 1, perm-hide-all-nominations 1, perm-hide-category-tags 1, perm-hide-election-tags 1, perm-hide-hero 1, perm-hide-if-missing-answers 1, perm-interactive-info 4, perm-localisation-positive 2, perm-missing-nominations 1, perm-not-located-2e2cg 5, perm-org-matching 3, perm-organization-editing 47, perm-per-app-notifications 2, perm-question-video 4, perm-show-feedback-survey 6, perm-startfromcg 6, perm-unnominated-entities 74.

Together with the nine leaf runs above, every project of the derived set is green. The leaf runs were made at 16b2dbe74, before this merge; the orchestrator asked for the closing run only.

After the merge, `yarn assert:comment-hygiene` reports 0 violations (199-02's 4a0ce8b9e).

### Blocker (RESOLVED): two contestant-entity-selection logout tests, caused by 199-01's in-entity refresh

**Resolved:** this branch carried 2287178d4 without 199-01's follow-up b2a8eaf0e, which fixes these two tests. After the re-merge, the closing run above is green, contestant-entity-selection included (48/48).

The two failing tests:
1. `contestant-entity-selection.spec.ts:1516`, "the header's Log out when the sign-out answers with a failure and the cookies are gone: a link finds the session gone, and the login screen shows no message". It fails at the step "Back to the home reads nothing from the server". `clickHomeProfileEntry` reports `element is not stable` and then `element was detached from the DOM`: after the back navigation, the home re-renders.
2. `contestant-entity-selection.spec.ts:1671`, "… Back to the sign-in screen shows no message, and signing in again shows none". `expectOnHome` receives `http://localhost:5273/contestant/login?redirectTo=contestant%2Forganization%2F…` instead of the organization home.

**Control run** (diagnostic, not evidence for this plan). It puts back only the entity `+layout.svelte` as it was before 199-01's 2287178d4, restoring it by trap:

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p200 && L="apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+layout.svelte" && trap "git --literal-pathspecs checkout HEAD -- \"$L\"" EXIT; git --literal-pathspecs checkout 2287178d4^ -- "$L" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/200-02-diag-no-entity-refresh --no-db-reset --no-watch --project contestant-entity-selection'
```

Result: `tests/e2e-runs/200-02-diag-no-entity-refresh` is **56/56 passed**, exit 0, with the tree clean afterwards. With 199-01's `afterNavigate → invalidate` refresh in place, both tests fail on both tries; without it, both pass.

The likely mechanism: the refresh reruns the entity load from the server after the back navigation, while the session is gone. That redirects to the login page and re-renders the home, which is what these tests assert does not happen. No Expander renders on the home, the profile or the login screen.

At the time, Phase 199-01 had no SUMMARY in this branch. The planned closing step, made as above, was this run:

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c "cd /home/user/vaa-wt/p200 && test -z \"\$(git status --porcelain -- apps packages tests)\" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/200-02-contestant-identity-provider-2 --no-db-reset --no-watch --project contestant-identity-provider"
```

It covers every remaining project: contestant-entity-selection, contestant-identity-provider, voter-prefs-tracking and the perm chain.

### Targeted-set derivation

**(a)** `git grep -lE "voterQuestionsPage|answeredVoterPage|voter-journey\.fixture|voterNavigation|voterIntro|walkVoterStages|navigateToFirstQuestion|contestantQuestionPage|questionInfo|contestantTermsOfUsePage|contestantQuestionsOverviewPage|contestantHelpPage|entityFilters|getCategoryExpander|expandAllCategories|openFilterDialog|[Ss]tatistics" -- tests/tests/specs tests/tests/fixtures tests/tests/utils` returned 73 files, saved as `/tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/200-02/derive-a.txt`.

**(b)** Following imports with `git grep -lE "from '[^']*/<basename>'"`, repeated until only specs remain. The full output is in `/tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/200-02/derive-b.txt`. In summary:
- **Contestant fixtures:**
  - contestantQuestionsOverviewPage → contestant-entity-selection, contestant-journey, perm-contestant-nominations, perm-l10n, perm-organization-editing, perm-unnominated-entities fixtures; contestant-a11y, perm-answers-locked, perm-disable-allow-open, perm-hide-hero, perm-question-video specs
  - contestantTermsOfUsePage → contestant-journey, contestant-registration, contestant-terms-gate-phone, perm-l10n, identityProviderFlow; contestant-a11y, contestant-identity-provider, contestant-terms-tracking specs
  - contestantHelpPage → contestant-entry-scan
  - contestantQuestionPage → entity-selection, journey, l10n, org-editing, unnominated fixtures; perm-answers-locked spec
  - contestant-registration → contestant-code-registration, contestant-email-registration, contestant-password-recovery
  - contestantProfilePage (via multilingualTextField) → contestant-entry-phone
- **Voter fixtures:**
  - entityFilters → views, a11y-smoke, voter-journey-mobile
  - questionInfo → views
  - views → perm-header-show-help, perm-interactive-info, perm-missing-nominations, perm-org-matching, perm-per-app-notifications, perm-show-feedback-survey, eperm07-term-trigger, voter-journey, voter-nominations, voter-results-redraw, _probes
  - voter-journey.fixture → a11y-smoke, perm-interactive-info, perm-localisation-positive, perm-org-matching, perm-question-video, perm-show-feedback-survey, analytics-gpc, analytics-privacy, cold-entry-dataroot, eperm07, voter-alliance, voter-journey(-mobile), voter-prefs-tracking, voter-results-redraw, voter-tracking-consent-free, performance-budget, visual-regression
  - voterIntro → perm-1e1cg1co, perm-2e-asymmetric, perm-2e-shared, perm-disable-election-1co/-2co, perm-disjoint-1co, perm-startfromcg
  - voterNavigation → perm-hide-category-tags, perm-hide-election-tags, analytics-gpc, analytics-privacy, voter-pageview-only, voter-prefs-tracking, voter-tracking-consent-free
  - minimalVoterResultsPage → perm-disable-allow-open, perm-hide-if-missing-answers

**(c)** `cd tests && npx playwright test --list --reporter=json | sed -n '/^{/,$p'` and the same with `PLAYWRIGHT_ANALYTICS_STANDALONE=1 … --project analytics-consent-free --project analytics-default-standalone` (the config refuses the standalone list without named projects). Output is in `/tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/200-02/200-02-list.json` and `200-02-list-standalone.json` in the same directory. Mapping the spec files to projects gives:
- **The floor:** every floor project named in the plan.
- **Plus:** contestant-entry-phone, contestant-password-recovery, perm-header-show-help, perm-hide-if-missing-answers, perm-missing-nominations, perm-per-app-notifications.
- **Opt-in:** analytics-consent-free, analytics-default-standalone.

**Final set.** The floor, the six above and `admin-account-flows`, which lies on the same dependency path.

**Excluded, each with the derivation line that excludes it:**
- **`_probes`** (defaultTemplateResults.probe): a `@probe` spec, excluded from `yarn test:e2e`, needing the default template.
- **`performance`** (performance-budget) and **`visual-regression`**: opt-in projects that the default run does not collect and the phase's full run does not make.
- **`analytics-default-standalone`**: an opt-in stand-alone copy of `voter-prefs-tracking`'s four spec files (list (c) maps the same four files to both). `voter-prefs-tracking` covers them in the default run.

### Test-count deltas and title pins

Baseline: the spec definitions at PLAN_BASE (`playwright test --list`). It already includes the sibling deltas in HEAD: 200-01 a11y-smoke +2 (200-01-SUMMARY), 199-03 contestant-entry-phone +4 (199-03-SUMMARY), 199-02 0 (199-02-SUMMARY), and 199-01's four `follow:` tests in perm-unnominated-entities (199-01 has no SUMMARY yet).

- **contestant-a11y-scan:** 35 → 36 (**+1**). Title pin: `the category expander of the questions list opens and closes with Enter and Space`.
- **Every other project of the set: 0.**
  - Voter: a11y-smoke 20, voter-journey 2, voter-journey-mobile 1, voter-alliance 1, voter-nominations 1, voter-results-redraw 5, voter-dark-mode 1, voter-prefs-tracking 26, analytics-consent-free 5, voter-pageview-only 1, eperm07-term-trigger 1, cold-entry-dataroot 3.
  - Contestant: cold-entry-dataroot-contestant 1, contestant-journey 3, contestant-entity-selection 48, contestant-terms-gate-phone 2, contestant-entry-scan 42, contestant-entry-phone 28, contestant-email-registration 17, contestant-code-registration 6, contestant-password-recovery 6, contestant-identity-provider 44, admin-account-flows 25.
  - Perm: perm-1e1cg1co 1, perm-2e-shared 2, perm-2e-asymmetric 1, perm-startfromcg 6, perm-disjoint-1co 2, perm-disable-election-1co 1, perm-disable-election-2co 1, perm-not-located-2e2cg 5, perm-hide-election-tags 1, perm-hide-category-tags 1, perm-interactive-info 4, perm-org-matching 3, perm-show-feedback-survey 6, perm-disable-allow-open 3, perm-organization-editing 47, perm-hide-hero 1, perm-question-video 4, perm-answers-locked 6, perm-unnominated-entities 74, perm-contestant-nominations 104, perm-localisation-positive 2, perm-header-show-help 1, perm-hide-if-missing-answers 1, perm-missing-nominations 1, perm-per-app-notifications 2.

## Deviations from Plan

1. **Lock substitution (orchestrator instruction).** The plan prescribes `flock "$HOME/.openvaa-e2e.lock"`. Every lock in this plan ran as `flock -o "$HOME/.openvaa-e2e-v2.lock" …`, and each run first re-pointed the stack at this checkout (`yarn db:stop`, `openvaa-stack-up`) inside the same locked shell.
2. **Dependency coverage instead of one run per project.** One `--project contestant-identity-provider` run was planned to cover the anchor and the perm chain, as in 200-01. Its closure contains `voter-prefs-tracking`'s, and it covers all but the nine leaf projects that ran separately. So the plan's `test -d tests/e2e-runs/200-02-$p` loop reports the covered projects as missing; their coverage is the table above. This run is the one that is red.
3. **[Rule 3] A `vi.mock` of the component context was in the jsdom test during the red run only,** so that the pre-plan Expander, which calls `getComponentContext`, would mount and fail on assertions. The committed test has no mock.
4. **[Rule 3] Lint-conformant selectors.** `playwright/no-restricted-locators` and `no-raw-locators` forbid `.locator(…)`. The plan prescribes `button[aria-expanded]`, so each use carries the house `// reason:` and `eslint-disable-next-line` exception. The overview fixture puts it once in a `disclosureToggle()` helper, `entityFilters` has it once, and `expectCategoryOpen` has one for the `[id="…"]` lookup of the controlled element.
5. **[Rule 2] The overview fixture exposes `expandAllCategories`, `getCategoryToggle`, `expectCategoryOpen` and `expectCategoryClosed`.** The spec reaches the expander only through fixtures, as Task 3 requires. `expandEveryCategory` in contestant-a11y now calls the fixture's `expandAllCategories`.
6. **Keyboard test shape.** The test opens every category first through the fixture (a known start, `aria-expanded="true"`). Enter must then close the category (no `aria-controls`, no card) and Space reopen it (`aria-controls` names a visible element). This avoids a conditional inside the test body, which `playwright/no-conditional-in-test` forbids. It waits for `waitForNavigationFocusReset` (hydration) before pressing.
7. **`questionInfo.fixture` expander mode clicks the wrapper's button** (`getByRole('button').first()`) rather than the wrapper's centre, so the click lands on the toggle deterministically.
8. **The category title gets `rounded-[inherit]`.** Without `.collapse`'s `overflow:hidden`, the title's `bg-base-300` would no longer follow the `match-w-xl:rounded-md` that the questions page sets on the wrapper.
9. **The green-run runner was restarted once.** Its first background invocation was stopped by the 2-hour background limit while queued for the lock before `voter-results-redraw`. No run was in progress, and the runner was restarted from that project.
10. **Not run:** `yarn workspace @openvaa/docs generate:docs`. Its output pages are untracked, so it yields nothing to commit.

## Deferred Issues

- **Resolved:** the `yarn assert:comment-hygiene` failure in `contestant-journey.spec.ts:598` was fixed by 199-02's 4a0ce8b9e. It now exits 0.
- **Resolved:** the contestant-entity-selection blocker was fixed by 199-01's b2a8eaf0e, merged in f0ff7524e.

## Known Stubs

None.

## Threat Flags

None.
- T-200-04 is mitigated by `type="button"` and jsdom case "does not submit a surrounding form".
- T-200-05: consumers' `sanitizeHtml` calls are untouched, and the snippet title renders through `{@render}`.
- T-200-06: the keyboard test toggles disclosure state only.

## Self-Check: PASSED

- Files exist: `Expander.svelte`, `Expander.type.ts`, `Expander.svelte.test.ts`, the six test files, `deferred-items.md` and this SUMMARY.
- Commits exist on gsd/v2.18-phase-200: 3f34d4552, 16b2dbe74.
- Run dirs exist for every run listed above.

## Orchestrator record

The orchestrator owns STATE.md, ROADMAP.md and REQUIREMENTS.md. Please record:
- **REQUIREMENTS.md:** tick **A11Y-12** (Expander disclosure pattern). It is proved by the jsdom test, the contestant-a11y-scan keyboard test (red before the change, green after) and the green targeted set, closing run `200-02-contestant-identity-provider-2` 641/641 at f0ff7524e.
- **ROADMAP.md:** Phase 200 has plans 200-01 and 200-02 complete. Success criterion 4 holds.
- **STATE.md decisions:** the Expander is a native disclosure button, with `aria-controls` only while open and content absent while collapsed. Fixtures select a disclosure by `button[aria-expanded]`.
- **STATE.md, cross-phase delta for the closing full run:** contestant-a11y-scan +1 (`the category expander of the questions list opens and closes with Enter and Space`); every other project 0. 199-04 and 199-05 add 0 each.
- **Blocker and deferred item:** both resolved (b2a8eaf0e, 4a0ce8b9e). Nothing open.
