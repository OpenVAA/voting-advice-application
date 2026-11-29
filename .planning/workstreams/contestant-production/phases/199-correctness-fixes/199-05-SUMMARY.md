---
phase: 199-correctness-fixes
plan: 05
subsystem: ui
tags: [svelte5, info-answer, link-list, xss, dompurify, vitest]

requires: []
provides:
  - "formatLinkListItem(item) formats the item it is given: each link-list item renders as its own sanitised link"
  - "InfoAnswer.svelte.test.ts: component tests for two links, one link, invalid items and a hostile item"
affects: [voter results list and entity details, contestant preview]

tech-stack:
  added: []
  patterns:
    - "Component test of InfoAnswer with a real MultipleTextQuestion (subtype linkList), so the question's own formatAnswer calls the per-item map"

key-files:
  created:
    - apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte.test.ts
  modified:
    - apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte

key-decisions:
  - "Kept the @html rendering with checkUrl per item and sanitizeHtml on the joined HTML (the minimal fix, 199-RESEARCH Open Question 2). DOMPurify still strips target=_blank from these anchors, which is existing behaviour."
  - "One dependency-closure run (--project perm-closed-project, 758 tests, the whole non-probe suite) covers the derived set, which reaches effectively every voter, perm and contestant project"

requirements-completed: [FIX-09]

duration: 50min
completed: 2026-11-29
---

# Phase 199 Plan 05: Link-list answers render one link per item (FIX-09) Summary

**`formatLinkListItem` now formats the item it is given instead of re-formatting the whole answer. A candidate's link-list answer with two or more links renders one link per item, each with its own `href` and domain text. An invalid item renders nothing and leaves the valid ones in place. `checkUrl` still runs per item and `sanitizeHtml` still runs on the joined HTML. Four component tests pin this, two of them seen red first.**

## Performance

- **Duration:** about 50 min, 45 of them the closure E2E run
- **Started:** 2026-11-29T01:27Z
- **Completed:** 2026-11-29T02:17Z
- **Tasks:** 2/2
- **Files modified:** 2

## Accomplishments

- FIX-09 holds. Before the fix, a two-link answer was joined into one string that `checkUrl` could not parse, so every item rendered empty (0 anchors). After the fix, there is one anchor per valid item.
- Threat T-199-08 stays mitigated. `javascript:alert(1)` and `not a url` render no link, and an item carrying `"onmouseover="alert(1)` produces no element with an `onmouseover` attribute. `URL` percent-encodes the quote, and DOMPurify runs on the result.

## Task Commits

1. **Task 1: Component tests for the link list (red).** `1f4e7ccc0` (test)
2. **Task 2: Format each item (green).** `f0392774c` (fix)

## Evidence

### RED (Task 1)

`cd /home/user/vaa-wt/p199/apps/frontend && yarn vitest run src/lib/components/infoAnswer/InfoAnswer.svelte.test.ts`: exit 1, 2 failed and 2 passed.

- `renders one link per item, each with its own href and text`: `AssertionError: expected [] to have a length of 2 but got +0`
- `renders no link for an invalid item and keeps the valid ones`: `AssertionError: expected [] to deeply equal [ 'https://alpha.example/', …(1) ]`
- The one-link and hostile cases passed, as the plan allows. A single-item answer formats to that item's URL either way.

### GREEN (Task 2)

- `yarn vitest run src/lib/components/infoAnswer/`: 4/4 passed.
- `yarn check`: `2481 FILES 0 ERRORS 0 WARNINGS`.
- `npx eslint src/lib/components/infoAnswer/` and `npx prettier --check src/lib/components/infoAnswer/`: clean.
- `grep -c "function formatLinkListItem(item: string): string"` prints 1.
- `sanitizeHtml(` count: 3 at HEAD~ and 3 now (unchanged).
- Comment-hygiene grep over `git diff 8fd4bd8c2 -- apps/frontend/src tests/tests` prints nothing.

### Targeted E2E (after the last code commit)

Started on HEAD f0392774c. Before the run and inside the lock, `git status --porcelain -- apps packages tests` printed nothing. No plan in this worktree had an open red window: 199-01, 199-02 and 199-03 are complete with their fixes committed.

```
cd /home/user/vaa-wt/p199 && git status --porcelain -- apps packages tests; git rev-parse --short HEAD; date -u +%FT%TZ; flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p199 && echo "in-lock porcelain=[$(git status --porcelain -- apps packages tests)] head=$(git rev-parse --short HEAD) at $(date -u +%FT%TZ)" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-05-perm-closed-project --no-db-reset --no-watch --project perm-closed-project' > /tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/199-05/green.log 2>&1; echo exit=$?
```

- The in-lock line read `in-lock porcelain=[] head=f0392774c at 2026-11-29T01:31:50Z`.
- Run dir `tests/e2e-runs/199-05-perm-closed-project`. Exit 0, and `wrapper-exit` is 0. The `head` file reads f0392774c4e1…. There is no `VOID-host-suspend.txt`.
- **758 passed (43.0m).** `results.json` stats: expected 758, unexpected 0, skipped 0, flaky 0, over 129 projects.
- The stack restore printed `restore: ok`.

## Project derivation

**(a) Importers, walked up to routes.**

- `git grep -lE "infoAnswer|InfoAnswer" -- apps/frontend/src ':!*test*'` lists `EntityCard.svelte`, `EntityInfo.svelte` and `utils/entityCards.ts`.
- `git grep -lE "<name>"` over EntityCard, EntityInfo, entityCards, then EntityDetails, EntityList, EntityChildren, getAllianceSummary, openEntityDrawer, drawerHostState, EntityListWithControls and DrawerHost reaches these routes:
  - `routes/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/[[entity=etSg]]/[[id]]/+page.svelte` (results list and entity drawer)
  - `routes/(voters)/nominations/+page.svelte`
  - `routes/(voters)/+layout.svelte`, through `DrawerHost`, which renders `EntityDetails` for the whole voter app
  - `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/preview/+page.svelte` (imports `EntityDetails`)

**(b) Specs reaching them.** `git grep -lE "results|nominations|preview|ROUTE\.(Results|Nominations|.*Preview)|Preview" -- tests/tests/specs tests/tests/fixtures` matches:

- every voter spec
- a11y-smoke and contestant-a11y
- contestant-journey and contestant-entity-selection
- perf
- visual
- almost every perm spec, plus the fixtures that the other contestant and perm specs import (contestantPreviewPage, contestantEntityPages, navMenu, perm-*)

**(c) Projects.** `cd tests && npx playwright test --list --reporter=json` (760 tests, including 2 `_probes`).

The derivation reaches effectively every voter, perm and contestant project, as the plan foresaw ("the results list is the voter app's main page"). It includes every project the plan names: voter-journey, voter-journey-mobile, voter-results-redraw, voter-alliance, voter-nominations, cold-entry-dataroot, contestant-journey and perm-unnominated-entities. So the plan's own rule applies: run them all.

`npx playwright test --list --grep-invert @probe --project perm-closed-project` prints `Total: 758 tests in 140 files`, the whole non-probe suite, as 199-02 measured. That one run covers the derived set.

## Test-count deltas and title pins

- This plan adds no E2E test. The delta is 0 in every project, because no seeded dataset holds a `linkList` question and the component tests carry the proof.
- **Expected total:** the last full listing (750) plus 199-02's 0, 199-03's +4 (contestant-entry-phone) and 199-01's +4 (perm-unnominated-entities), each from its SUMMARY in HEAD, plus this plan's 0. That gives 758. The run counted 758.
- Named-project counts in `results.json`, each matching expected: voter-journey 2, voter-journey-mobile 1, voter-results-redraw 5, voter-alliance 1, voter-nominations 1, cold-entry-dataroot 3, contestant-journey 3, perm-unnominated-entities 74, a11y-smoke 18, perm-closed-project 22, perm-contestant-nominations 104, perm-organization-editing 47, contestant-entity-selection 48, voter-prefs-tracking 26, contestant-a11y-scan 35.
- New vitest titles, all in `InfoAnswer.svelte.test.ts`, under `InfoAnswer with a link-list answer`:
  - `renders one link per item, each with its own href and text`
  - `renders the single link of a one-link answer`
  - `renders no link for an invalid item and keeps the valid ones`
  - `lets no item add an event-handler attribute`

## Files Created/Modified

- `apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte`: `formatLinkListItem(item: string): string`, with a one-line TSDoc.
- `apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte.test.ts`: new, 4 cases.

## Deviations from Plan

### Acceptance-criterion reading

- `grep -c "link = checkUrl(question.formatAnswer" InfoAnswer.svelte` prints 1, not 0. The remaining match is the single-`link` subtype's `{@const link = checkUrl(question.formatAnswer({ answer }))}` (line 68), which is correct for that subtype and outside this plan. At HEAD~ the count was 2 (line 38, the defect, and that line). The criterion's target, the overwrite inside `formatLinkListItem`, is gone.

### Orchestrator-sanctioned changes

- **Lock substitution:** every `flock "$HOME/.openvaa-e2e.lock" …` in the plan ran as `flock -o "$HOME/.openvaa-e2e-v2.lock" …`, in the orchestrator's one-shell form (`yarn db:stop`, `openvaa-stack-up`, then the wrapper).
- **One closure run instead of one run per project:** the derivation reaches effectively the whole voter, perm and contestant suite. `--project perm-closed-project` pulls in all 758 non-probe tests (measured above), so a single run covers every derived project. Separate per-project runs would have been many whole-suite-sized runs. This run is **not** the phase's closing full run.
- **Task verify paths:** the plan's `<verify>` commands `cd` to `/home/user/voting-advice-application`. I ran them in `/home/user/vaa-wt/p199/apps/frontend`, per the worktree rule.

**Total deviations:** 0 auto-fixed, 1 acceptance reading, 3 orchestrator-sanctioned process changes.

## Issues Encountered

None.

## Known Stubs

None.

## Threat Flags

None. The change narrows the existing `@html` surface and adds none.

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte.test.ts
- FOUND: 1f4e7ccc0, f0392774c
- FOUND: tests/e2e-runs/199-05-perm-closed-project/results.json (758 expected, 0 unexpected)

## Orchestrator record

- **REQUIREMENTS.md:** tick FIX-09.
- **ROADMAP.md:** mark 199-05 complete in phase 199's plan progress.
- **STATE.md:**
  - Record metric: phase 199, plan 05, about 50 min, 2 tasks, 2 files.
  - Decision: FIX-09 is fixed minimally. `formatLinkListItem` formats its item, the `@html` path keeps `checkUrl` per item and `sanitizeHtml` on the joined HTML, and DOMPurify still strips `target=_blank` from link-list anchors (existing behaviour).
- **Test-count deltas for sibling plans and the phase-closing run to sum:** 0 in every project. A green closure run at HEAD f0392774c covered 758/758 in `tests/e2e-runs/199-05-perm-closed-project`.
