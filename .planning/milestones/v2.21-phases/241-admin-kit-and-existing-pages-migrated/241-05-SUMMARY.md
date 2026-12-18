---
phase: 241-admin-kit-and-existing-pages-migrated
plan: 05
subsystem: frontend/admin-kit
tags: [admin, kit, contestants, pending-tasks, pagination, i18n, svelte5]
requires:
  - FormField, StatusBanner, EmptyState (241-01, 241-02)
  - AdminTable pagination and empty snippet, Pagination (241-04)
  - e2e-hold.sh, project-pins.mjs, testid-diff.sh (241-01)
provides:
  - P1 contestant list and P2 Pending tasks on the admin kit (KIT-03)
  - ContestantTable pagination and empty props forwarded to AdminTable
  - retired adminApp.contestants.pager.* and adminApp.pendingTasks.pager.* duplicates (pager.total kept)
affects: [241-06, 245]
tech-stack:
  added: []
  patterns: [filter selects driven by a value prop instead of option selected attributes, empty snippet chooses between no-result and empty copy]
key-files:
  created:
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/evidence/241-05-e2e.md
  modified:
    - apps/frontend/src/routes/admin/(protected)/contestants/+page.svelte
    - apps/frontend/src/lib/admin/contestants/components/ContestantTable.svelte
    - apps/frontend/src/lib/admin/contestants/components/ContestantTable.type.ts
    - apps/frontend/src/lib/admin/contestants/components/ContestantTable.svelte.test.ts
    - apps/frontend/src/routes/admin/(protected)/pending-tasks/+page.svelte
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/adminApp.contestants.json
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/adminApp.pendingTasks.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/evidence/241-applied-versions.txt
decisions:
  - "Filter selects get their current value through FormField's value prop, not through selected attributes on the options. Svelte renders the matching option selected in SSR as well, so the no-JS form is unchanged"
  - "The contestant constituency select falls back to 'any' when the chosen election no longer offers the applied constituency. A bound select whose value matches no option would otherwise show blank"
  - "The Pending tasks send-outcome banner is always in the error tone: every value of `status` (forbidden, invalid, failed) refuses the whole call, and success is reported by ActionResultReport"
metrics:
  duration: ~60 min (most of it in the three held E2E runs)
  completed: 2026-12-13
  tasks: 3
  files: 22
---

# Phase 241 Plan 05: contestant list and Pending tasks on the admin kit Summary

The two admin lists now use only kit controls. Search and filters are `FormField` search and select controls. The buttons are shared `Button`s, each page with one `main` focal action (Apply filters / Apply). Load failures are alert `StatusBanner`s, the Pending tasks send outcome is a live `StatusBanner`, no-result and empty copy are `EmptyState`s, and pagination is the kit `Pagination` through `AdminTable`. The duplicated pager keys are retired in all seven locales. All three projects that drive the lists pass with a delta of 0.

## Tasks

| # | Task | Commit |
|---|------|--------|
| 1 | P1 contestant list on the kit, ContestantTable pass-through, contestants pager keys retired | 5e2488c25 |
| 2 | P2 Pending tasks on the kit, pending-tasks pager keys retired | da07b52dc |
| 3 | Targeted E2E runs of the projects that drive the two lists | cb7d8056d |

## What changed

- **P1 `R/contestants`**: the search `FormField` (in a `grow` container) is followed by a default-variant submit (`icon={null}`, `w-auto`). The fieldset and legend are kept, with the four filter selects as `FormField kind="select"` inside a `flex flex-wrap items-end gap-sm` row. Apply filters is the `main` button. Clear filters is a default `Button href`. The load failure is `StatusBanner mode="alert" tone="error"`. The total line is unchanged. `ContestantTable` is always rendered when the page has data, with `pagination` (`admin-contestants-pager|previous|next`) and an `empty` snippet that shows `admin-contestants-no-result` or `admin-contestants-empty` by the existing `narrowed || total > 0` rule.
- **ContestantTable** gains optional `pagination?: PaginationProps` and `empty?: Snippet`, both forwarded to `AdminTable`. A new unit case covers the forwarding: no table, the empty snippet, and pager links built by `href`.
- **P2 `R/pending-tasks`**: the same shapes. Kind and election are selects, then the search, then Apply (`main`, text "Apply", U-18 not applied) and Clear (default `href`). The load failure is an alert banner. The send-outcome line is `StatusBanner mode="live" tone="error"`, always mounted, `data-testid="admin-pending-tasks-status"`, `message={status ? t(status) : undefined}`. `AdminTable` takes `pagination` (`admin-pending-tasks-pager|previous|next`) and the `EmptyState` empty snippet (`-no-result` / `-empty`). `BulkActionBar` is called as before and still renders only when there are rows and the user may resolve them. The read-only note, the POST apply form, its `actions` input and the resolve dialog are unchanged.
- **Send-outcome tone mapping**: `status` is set only in the enhance callback's refusal branches: 401/403 → `result.forbidden`, 400 → `result.invalid`, anything else → `result.failed`. All three are failures, so the tone is `error`. A successful apply clears `status` and reports through `ActionResultReport`.
- **Keys retired**: `pager.label`, `.previous`, `.next` and `.pageOf` under both namespaces in da, en, et, fi, fr, lb and sv. `pager.total` stays. `translationKey.ts` was regenerated and Paraglide recompiled. Nothing under `apps/frontend/src` or `tests/tests` greps for the retired keys. The per-key i18n cases dropped by 2 per retired key, as expected.

## Locator contract (test-id diffs against c6cd115ea)

`testid-diff.sh` prints REMOVED for `admin-contestants-pager|previous|next` and `admin-pending-tasks-pager|previous|next` on the two pages, and nothing for `ContestantTable.svelte`. These are false positives of the script's `name=value` pattern. Each value is still in the same file as a property of the `pagination` object (`navTestId: '…'`, `previousTestId: '…'`, `nextTestId: '…'`). `Pagination` sets them on the same elements as before (`<nav>`, Previous link, Next link). The `admin-contestants` spec drives the pager (`LIST_TEST_IDS.pager`, `list.previousPage()`) and passed. Every other test id is on the element with the same role. FormField forwards `data-testid` to the `<input>`/`<select>`.

## Guard

`assert-admin-kit-markup.mjs --report` reports nothing for `contestants/+page.svelte`, `ContestantTable.svelte` or `pending-tasks/+page.svelte`. For the whole tree it reports 62 findings: btn-class 13, raw-button 9, raw-select 4, raw-textarea 4, raw-input 20, raw-dialog 0, raw-modal 5, dialog-confirmation 5, alert-call 2, non-semantic-colour 0. The 241-02 report had 78.

## Verification

- `yarn workspace @openvaa/frontend test:unit src/lib/admin src/routes/admin src/lib/i18n`: 49 files and 3597 tests, all passing, including `page.svelte.test.ts` with no selector changed.
- `check`: 0 errors and 0 warnings. `yarn lint:check`: exit 0.

## E2E (targeted, after the last code commit da07b52dc; baseline `243-full` = `242-full` titles)

| Project | Run directory | Wrapper exit | Project tests | Baseline | Delta | Title pins |
|---|---|---|---|---|---|---|
| admin-contestants | `tests/e2e-runs/241-05-admin-contestants` | 0 | 47 passed | 47 | +0 | no ADDED, no REMOVED |
| invitation-landing | `tests/e2e-runs/241-05-invitation-landing` | 0 | 8 passed | 8 | +0 | no ADDED, no REMOVED |
| admin-nomination-review | `tests/e2e-runs/241-05-admin-nomination-review` | 0 | 47 passed | 47 | +0 | no ADDED, no REMOVED |

Every run had 0 failed, 0 flaky and 0 did-not-run tests, `e2e-spec-verdict.mjs` gave `VERDICT OK`, and each has a `verdict=OK` applied-versions line for 00001–00029 (244-02's 00029 had landed on origin). There was no void run. The summed project delta for this plan is 0. Details are in `evidence/241-05-e2e.md`.

## Deviations from Plan

- The test-id diff's REMOVED lines are explained above rather than absent. The plan's own interface puts the pager ids in a `pagination` object, which the script cannot match.
- `ContestantTable.svelte.test.ts` now also mocks `#lib/contexts/component/index.ts`, because the forwarded `Pagination` renders `Button`, which reads that context. This is a test-harness addition only.
- The filter selects no longer carry `selected` attributes on their options; the value prop replaces them (see decisions).

## Threat model

- T-241-13: the search value is rendered as the `value` attribute by Svelte, with no `{@html}`.
- T-241-15: covered by the test-id diffs plus the three green targeted projects with unchanged counts and titles.

## Known Stubs

None.

## Self-Check: PASSED

- Files: both pages, ContestantTable.svelte/.type.ts/.svelte.test.ts and evidence/241-05-e2e.md exist.
- Commits: 5e2488c25, da07b52dc and cb7d8056d are in `git log` and on `origin/feat/admin-content-editing`.
