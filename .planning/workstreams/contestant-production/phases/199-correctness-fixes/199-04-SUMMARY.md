---
phase: 199-correctness-fixes
plan: 04
subsystem: frontend-layout
tags: [a11y, keyboard, drawer, escape, focus]
requires: ["199-02"]
provides:
  - "Escape closes the navigation drawer and returns focus to the menu button (shared Layout, all three apps)"
  - "hasOpenDialog() on the open-dialog stack"
  - "navMenu.closeNavByEscape() E2E step"
affects: [apps/frontend/src/lib/layouts/main, apps/frontend/src/lib/components/modal, tests/tests/fixtures/shared]
tech-stack:
  added: []
  patterns: ["<svelte:window onkeydown> after the modals' document listeners, guarded by defaultPrevented and hasOpenDialog()"]
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/layouts/main/Layout.svelte
    - apps/frontend/src/lib/components/modal/openDialogs.ts
    - apps/frontend/src/lib/layouts/main/Layout.svelte.test.ts
    - tests/tests/fixtures/shared/navMenu.fixture.ts
    - tests/tests/specs/contestant/contestant-journey.spec.ts
decisions:
  - "FIX-08: the shared Layout closes the open drawer on Escape from a window keydown listener (after the modals' document listeners), skipping a defaultPrevented key and any open modal (hasOpenDialog()); Term.svelte unchanged"
metrics:
  duration: "about 65 min (about 15 min waiting on the shared lock, 43 min of locked E2E)"
  completed: 2026-11-29
requirements-completed: [FIX-08]
---

# Phase 199 Plan 04: Escape closes the navigation drawer Summary

The shared `Layout.svelte` closes the open navigation drawer on Escape, using a `<svelte:window onkeydown>` handler that goes through `closeDrawer()`, so focus returns to the menu button. It does nothing when the drawer is closed, when another handler has already taken the key (`defaultPrevented`), or while a modal is open (the new `hasOpenDialog()`). Component tests pin this, and so do the two journey Escape presses, now `closeNavByEscape()`. All were seen red first.

## Tasks and commits

| Task | Commit | Subject |
|------|--------|---------|
| 1 RED | 2622c7101 | test(199-04): add failing Layout tests for closing the drawer on Escape |
| 1 GREEN | efc39bf4f | feat(199-04): close the navigation drawer on Escape |
| 2 | 901a6d681 | test(199-04): close the drawer with Escape in the contestant journey |

Plan start commit: 125180528.

## Task 1 evidence

- **RED:** `cd apps/frontend && yarn vitest run src/lib/layouts/main/ src/lib/components/modal/` gave 3 failed and 55 passed. The three failures:
  - Escape closes the open drawer (`aria-expanded` stayed `true`).
  - The modal case (after the dialog was removed, Escape did not close the drawer).
  - `hasOpenDialog is not a function`.
- The closed-drawer and taken-key cases passed in RED, as expected: they assert that nothing happens.
- **GREEN:** the same command passes 58/58 (6 files). `yarn check` reports 0 errors and 0 warnings in 2481 files. eslint and prettier are clean on the three files.
- **Acceptance greps:**
  - `<svelte:window onkeydown={handleKeydown}`: 1.
  - `export function hasOpenDialog`: 1.
  - `Phase [0-9]+|has always called` in the test: 0.
  - `view-transition-name` in Layout.svelte: 0, unchanged from HEAD.
- The test header is rewritten in the present tense. It lists the close paths (close item, overlay, Escape) and the three guards, and the "Phase 169" narrative is gone.

## Task 2 evidence

### Spec edits
- `navMenu.fixture.ts`: adds `closeNavByEscape()` to the interface (with TSDoc), the implementation and the Surface docblock. The implementation presses Escape, then asserts `menu` hidden and `toggle` focused. The sentence "The Escape key does not close the drawer." is deleted.
- `contestant-journey.spec.ts`: the Escape in step 2.5 and the one in step 19.5 become `await navMenu.closeNavByEscape();`.
- Greps: `closeNavByEscape` in the journey prints 2. "The Escape key does not close the drawer" prints 0. `npx eslint` on both files exits 0.

### Other Escape presses checked
`grep -rn "press('Escape')" tests/tests/specs`:
- `perm-1e1cg1co.spec.ts:30` and `perm-disable-election-1co.spec.ts:29`: the Escape is the last statement of the test. No later step expects the drawer open, so the specs are **not edited**. Both projects are green in the closure run below.
- The rest target a modal or drawer-host dialog while the nav drawer is closed, so the new handler is inert there (`isDrawerOpen` is false, and the modal also prevents the key and is on the stack). No edits:
  - `perm-interactive-info` (popup)
  - `perm-localisation-positive` (entity dialog)
  - `voter-prefs-tracking` (consent prompt and results drawer)
  - `voter-results-redraw`, `voter-alliance`, `voter-journey` and `voter-journey-mobile` (entity drawer or dialogs, combobox)

### Targeted-project derivation
- (a) `git grep -lE "layouts/main|\$layouts['/]" -- apps/frontend/src ':!*test*'` lists, among others:
  - `routes/+layout.svelte`, which imports only `MaintenancePage`
  - `routes/(voters)/+layout.svelte` and `routes/admin/+layout.svelte`, which import `{ Layout, MaintenancePage } from '$layouts/main'`
  - several voter and admin pages and account screens, which import other members of the barrel
- The pathspec `':!*test*'` also excludes `routes/contestant/+layout.svelte`, because "contestant" contains "test". A direct grep shows it: `routes/contestant/+layout.svelte:21: import { Layout, MaintenancePage } from '$layouts/main';` and `:97 <Layout {menuId} bind:isDrawerOpen>`. `<Layout` is rendered exactly by the voter, contestant and admin root layouts.
- (b) Every page of the three apps renders through the shared `Layout`, so every spec reaches it.
- (c) `cd tests && npx playwright test --list --reporter=json` lists 760 tests in 130 projects: 758 non-probe tests plus `_probes` 2. That is the last full-listing count of 758 (750 + 199-03 +4 + 199-01 +4). The full per-project list is in `/tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/199-04/counts.txt`.
- The targeted set is therefore every spec project of the suite, i.e. every listed project except `auth-setup`, `storage-cleanup`, `_probes` and the `data-setup-*` / `data-teardown-*` projects.

### E2E: one locked shell, RED then the GREEN closure run
Before the run, `git status --porcelain -- apps packages tests` was empty and HEAD was 901a6d681. No plan in this worktree had an open red window: 199-01, 199-02, 199-03 and 199-05 are complete, with their fixes committed. The command, exactly as run:

```
cd /home/user/vaa-wt/p199 && git status --porcelain -- apps packages tests; git rev-parse --short HEAD; date -u +%FT%TZ; flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p199 && F=apps/frontend/src/lib/layouts/main/Layout.svelte && echo "in-lock porcelain=[$(git status --porcelain -- apps packages tests)] head=$(git rev-parse --short HEAD) at $(date -u +%FT%TZ)" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && ( trap "git checkout -- $F" EXIT; git show 125180528:$F > $F && echo "red layout swapped: $(git diff --stat HEAD -- $F | tail -1)" && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-04-red --no-db-reset --no-watch --project contestant-journey; echo "red exit=$?" ) ; echo "after-red porcelain=[$(git status --porcelain -- apps packages tests)] head=$(git rev-parse --short HEAD) at $(date -u +%FT%TZ)" && test -z "$(git status --porcelain -- apps packages tests)" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-04-perm-closed-project --no-db-reset --no-watch --project perm-closed-project; echo "green exit=$?"' > /tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/199-04/e2e.log 2>&1; echo exit=$?
```

- The in-lock line read `in-lock porcelain=[] head=901a6d681 at 2026-11-29T02:33:04Z`. The swap line read `red layout swapped: 1 file changed, 17 deletions(-)`.
- **RED** (`tests/e2e-runs/199-04-red`): `wrapper-exit` 1, with 1 failed, 2 did not run and 4 passed. The failure is at the first `closeNavByEscape()`, in step 2.5 "candidate nav-menu logged-out item set":
  - `expect(getByTestId('nav-menu')).toBeHidden()`: received visible, at `fixtures/shared/navMenu.fixture.ts:165`.
  - The two "did not run" tests are the journey's dependents.
- After the red run the trap restored the file: `after-red porcelain=[] head=901a6d681 at 2026-11-29T02:34:55Z`. `git diff HEAD -- apps/frontend/src/lib/layouts/main/Layout.svelte` is empty.
- **GREEN** (`tests/e2e-runs/199-04-perm-closed-project`), on HEAD 901a6d681 (`head` file 901a6d6812e5…):
  - `wrapper-exit` 0, **758 passed** (41.0 min).
  - `results.json` stats: expected 758, unexpected 0, flaky 0, skipped 0.
  - Preflight: 0 failures. There is no `VOID-host-suspend.txt`.

## Test-count deltas and title pins

- This plan's delta is **0 in every project**. The assertions sit inside existing tests (`contestant-journey` › `full contestant journey end-to-end`), and no titles change.
- **Expected total:** the last full listing (750) plus 199-02's 0, 199-03's +4 (contestant-entry-phone) and 199-01's +4 (perm-unnominated-entities), each from its SUMMARY in HEAD, plus 199-05's 0 and this plan's 0. That gives 758, and the run counted 758.
- Sample per-project counts in `results.json`, all matching the listing: contestant-journey 3, perm-1e1cg1co 1, perm-disable-election-1co 1, voter-prefs-tracking 26, perm-unnominated-entities 74, contestant-entry-phone 28, admin-access 17, voter-journey 2.

## Deviations from Plan

### Auto-fixed issues

**1. [Rule 3 - Blocking] eslint `func-style` in the new test.** The capturing listener `const takeEscape = (e) => …` became a module-level function declaration. Because this was after the RED commit, the lint fix went into the GREEN commit efc39bf4f, as its message says.

### Orchestrator-sanctioned changes

**2. Lock substitution.** Every `flock "$HOME/.openvaa-e2e.lock" …` in the plan ran as `flock -o "$HOME/.openvaa-e2e-v2.lock" …`, in the orchestrator's one-shell form (`yarn db:stop`, `openvaa-stack-up`, then the wrapper). The stack start ran inside the same locked shell, so there was no separate `openvaa-stack-up` command.

**3. One closure run instead of one run per project.**
- The derivation reaches every spec project. `--project perm-closed-project` pulls in all 758 non-probe tests (199-05 measured this, and this run confirms it), so one run covers the whole derived set. Per-project runs would have been many whole-suite-sized runs, which the prompt forbids.
- The RED run and the GREEN run shared one locked shell, so no other plan could serve between them.
- This run is **not** the phase's closing full run.

**4. Commands ran in `/home/user/vaa-wt/p199`.** The plan's `<verify>` blocks name `/home/user/voting-advice-application`.

**5. Derivation pathspec quirk (record only).** The plan's `':!*test*'` pathspec hides `routes/contestant/+layout.svelte`. A direct grep confirms it renders `<Layout>`, and this does not change the targeted set.

## Threat model

T-199-07 is mitigated in code. The handler returns on `e.defaultPrevented || hasOpenDialog()`, and the component tests cover both the taken-key case and the open-modal case.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/layouts/main/Layout.svelte, apps/frontend/src/lib/components/modal/openDialogs.ts, apps/frontend/src/lib/layouts/main/Layout.svelte.test.ts, tests/tests/fixtures/shared/navMenu.fixture.ts, tests/tests/specs/contestant/contestant-journey.spec.ts
- FOUND commits: 2622c7101, efc39bf4f, 901a6d681
- FOUND run dirs: tests/e2e-runs/199-04-red (exit 1, fails at closeNavByEscape), tests/e2e-runs/199-04-perm-closed-project (exit 0, 758/758)
- Comment-hygiene grep over `git diff 125180528 -- apps/frontend/src tests/tests` prints nothing.

## Orchestrator record

- **REQUIREMENTS.md:** tick FIX-08.
- **ROADMAP.md:** phase 199, plan 199-04 complete.
- **STATE.md:**
  - Add the decision: "FIX-08: the shared Layout closes the open drawer on Escape from a `<svelte:window onkeydown>` listener (it runs after the modals' document listeners), skipping a `defaultPrevented` key and any open modal via the new `openDialogs.hasOpenDialog()`; focus returns to the menu button through `closeDrawer()`. Term.svelte is unchanged: one Escape may dismiss a Term popup and the drawer together."
  - Record the metric: 199-04, about 65 min, 3 tasks commits, 5 files.
- **Test-count deltas for sibling plans and the phase-closing run to sum:** 0 in every project. A green closure run at HEAD 901a6d681 covered 758/758 in `tests/e2e-runs/199-04-perm-closed-project`.
