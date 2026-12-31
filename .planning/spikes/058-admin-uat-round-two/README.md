---
spike: 058
name: admin-uat-round-two
type: comparison
validates: "Given the operator's findings from using the v2.28 Admin App, when each is drawn as a working page, then the operator can judge them together before they are built"
verdict: PENDING
related: [050, 051]
tags: [admin, components, forms, tables, tabs]
---

# Spike 058: Admin App, second round

Artifact: https://claude.ai/artifact/QWJA7smqP3m1vyAwYcDnrJ (slug be5954ff-421d-4c36-b163-7d0159ec85ef)

Built on spike 050's page: the app's own components and styles, invented data. `./run.sh` starts it on port 5199, `./build.sh` writes `dist/index.html`, `node checks.cjs [folder]` drives it (every rule below, axe and width at 1440 and 360 px).

## What was asked (2026-12-31), and where it is

| Asked | File | For the build |
| --- | --- | --- |
| A warning whenever any field is dirty, checked centrally | `guard.svelte.ts` | One `Form` per page holds every field's draft and registers itself; the leave dialog asks the registry. In the app: one guard in the Admin layout that `FormActions` or a form registers with, in place of a `LeaveDialog` per page. Now missing from `EntityFieldsForm` and the nomination symbol |
| After a save, only a button that closes the panel, until something changes | `SaveBar.svelte` | `FormActions` |
| Portrait column | `Portrait.svelte`, `bare` columns | `Avatar`; the list query must return the image |
| Entity tabs over the full width; a spinner in the affected area after a grace period, fading | `ContestantsView.svelte`, `Waiting.svelte` | 300 ms of grace, 200 ms fades; one wrapper around whatever waits, driven by the navigation's pending state on the lists |
| Empty tables show their columns and one row | `DataTable.svelte` | `AdminTable`'s `empty` moves into the body |
| One candidate: no "Edit nominations"; "Confirmed" as a boolean input that asks when switched off | `ContestantView.svelte`, `Toggle.svelte` | `confirmOff` on the boolean `Input`. The switches belong to the page's draft and are saved with the rest, not at once |
| Compact pagination, sticky at the bottom, at least the available height | `Pager.svelte`, `.frame` in `style.css` | |
| Home: title, introduction and main button centred, one below the other; the lists as blocks beside each other (2026-12-31, second ask), the apps' icons for objects | `HomeView.svelte` | `ADMIN_FEATURE_PAGES[].icon` |
| Getting started: centred as Home (comment 2026-12-31), cards, done ones ticked, all folded but the first not done, links as on Home and one below the other (comment 2026-12-31), a "Mark as completed" on step 5 | `StartView.svelte` | The mark must be stored per project |
| Where the choices go, said in the save panel too | `QuestionView.svelte` (`note`) | A `note` snippet on `FormActions` |
| Subsections as a sticky, full-width bar of tabs | `SectionTabs.svelte` | A dot marks a tab with unsaved changes or something to fix; a problem's link opens its tab |
| Choices: tinted rows, white fields, value in front, no index, equal columns that shrink to the start | `ChoiceList.svelte` | One grid with subgrid rows; a language's column is as wide as its longest text (11 to 34 ch) |
| Single checkboxes become switches | `Toggle.svelte` | "Mark as completed" stays a checkbox, as asked |
| "< Home" on every section | `Page.svelte` | `AdminPage`'s `back`; a page below a section goes back to the section |
| Filters: closed with one option; searchable with "No filter" first; a question only narrows its category's, with a note; no "applies to" for the only election | `ScopePicker.svelte`, `QuestionView.svelte` | The database must refuse a question wider than its category; look for stored ones first. `categoryScope` in `QuestionForm` ignores that there is one election |
| Edit button on a category's heading row | `DataTable.svelte` (`groupEdit`) | |

## Options left to the operator

A tab shows its part only, or scrolls to it; the warning has "Save and leave" or not; page numbers or arrows; old rows faded under the spinner or the spinner alone. The first of each is the default.

## Choices made without asking

- All three filters (elections, constituencies, who answers) use the same searchable list.
- Changing a question's category drops the filters the new category does not allow.
- The old name "Scope" reads "Filters" in the tab.

## Found on the way

- daisyUI has a class named `steps`, which lays its children out as a progress line.
