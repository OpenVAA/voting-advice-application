PLAN_BASE=f26561be108ce1037626ac9cd6bf86737be23603

---
phase: 200-accessible-component-patterns-and-scan-coverage
plan: 03
subsystem: frontend-components / a11y
tags: [a11y, wcag-1.4.11, non-text-contrast, forms, css, e2e]
status: complete
requires:
  - "199-02 and 199-03 (Input.svelte select-multiple effect; MultipleTextPart row layout) in HEAD"
provides:
  - "--control-edge-color token (var(--color-secondary)) under :root"
  - ".vaa-control-edge utility in un-sublayered @layer utilities"
  - "vaa-control-edge on inputContainerClass, textareaClass, MultipleTextPart rowInputClass, Select inputClass"
  - "measureControlBoundaryContrast(locator) and an optional measurer on measureBorderContrastInSchemes"
  - "contestantLoginPage.getEmailField/getPasswordField, contestantRegisterPage.getModeRadios/getCodeField"
  - "three contrast tests in contestant-entry-scan"
affects:
  - "200-04 adds the same measurement on an unshaded profile page"
  - "visual-regression baselines that contain forms are stale (Phase 206 sitting)"
tech-stack:
  added: []
  patterns:
    - "Contrast of a control measured at its visible boundary (own/ancestor border, else fill), never at the inner input's zero border"
key-files:
  created:
    - .planning/todos/pending/2026-11-28-dark-theme-custom-variables-never-apply.md
  modified:
    - apps/frontend/src/app.css
    - apps/frontend/src/lib/components/input/shared.ts
    - apps/frontend/src/lib/components/input/parts/MultipleTextPart.svelte
    - apps/frontend/src/lib/components/select/Select.svelte
    - tests/tests/utils/nonTextContrast.ts
    - tests/tests/fixtures/contestant/contestantLoginPage.fixture.ts
    - tests/tests/fixtures/contestant/contestantRegisterPage.fixture.ts
    - tests/tests/specs/contestant/contestant-entry-scan.spec.ts
decisions:
  - "Control edge colour is --control-edge-color: var(--color-secondary) under :root, following the DaisyUI prefersdark theme; 1px wide"
  - "The edge is one un-sublayered utility class .vaa-control-edge (class specificity), not DaisyUI's --border variable"
  - "Disabled and locked controls keep the edge (disabled:border-none removed from MultipleTextPart rowInputClass only)"
  - "The dead [data-theme='dark'] custom-variable block is filed as a todo, not fixed here"
metrics:
  completed: 2026-11-29
  tasks: 2
  commits: 2
---

# Phase 200 Plan 03: Control-edge token and boundary contrast tests Summary

Every text-like control (Input single-line rows, textareas, MultipleTextPart items, Select) now draws a 1px edge in `--control-edge-color` (= `--color-secondary`, so it follows the dark theme). Computed-contrast tests on the shaded entry screens measured 1.25 / 1.32 (fill only) and 1.00 (code field) before the change, and 4.60 / 4.72 and 5.74 / 6.25 after it.

## Pre-flight (before any edit)

```
$ d=.planning/workstreams/contestant-production/phases/199-correctness-fixes; for p in 199-02 199-03; do ...; done; echo preflight=pass
199-02 commits in HEAD history: 5
199-03 commits in HEAD history: 3
preflight=pass
```

**Phase 199 ordering observed:** the Phase 199 branch (199-01 to 199-06 complete) was merged into HEAD f26561be1 before this plan started. `shared.ts` and `MultipleTextPart.svelte` were re-read at that HEAD. 199-03's tokens in `rowInputClass` (`min-w-0 basis-full @min-[22rem]:basis-0`) are kept. `Input.svelte` is not touched by this plan: `git diff faa0b7800..HEAD --stat -- apps/frontend/src/lib/components/input/Input.svelte` is empty.

## Commits

| Task | Commit | Subject |
| ---- | ------ | ------- |
| 1 | faa0b7800 | test(200-03): measure the entry-screen control edges against the shaded frame |
| 2 | 803606d23 | feat(200-03): draw a secondary-derived edge on every text-like control |

## What was built

- **`nonTextContrast.ts`:** one internal `measureEdge(locator, mode)` holds the single `locator.evaluate` body (the canvas compositing is shared, not copied). `measureBorderContrast` calls it in `ownBorder` mode, with unchanged behaviour. The new exported `measureControlBoundaryContrast` calls it in `boundary` mode. That mode walks from the element up through its ancestors, stopping before the body, to the first element with a visible top border (width > 0, style not none/hidden, colour not fully transparent) or an opaque background. It measures that border, or else that fill, against the composited background of the element's ancestors. `measureBorderContrastInSchemes` takes an optional third `measure` argument, which defaults to `measureBorderContrast`, so the two existing callers are unchanged.
- **Fixtures:** `contestantLoginPage.getEmailField()` and `getPasswordField()`; `contestantRegisterPage.getModeRadios()` and `getCodeField()`. Each getter is listed in its fixture's docblock surface list, and none asserts anything.
- **`contestant-entry-scan.spec.ts`:** three tests built like the terms-checkbox test. Each one first pushes a `border-contrast` annotation for every scheme, then makes a hard `toBeGreaterThanOrEqual(NON_TEXT_CONTRAST_MINIMUM)` assertion for every scheme. The tests assert no exact ratio, and the header's "What it scans" paragraph now describes them.
- **`app.css`:** `--control-edge-color: var(--color-secondary);` sits in the `:root, [data-theme='light']` block, not in the dark block. `.vaa-control-edge { border-width: var(--border-width-md); border-style: solid; border-color: var(--control-edge-color); }` sits beside `:where(.checkbox)` in the un-sublayered `@layer utilities`, with a present-tense docblock.
- **Class strings:** `vaa-control-edge` is appended to `inputContainerClass` and `textareaClass` (each JSDoc gained one clause), to `rowInputClass` (with `disabled:border-none` removed) and to Select's `inputClass`. `inputClass` and `selectClass` in `shared.ts` are unchanged.
- **InputGroup:** joined rows are separate boxes, each with its own edge, kept apart by the existing `joinGap` (`gap-xs`). No doubled edge arises, so InputGroup is unchanged.
- **Todo:** `.planning/todos/pending/2026-11-28-dark-theme-custom-variables-never-apply.md`.

## E2E evidence

Every command below runs under `flock -o "$HOME/.openvaa-e2e-v2.lock"` (see Deviations). Each one re-points the shared stack at this checkout inside the same locked shell.

### Red run (Task 1, against today's CSS, HEAD faa0b7800)

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p200 && test -z "$(git status --porcelain -- apps packages tests)" && git rev-parse --short HEAD && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/200-03-red --no-db-reset --no-watch --project contestant-entry-scan'
```

`tests/e2e-runs/200-03-red`: wrapper exit 1, **45 passed, 2 failed** (47 including setup/teardown). Every existing contestant-entry-scan test passed. The run failed only on the new contrast assertions:
- `sign-in screen: the email and password fields have an edge of at least 3:1 in the light and the dark theme`: email light=1.25, dark=1.32; password light=1.25, dark=1.32.
- `registration screen: the code field has an edge of at least 3:1 in the light and the dark theme`: light=1.00, dark=1.00.
- `registration screen: the option radios have an edge of at least 3:1 in the light and the dark theme`: **passed** (light=8.33, dark=6.16). The radios already draw a 1px primary border, so this test needed the scratch negative control below.

**Why the code field reads 1.00 (not a helper fault):** `RegistrationCodeField` renders `Input` with `onShadedBg`, so the row fill is `--color-base-100`. The code panel sits inside the register screen's option block, which is also `bg-base-100` (the radio's 8.33 is primary against base-100). The row's fill therefore equals what it sits on, so the field has no visible boundary at all. The email field in the same run, measured by the same fill path, gives the expected 1.25 / 1.32. That shows the helper reads the row's fill and not the input's zero border. After the change the same field measures 5.74 / 6.25, the predicted secondary-on-base-100 values.

### Negative control for the radio test (scratch edit, reverted by trap)

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p200 && trap "git checkout HEAD -- apps/frontend/src/lib/components/input/Radio.svelte" EXIT; sed -i "s/'"'"'radio radio-primary border'"'"'/'"'"'radio radio-primary'"'"'/" apps/frontend/src/lib/components/input/Radio.svelte; grep -c "radio radio-primary border" apps/frontend/src/lib/components/input/Radio.svelte; (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/200-03-red-radio --no-db-reset --no-watch --project contestant-entry-scan'
```

The grep printed `0`. `tests/e2e-runs/200-03-red-radio`: wrapper exit 1, 44 passed, 3 failed. The radio test failed at light=1.00, dark=1.00, and the other two contrast tests failed as before. Afterwards `git diff HEAD -- apps/frontend/src/lib/components/input/Radio.svelte` is empty.

### Green run of contestant-entry-scan (Task 2, HEAD 803606d23, clean tree)

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p200 && test -z "$(git status --porcelain -- apps packages tests)" && git rev-parse --short HEAD && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/200-03-contestant-entry-scan --no-db-reset --no-watch --project contestant-entry-scan'
```

`tests/e2e-runs/200-03-contestant-entry-scan`: wrapper exit 0, **47 passed**, none failed, flaky or not run.

| Control | Red light / dark | Green light / dark |
| ------- | ---------------- | ------------------ |
| email field (sign-in, base-300 frame) | 1.25 / 1.32 | 4.60 / 4.72 |
| password field (sign-in) | 1.25 / 1.32 | 4.60 / 4.72 |
| code field (register, base-100 block) | 1.00 / 1.00 | 5.74 / 6.25 |
| first option radio (register) | 8.33 / 6.16 (control: 1.00 / 1.00) | 8.33 / 6.16 |

### Targeted closing run (covers the whole derived set)

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p200 && test -z "$(git status --porcelain -- apps packages tests)" && git rev-parse --short HEAD && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/200-03-perm-closed-project --no-db-reset --no-watch --project perm-closed-project'
```

`tests/e2e-runs/200-03-perm-closed-project`: started at HEAD 803606d23 (after the last code commit) on a clean tree. Wrapper exit 0, no void marker, stack restored ok. **764 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run** (42.7 min). Every count below matches the `--list` count for its project:
- a11y-smoke 20, admin-access 17, admin-account-flows 25, auth-service-contract 2, bank-auth 14, cold-entry-dataroot 3, cold-entry-dataroot-contestant 1, contestant-a11y-scan 36, contestant-code-registration 6, contestant-email-registration 17, contestant-entity-selection 48, contestant-entry-phone 28, **contestant-entry-scan 45**, contestant-identity-provider 44, contestant-journey 3, contestant-password-recovery 6, contestant-terms-gate-phone 2, eperm07-term-trigger 1, invitation-contract 16, invitation-landing 8, performance 1, voter-alliance 1, voter-dark-mode 1, voter-journey 2, voter-journey-mobile 1, voter-nominations 1, voter-pageview-only 1, voter-prefs-tracking 26, voter-results-redraw 5.
- Perm: perm-1e1cg1co 1, perm-2e-asymmetric 1, perm-2e-shared 2, perm-access-disable 3, perm-answers-locked 6, perm-closed-project 22, perm-contestant-nominations 104, perm-disable-allow-open 3, perm-disable-election-1co 1, perm-disable-election-2co 1, perm-disjoint-1co 2, perm-header-show-help 1, perm-hide-all-nominations 1, perm-hide-category-tags 1, perm-hide-election-tags 1, perm-hide-hero 1, perm-hide-if-missing-answers 1, perm-interactive-info 4, perm-localisation-positive 2, perm-missing-nominations 1, perm-not-located-2e2cg 5, perm-org-matching 3, perm-organization-editing 47, perm-per-app-notifications 2, perm-question-video 4, perm-show-feedback-survey 6, perm-startfromcg 6, perm-unnominated-entities 74.
- The rest of the 764 are setup, teardown and storage-cleanup projects, all passed.

This run covers every non-probe test, so in effect it is a full-suite run on HEAD 803606d23. It is not offered as the phase's closing full run, which belongs to 200-04 or the phase verification.

## Targeted-set derivation

(a) The plan's `git grep -lE "contestantProfilePage|…|AdminAppQuestionInfo" -- tests/tests/specs tests/tests/fixtures tests/tests/utils` listed **85 files** (saved in the scratchpad as `200-03/derive-a.txt`).

(b) A script followed each non-spec module to the files that import it by basename (`git grep -lE "/<basename>['\"]"` over specs, fixtures, utils and setup), repeated until only specs remained (108 module-to-importer lines). Specs reached:

```
_probes/defaultTemplateResults.probe.spec.ts, a11y/a11y-smoke, a11y/contestant-a11y, admin/admin-access, admin/admin-account-flows,
contestant/{code-registration, email-registration, entity-selection, entry-phone, entry-scan, identity-provider, journey, password-recovery, terms-gate-phone, terms-tracking},
contestant/invitation-contract, contestant/invitation-landing, perf/performance-budget,
perm/{1e1cg1co, 2e-asymmetric, 2e-shared, access-disable, answers-locked, closed-project, contestant-nominations/* (10 specs), disable-allow-open, disable-election-1co, disable-election-2co, disjoint-1co, header-show-help, hide-category-tags, hide-election-tags, hide-hero, hide-if-missing-answers, interactive-info, localisation-positive, missing-nominations, not-located-2e2cg, org-matching, organization-editing, per-app-notifications, question-video, show-feedback-survey, startfromcg, unnominated-entities},
visual/visual-regression, voter/{analytics-gpc, analytics-privacy, cold-entry-dataroot, eperm07-term-trigger, voter-alliance, voter-journey-mobile, voter-journey, voter-nominations, voter-pageview-only, voter-prefs-tracking, voter-results-redraw, voter-tracking-consent-free}
```

(c) `cd tests && npx playwright test --list --reporter=json | sed -n '/^{/,$p'` maps those specs to these projects: a11y-smoke, admin-access, admin-account-flows, cold-entry-dataroot, cold-entry-dataroot-contestant, contestant-a11y-scan, contestant-code-registration, contestant-email-registration, contestant-entity-selection, contestant-entry-phone, contestant-entry-scan, contestant-identity-provider, contestant-journey, contestant-password-recovery, contestant-terms-gate-phone, eperm07-term-trigger, invitation-contract, invitation-landing, performance, every perm-* project of the chain (27) plus perm-closed-project, voter-alliance, voter-journey, voter-journey-mobile, voter-nominations, voter-pageview-only, voter-prefs-tracking and voter-results-redraw. `perm-contestant-nominations/scans.spec.ts` lists its tests under `utils/themedAxeScans.ts`, inside project perm-contestant-nominations.

**Added:** `voter-dark-mode`. The plan names it, although the grep does not reach it.

**Excluded, each by a named line:** `_probes` (a @probe spec, excluded from `yarn test:e2e` by `--grep-invert @probe`); `visual-regression` (opt-in `PLAYWRIGHT_VISUAL`, so not in the listing); `analytics-consent-free` for `voter-tracking-consent-free.spec.ts` (opt-in `PLAYWRIGHT_ANALYTICS_STANDALONE`, so not in the listing). Every plan-named project is in the final set: perm-answers-locked, perm-unnominated-entities, perm-closed-project, contestant-identity-provider, voter-dark-mode, perm-not-located-2e2cg, perm-disjoint-1co, perm-2e-asymmetric, perm-1e1cg1co and admin-access.

**One run covers the set:** `npx playwright test --list --project perm-closed-project` lists **764 tests**, the whole non-probe suite, including every derived project and its setup and teardown. The derived set is the whole suite, and one wrapper run covers it, so it ran once rather than as about 60 per-project runs (Deviation 2). Because there are no per-project run dirs, the plan's `test -d tests/e2e-runs/200-03-$p` loop reports every project except contestant-entry-scan as "missing". The derivation line above is the reason.

## Test-count deltas and title pins

The baseline is the last listing before this plan, at PLAN_BASE f26561be1: **761** non-probe tests (`--grep-invert @probe`). After this plan the count is **764**. The orchestrator's prompt estimated 759 (750 + 199-03 +4 + 199-01 +4 + 200-02 +1). The listing shows the 750 base did not yet include 200-01's a11y-smoke +2 (`200-01-SUMMARY.md`: a11y-smoke 18 → 20): 750 + 4 + 4 + 1 + 2 = 761.

- **contestant-entry-scan: 42 → 45 (+3).** Title pins:
  - `sign-in screen: the email and password fields have an edge of at least 3:1 in the light and the dark theme`
  - `registration screen: the code field has an edge of at least 3:1 in the light and the dark theme`
  - `registration screen: the option radios have an edge of at least 3:1 in the light and the dark theme`
- **Every other derived project: 0.** Sibling deltas already in HEAD and counted in the baseline: a11y-smoke 20 (200-01 +2), contestant-a11y-scan 36 (200-02 +1), plus the 199-01 and 199-03 deltas named in their SUMMARYs.

## Planning-id gate

`git diff "$PLAN_BASE"..HEAD -- apps tests | grep -E '^\+' | grep -v '^+++' | grep -E 'Phase [0-9]|D-[0-9A-Z]|CR-[0-9]|A11Y-[0-9]|DISC-[0-9]|\.planning/|(^|[^0-9A-Fa-f-])[0-9]{3}(\.[0-9]+)?-[0-9]{2}([^0-9]|$)'` prints nothing.

## Other checks

- `yarn typecheck:tests`: exit 0. `yarn test:unit:tests nonTextContrast`: 3/3 pass, with the existing cases unchanged.
- `yarn eslint tests/tests/utils/nonTextContrast.ts tests/tests/fixtures/contestant tests/tests/specs/contestant/contestant-entry-scan.spec.ts`: exit 0.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. `yarn workspace @openvaa/frontend lint`: 0 errors. Its 1 warning is pre-existing and unrelated: an unused `state` argument in `IdentityProviderGate.svelte.test.ts:605`.
- Frontend vitest for `src/lib/components/input`, `src/lib/components/select` and `src/lib/contestant`: 44 files, 1174 tests pass.
- `yarn assert:comment-hygiene`: 0 violations.
- Greps: `--control-edge-color: var(--color-secondary)` appears once in app.css and 0 times in the dark block. `vaa-control-edge` appears 2 times in shared.ts, once in MultipleTextPart and once in Select. `disabled:border-none` appears 0 times in MultipleTextPart. `NON_TEXT_CONTRAST_MINIMUM` appears 5 times in the spec. Exact-ratio matchers appear 0 times.

## Discretion choices (from the plan objective)

- The edge colour `--control-edge-color: var(--color-secondary)` is set under `:root`, so it follows the `prefersdark` theme. A downstream instance that recolours `secondary` gets an edge in its own palette.
- The edge is 1px (`--border-width-md`).
- The mechanism is one `.vaa-control-edge` class with class specificity, in the un-sublayered utilities layer. DaisyUI's `--border` is not changed.
- Disabled and locked controls keep the edge.
- The dead `[data-theme='dark']` block is filed as a todo, not fixed.
- No `staticSettings` key is added.

## Deviations from Plan

1. **Lock substitution (orchestrator ruling, user-approved).** The plan prescribed `flock "$HOME/.openvaa-e2e.lock"`, which dockerd holds permanently. Every lock ran as `flock -o "$HOME/.openvaa-e2e-v2.lock" …`, and every run re-pointed the stack at this checkout inside the same locked shell (`yarn db:stop`, then `openvaa-stack-up`), as the orchestrator's wrapper form prescribes.
2. **One closure run instead of one run per project (shared-lock rule).** The derived set is the whole non-probe suite. `--project perm-closed-project` covers all 764 tests in one wrapper run, so the plan's ~16+ separate per-project runs became that single run plus the contestant-entry-scan green run.
3. **The code field's red ratio is 1.00, not about 1.25.** The plan treats exactly 1 as a sign of a helper fault. Here it is a real measurement: a base-100 row on a base-100 option block. The evidence is above (the email field read 1.25 / 1.32 through the same path, and the green value is 5.74 / 6.25). The helper was not changed.
4. **The test bodies push all annotations before the hard assertions.** In the two-field sign-in test, both fields' ratios are therefore recorded even when the first assertion fails. Otherwise the tests follow the terms-checkbox test's shape.

## Visual baselines

The opt-in `visual-regression` baselines that contain forms (contestant preview and any form screens) are now stale because of the new edge. They are carried to Phase 206's manual sitting, which also takes the visual sign-off of the edge.

## Known Stubs

None.

## Threat Flags

None. The change touches styling and read-only test measurement. The tests run signed out and submit no form (T-200-07 mitigated).

## Orchestrator record

The orchestrator owns STATE.md, ROADMAP.md and REQUIREMENTS.md. Please record:
- **REQUIREMENTS.md:** tick **A11Y-09** for the shaded entry screens (plan 200-04 adds the unshaded profile measurement; tick fully when 200-04 lands if the requirement is read as phase-wide).
- **ROADMAP.md:** Phase 200 has 3/4 plans complete (200-01, 200-02, 200-03). Success criterion 1 holds on the shaded entry screens: the computed-contrast tests were red before the edge existed and are green now, in both themes.
- **STATE.md decisions:**
  - Form-control edge: `--control-edge-color: var(--color-secondary)` under `:root`, drawn by the un-sublayered `.vaa-control-edge` utility on input rows, textareas, multiple-text items and Select. Disabled controls keep it.
  - A control's non-text contrast is measured with `measureControlBoundaryContrast`, which reads the visible boundary and not the inner input's border.
- **STATE.md, cross-phase test-count delta for the closing full run:** contestant-entry-scan +3 (titles above); every other project 0. The non-probe listing is now 764.
- **STATE.md, todos:** new pending todo `2026-11-28-dark-theme-custom-variables-never-apply.md`. The existing todo `2026-10-16-178-control-edge-contrast-on-the-shaded-page.md` is addressed by this plan for the entry screens; move it to done when 200-04 lands.

## Self-Check: PASSED

- Files exist: the four app files, the four test files, the todo and this SUMMARY.
- Commits exist on gsd/v2.18-phase-200: faa0b7800, 803606d23.
