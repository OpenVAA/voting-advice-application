---
phase: 252-low-attention-bug-fixes
plan: 05
subsystem: frontend
tags: [voter-intro, ssr, hydration, confirm-page, noscript, progressive-enhancement]

requires:
  - phase: 252-04
    provides: tests/e2e-runs/251-final as the reference full run (1029/1029), and the +1 of cold-entry-dataroot
provides:
  - the intro step list renders only once voterCtx.dataRoot.elections is non-empty, so a document load of /intro shows the same steps as a client-side entry
  - the confirm page's Continue is disabled until mount, hidden under (scripting: none), and a <noscript> submit of the same form replaces it without JavaScript
  - E2E cases in cold-entry-dataroot (+1) and invitation-landing (+2)
affects: [252-06 todo closure, 252-06 full run (+1 cold-entry-dataroot, +2 invitation-landing beyond 252-04's +1)]

tech-stack:
  added: []
  patterns:
    - "a page whose markup depends on the data root gates it on a direct voterCtx.dataRoot.<collection> read, so the server render, whose data root is empty, renders nothing in its place"
    - "a form button that must not post before hydration: disabled until onMount, Tailwind's noscript:hidden variant, and a <noscript> twin (Svelte renders <noscript> content on the server only)"

key-files:
  created: []
  modified:
    - apps/frontend/src/routes/(voters)/intro/+page.svelte
    - apps/frontend/src/routes/auth/confirm/+page.svelte
    - apps/frontend/src/routes/auth/confirm/page.svelte.test.ts
    - tests/tests/specs/voter/cold-entry-dataroot.spec.ts
    - tests/tests/specs/contestant/invitation-landing.spec.ts

key-decisions:
  - "The intro defect is on a document load, not on the client-side entry the todo described: the root load fills the data root before the front page renders, so home -> Start already shows the final list. The case compares the two entries' lists instead of counting <li>"
  - "The no-JS case is a guard: HEAD's plain form post already lands. Its red was taken with the <noscript> button removed"
  - "The early press is a dispatched click, so the test does not wait for the button to be enabled"

requirements-completed: [SC-5, SC-6]

duration: 75min
completed: 2026-12-14
---

# Phase 252 Plan 05: Intro step list and confirm-page early press Summary

**The intro step list now waits for the data root's elections, so a document load of `/intro` no longer shows the empty data root's steps. Continue on the confirm page is disabled until mount, so a press before hydration posts nothing. A `<noscript>` submit keeps the no-script path. Each fix has an E2E case that was red first.**

## Branch check (SC6)

After `git fetch`, `git diff HEAD...origin/<b>` over the five plan files, `authConfirmPage.fixture.ts` and `lib/components/button` is empty for `feat/voter-production-readiness`, `feat/admin-content-editing`, `akita-ship-wip` and `feat/v2.18-contestant-production`.

## Task Commits

1. **Task 1: the intro step list**: `37d9873a0` (test), `0e389a69f` (fix)
2. **Task 2: the confirm page**: `655787cd1` (tests), `d70a3cec0` (fix and unit test)
3. **Task 3: targeted runs**: this file

## Task 1: what the measurement showed

The plan's case was `go to /en, press Start, count <li>`. In `x-252-05-intro-notred-1-clientside` it passed at HEAD. The root `+layout.ts` awaits the election and constituency data, and the root layout's `$effect` provides them while the front page mounts. So on a client-side entry the data root is full before `/intro` renders, and the list renders once. Throttling `__data.json` could not change that, because the root load does not rerun on a client navigation, so the three runs and the throttle were not made.

A second case added a document load of `/intro` and still counted. It passed (`x-252-05-intro-notred-2-counts`). Two diagnostic runs (`x-252-05-intro-diag-1`, `-2`, uncommitted logging) showed why:

- The server render of `/intro` lists `Select an election | Enter your opinions | See the candidates… | Study them in detail`. That is the empty data root's list: `electionsSelectable` is true on an empty array and `constituenciesSelectable` is false.
- After hydration the document keeps that list for good, and never adds `Select your constituency`. The `e2e/base` elections have 2 and 4 constituencies, and a client-side entry shows the step. So the count does not change, 4 before and 4 after, but the list is wrong.

The committed case, `the intro step list is shown once, with the same steps on a client-side entry as on a document load`, records each list of `<li>` texts from the first parsed node on. It does this on a client-side entry from `/` and on a document load of the same path. It waits until each list has been unchanged for 1 s, then expects one list per entry and the two to be equal.

- **Red** (`252-05-intro-red`, exit 1): the document load's list lacked `Select your constituency`.
- **Fix**: `{#if voterCtx.dataRoot.elections.length > 0}` around the `<ol>`. It is a direct read with no alias. The server renders no list, and the list renders once after the data arrives.
- **Green** (`252-05-intro-green`, exit 0, 7/7).

## Task 2: the confirm page

- **Early press** (`a press of Continue before the page has hydrated posts nothing, and a press once it has signs in`). The test holds every `script` request back by 4 s and opens the link with `waitUntil: 'commit'`. It asserts that the page has not hydrated, which is the same focus-reset sign `waitForNavigationFocusReset` reads, and dispatches a click on Continue. It then waits until either a POST to `/auth/confirm` is seen or the page hydrates, and expects 0 posts. After that it presses through the fixture and lands on the Admin App's contestant list, signed in with the grant. Only a count of posts is kept, because the posted address holds the token. **Red** at HEAD (`252-05-confirm-red`): `Expected: 0, Received: 1`.
- **No JavaScript** (`in a browser without JavaScript > the page shows one Continue, and pressing it signs in`, `test.use({ javaScriptEnabled: false })`). The test expects exactly one visible button named Continue, read from the English message source, and that it is enabled. Pressing it must land on the contestant list address, with the session cookie for the user and the grant claimed. It passed at HEAD, because the plain form post already worked there, so it is a guard of the new markup. **Its red** (`252-05-confirm-noscript-red`, with the fix in place and only the `<noscript>` block removed): `toHaveCount(1)` received 0. That also proves that `noscript:hidden` hides the disabled JS button when scripting is off.
- **Fix**: `hydrated = $state(false)`, set in `onMount`, passed as `disabled={!hydrated}`, with `loading={submitting}` kept. The JS button gets `class="noscript:hidden"`, Tailwind 4's `@media (scripting: none)` variant. A `<noscript>` holds a `Button type="submit" form={formId} variant="main"` with the same localised label. Svelte 5 renders `<noscript>` content on the server only, because the client template leaves it empty, so a browser with scripts never sees a second button. The unit test (`enables Continue once the page has mounted`) checks that the button is enabled after a client mount and that the mount has one submit button.
- **Green** (`252-05-confirm-green`, 12/12).

Accessibility: the button is natively disabled only until mount, and Button gives it `tabindex=-1` meanwhile, which suits a button waiting for something in progress (Button's own doc). The no-script button is a real `<button>` with the same visible name. `a11y-smoke` and `contestant-a11y-scan` stayed green.

## Gates

- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
- Frontend `test:unit`: 455 files, 12215 passed, 33 skipped.
- `yarn lint:check`: exit 0.
- `yarn format:check`: clean.
- `yarn typecheck:tests`: clean.

## Targeted E2E (against tests/e2e-runs/251-final), all after the last code commit `d70a3cec0`

The projects served were mapped by grepping for the confirm page (`authConfirmPage`, `pressContinue`, `/auth/confirm`, `openMailedLink`, `invitationFlow`, the IdP and registration fixtures) and for intro (`voter-intro-steps`, `voterIntro`, `voterNavigation`, the voter-journey/views/questions/minimal-results fixtures). The `testMatch` of each project in `playwright.config.ts` then gave 46 projects. `contestant-identity-provider-matrix`'s closure (119 projects) holds 37 of them, and nine single runs cover the rest.

| Run dir | Project(s) | wrapper-exit | Result | Delta | Title pins |
|---|---|---|---|---|---|
| 252-05-contestant-identity-provider-matrix | 119 projects (all perm-*, contestant-*, admin-account-flows, admin-contestants, candidate-mail, voter-journey, voter-prefs-tracking, voter-pageview-only, …) | 0 | 903/903, 43.2 min, restore ok | 0 for all 119 | identical for all 119 |
| 252-05-a11y-smoke | a11y-smoke | 0 | 28/28 (26 in project) | 0 | identical |
| 252-05-cold-entry-dataroot | cold-entry-dataroot | 0 | 7/7 (5) | +2 (252-04's +1 and this plan's +1) | new: `the intro step list is shown once, with the same steps on a client-side entry as on a document load`; 252-04's `a data request carrying an expired session leaves the server answering` |
| 252-05-cold-entry-dataroot-contestant | cold-entry-dataroot-contestant | 0 | 5/5 (1) | 0 | identical |
| 252-05-invitation-contract | invitation-contract | 0 | 18/18 (16) | 0 | identical |
| 252-05-invitation-landing | invitation-landing | 0 | 12/12 (10) | +2 | new: `a mailed link on the confirm page > a press of Continue before the page has hydrated posts nothing, and a press once it has signs in`; `a mailed link on the confirm page > in a browser without JavaScript > the page shows one Continue, and pressing it signs in` |
| 252-05-voter-alliance | voter-alliance | 0 | 3/3 (1) | 0 | identical |
| 252-05-voter-journey-mobile | voter-journey-mobile | 0 | 3/3 (1) | 0 | identical |
| 252-05-voter-nominations | voter-nominations | 0 | 3/3 (1) | 0 | identical |
| 252-05-voter-results-redraw | voter-results-redraw | 0 | 7/7 (5) | 0 | identical |

There is no void marker in any run. The `x-` prefixed directories are evidence of the measurement above and are not gate runs. `x-252-05-intro-diag-2` began 2 s before `x-252-05-intro-diag-1`'s restore ended: two runs overlapped by mistake, and only diagnostics came from them.

For 252-06's full run, this plan adds +1 to cold-entry-dataroot and +2 to invitation-landing. 252-04 added +1 to cold-entry-dataroot.

## Deviations from Plan

**1. [Rule 1 - Bug] The intro case compares lists across two entries instead of counting `<li>` on a client-side entry.** The plan's count-based client-side case could not be red. The data root is full before the front page renders, and on the base dataset the empty and full lists both have 4 items. The defect is real but sits elsewhere: a document load keeps the empty data root's steps. The test title differs from the plan's (`client-side entry to /intro shows the step list with its final count only`). The new title is pinned above. The plan's three repeat runs and the `__data.json` throttle were not made, because the mechanism rules them out.

**2. The early press is `dispatchEvent('click')`, not `click({ force: true })`.** The project's ESLint config warns on `force`. A dispatched click on an enabled submit button posts the form (red at HEAD), and on a disabled one it does nothing.

**3. invitation-landing was re-run after the last commit** (`252-05-invitation-landing`). `252-05-confirm-green` used the same tree, but it ran before the commit.

## Known residue

- `VoterNav.svelte` reads the same `voterCtx.electionsSelectable` / `constituenciesSelectable` with no gate. At HEAD the intro list stayed on the empty data root's steps after hydration even though the data root was filled. Why those two context deriveds did not update after a document load was not diagnosed here: the gate sidesteps it, because the list's first read now comes after the data. Whether the nav menu shows the same stale list after a document load was not measured. It is logged in `deferred-items.md`.
- The todo's file names `authConfirmPage.fixture.ts`. The fixture is unchanged and `pressContinue` still waits for hydration, as the plan says.

## Known Stubs

None.

## Threat Flags

None. T-252-09 is mitigated: the early-press case asserts that no POST is made before hydration. T-252-10 is accepted: the noscript button posts the same form to the same action.

## Self-Check: PASSED
