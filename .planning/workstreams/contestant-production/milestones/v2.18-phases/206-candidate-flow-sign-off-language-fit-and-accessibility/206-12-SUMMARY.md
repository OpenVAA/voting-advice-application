---
phase: 206-candidate-flow-sign-off-language-fit-and-accessibility
plan: 12
subsystem: frontend-components
tags: [a11y, A11Y-08, F-01, button, e2e]
requires:
  - "206-10 (F-01, Ruling 2)"
  - "206-11"
provides:
  - "Button role per element: <a href> link (no role attribute), disabled/loading <a> role=link + aria-disabled, <button> role=button, caller's role wins"
  - "every href-Button role locator moved to link; five red runs with the old role planted; covering run 1018/1018"
affects: [206-13]
tech-stack:
  added: []
  patterns:
    - "red plant scoped per control in a product component (text, test id or icon), closure-checked before each run"
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-12-inventory.md
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-12-runs.md
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-12-red.sh
  modified:
    - apps/frontend/src/lib/components/button/Button.svelte
    - apps/frontend/src/lib/components/button/Button.svelte.test.ts
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/button/Button/+page.md
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/page.svelte.test.ts
    - tests/tests/fixtures/admin/adminLoginPage.fixture.ts
    - tests/tests/fixtures/contestant/contestantHomePage.fixture.ts
    - tests/tests/fixtures/contestant/contestantNoQuestionsPage.fixture.ts
    - tests/tests/fixtures/shared/screenShape.fixture.ts
    - tests/tests/specs/admin/admin-access.spec.ts
    - tests/tests/specs/admin/admin-contestants.spec.ts
    - tests/tests/specs/perm/perm-closed-project.spec.ts
    - tests/tests/specs/perm/perm-organization-editing.spec.ts
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/deferred-items.md
decisions:
  - "206-12: no href Button acts as a button (SurveyButton's onclick only tracks and lets the link open), so no call site passes role=\"button\""
  - "206-12: a disabled or loading <a> Button names role=\"link\" itself, so it stays a disabled link in the accessibility tree and toBeDisabled() holds"
  - "206-12: 'Jobs Monitoring' is proven red only through expectAdminHome in admin-account-flows and invitation-landing; admin-access, perm-closed-project and the perm-candidate-editing setup hold the admin anchor projects in their closures, so a text-scoped plant there makes the target did-not-run"
metrics:
  duration: "about 3 h 15 min (most of it E2E runs)"
  completed: 2026-12-08
  tasks: 3
  files: 16
---

# Phase 206 Plan 12: a Button with an href is announced as a link Summary

F-01 (Ruling 2) is fixed. `Button.svelte` derives `elementRole`: `'button'` on the `<button>` element, no role on an `<a href>` (so its implicit role is link), and `'link'` on a disabled or loading `<a>`, whose `href` is dropped. A caller's own `role` still wins. Six unit cases pin this, and they were seen red first. Every test that found a navigating Button as a button now finds it as a link. Each moved locator's control was seen red with the old role planted back. The covering run `perm-closed-project` was 1018/1018, scan projects included.

## Tasks

| Task | Commit | Outcome |
|---|---|---|
| 1. Inventory, red unit tests, role change | `a91a4c81e` (test), `c627eee91` (fix) | Table 1 lists 72 `href` Buttons in 45 files; all of them navigate, none acts. 3 of the 6 new cases were red on the old Button (`<a href>`, disabled `<a>`, loading `<a>`); after the fix, 23/23 pass. The docblock and the generated Button page now say a caller passes `role="button"` when its `href` Button acts. svelte-check reports 0 errors and 0 warnings (the `svelte-ignore` still covers the element). |
| 2. Move the locators | `996a200f1`, `3f80765d5` | Moved to link: 'Jobs Monitoring' (`admin-access.spec.ts:94`, `adminLoginPage.fixture.ts:166,268`, `perm-closed-project.spec.ts:155`), 'Contestants' (`admin-contestants.spec.ts:219`), the email task row (`contestantHomePage.fixture.ts:349`) and the no-questions Return (`contestantNoQuestionsPage.fixture.ts:62`). `screenShape.fixture.ts:78` gained `[role="link"]`. In the contestant home unit test, 8 assertions now read the role per element. One E2E title was renamed (two lines in the list). |
| 3. Red and green runs | `894458fd6` | 5 red runs, each `--red` PASS with 0 did not run. The covering run was 1018/1018 and every project matched `207-full` plus the deltas. |

## Runs

- `tests/e2e-runs/206-12-red-admin-contestants`: 1 failed at `admin-contestants.spec.ts:219`; 3 total, 0 did not run.
- `tests/e2e-runs/206-12-red-admin-account-flows`: 1 failed at `adminLoginPage.fixture.ts:166`; 3 total.
- `tests/e2e-runs/206-12-red-invitation-landing`: 1 failed at `adminLoginPage.fixture.ts:166`; 3 total.
- `tests/e2e-runs/206-12-red-contestant-identity-provider`: 3 failed at `contestantHomePage.fixture.ts:349`; 853 total, 850 passed.
- `tests/e2e-runs/206-12-red-perm-organization-editing`: 5 failed at `contestantNoQuestionsPage.fixture.ts:62`; 495 total, 490 passed.
- `tests/e2e-runs/206-12-perm-closed-project` (covering, green): 1018/1018 in 62.1 min. `contestant-entry-scan` 45, `contestant-a11y-scan` 41 and `a11y-smoke` 20 were all green.

Counts: `207-full` was 1017. `perm-candidate-editing` +1 since then (`656ffd9fa`) and this plan +0 give 1018 expected; the run had 1018. Title pin: 0 added, 0 removed, and 1 title renamed at both widths: `perm-organization-editing … phone: the page for an entity with no opinion question fits the viewport, and its button is of full size` became `… and its Return link is of full size`.

Commands as run (all under `flock -o "$HOME/.openvaa-e2e-v2.lock"`) are quoted in `evidence/206-12-runs.md`.

Contestant-dir check: `git log --oneline cd333bd66..HEAD -- apps/frontend/src/routes/contestant/ apps/frontend/src/lib/contexts/contestant/ apps/frontend/src/lib/contestant/ apps/frontend/src/lib/components/` listed 31 commits, the latest `8ffec9705`. The change was applied on top of HEAD, after `d96392bea` (`disabledReasonId`).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Stale compiled Paraglide messages**
- **Found during:** Task 1 (the frontend unit suite)
- **Issue:** `compiledMessages.test.ts` failed 58 cases, because the generated `src/lib/paraglide` output (git-ignored) was older than the catalogue.
- **Fix:** ran `yarn workspace @openvaa/frontend paraglide:compile`. No tracked file changed.

**2. [Rule 1 - Bug] The no-questions page's E2E title and size message called its Return a button**
- **Found during:** Task 3 (mapping the moved tests)
- **Fix:** renamed the title to `… its Return link is of full size` and changed the size check's label to "the Return link". Recorded in the title pin.
- **Commit:** `3f80765d5`

**3. Generated docs: only the Button page was kept**
- `yarn docs:components` plus `move-generated.ts` also rewrote 46 other committed pages and added an untracked `actAsBanner` page. Those pages had drifted from their docstrings before this plan. I reverted them and logged them in `deferred-items.md`.

**4. The plant for the email task row matches the `mail` icon, not text or a test id**
- The row's text contains the address and it has no test id. It is the one `href` Button with `icon="mail"` (inventory Table 1).

**5. 'Jobs Monitoring' has no red run in admin-access, perm-closed-project or the setup project**
- The plan's fallback was a red run of `data-setup-perm-candidate-editing`. That fallback is not possible: the setup's closure, like the closures of `admin-access` and `perm-closed-project`, holds `admin-account-flows`, `admin-contestants` and `admin-nomination-review`. Those projects sign in through `expectAdminHome`. A 'Jobs Monitoring' plant stops them and leaves the target "did not run".
- What was proven: the control is seen red through `adminLoginPage.fixture.ts:166` (the locator the setup uses) in `admin-account-flows` and `invitation-landing`, whose closures are only the base setup. `admin-access.spec.ts:94`, `adminLoginPage.fixture.ts:268` and `perm-closed-project.spec.ts:155` use the same `getByRole('link', { name: 'Jobs Monitoring' })`. They were not seen red in a run of their own, and they are green in the covering run. Details are in the inventory, Table 3.

**6. Unit-test title renamed**
- In the contestant home unit test, `puts every status sentence inside a button, …` became `… inside its row’s link or button, …` in both describes. The rows are a mix of links and buttons, and each row's role is asserted for its own element.

## Known Stubs

None.

## Next

Plan 13 makes the phase's full-suite run. No code commit sits between this plan's covering run (`3f80765d5`) and that run.

## Self-Check: PASSED

- Files: `Button.svelte`, `Button.svelte.test.ts`, the three evidence files and this SUMMARY all exist.
- Commits: `a91a4c81e`, `c627eee91`, `996a200f1`, `3f80765d5` and `894458fd6` are all in `git log`.
- Gate order: the `test(206-12)` commit `a91a4c81e` comes before `fix(206-12)` `c627eee91`.
