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
| Home and the menu in five groups: Contestant support, Contestants, Configuration, Content, Tools (2026-12-31, third ask); factions hidden | `pages.ts`, `HomeView.svelte`, `AppMenu.svelte` | `ADMIN_PAGE_GROUPS` and `ADMIN_FEATURE_PAGES` in `lib/admin/features.ts`, read by both Home and `AdminNav`. The AI tools go under Tools. Factions: todo `2026-12-31-enable-election-types-with-factions` |
| Every page centred as Home (comment 2027-01-01): back at the start, then title, introduction and buttons below each other; forms in a centred column, tables over the full width | `Page.svelte`, `style.css` | `AdminPage`. A "…" menu alone stands in the corner. Choices wider than the column grow to both sides. The save panel spans the window, its text and buttons stand in the column |
| Who the project is open to, as a badge above the main button | `HomeView.svelte` | From the access settings and the project's suspension |
| Constituencies as one table by group, "Regions & Municipalities" when nested, the smaller ones indented, dragged to another larger one; sorting only the larger ones | `DistrictsView.svelte`, `districts.svelte.ts`, `DataTable.svelte` (`parentOf`, `allows`) | Groups are many-to-many and `constituencies.parent_id` is on the constituency, so two groups are drawn as one when the members of one have their parents in the other. One page in place of Constituencies and Constituency groups. Moving needs a command that sets `parent_id` of several |
| The setup's questions as steps of the Getting started list: languages, elections (with who is nominated), arrangement of the constituencies (2026-12-31, fifth ask); Home's other items disabled until all three are saved | `SetupForm.svelte`, `setup.svelte.ts`, `StartView.svelte` | Each step is saved on its own, so `lib/admin/setup/` changes from one write at the end to three commands, and the page `(protected)/setup` goes. A step waits for those before it. They can be changed here until the project has content, then on their own pages. Who answers and who is responsible for the data are no longer asked: steps 7 and 8 send to the settings. The list must be upstream for this |
| A whole project imported at the start, from a button below the introduction | `ImportDialog.svelte` | `PROJECT_TRANSFER`. The button is there until the project has content. The languages need not be set first: the file names them. The import now drops text in a language the project does not offer, so the languages must be set before it imports |
| Languages chosen listed below the picker, one a line, with Default on each when there are several | `LanguagesField.svelte` | Also in the settings. Default is a radio button (comment 2027-01-01). The picker needs a way to leave its chips out |
| Pictures turned (contestants), cropped and freed of their background, with smooth edges (administrators and party editors) (2026-12-31, fourth ask) | `PictureField.svelte`, `PictureEditor.svelte`, `picture.ts` | `ImagePart`, which both apps share, with a `tools` prop. All in the browser, no library: the result is an ordinary new file, so uploading and its limits stay as they are. WebP or PNG when transparent. The original is not kept once saved. Icons (comment 2026-12-31): `screen_rotation_up` for turning, a quarter turn counter-clockwise as the icon shows, `upload` in place of `sync` for choosing another; the first is new in `icons.ts` |

## Options left to the operator

A tab shows its part only, or scrolls to it; the warning has "Save and leave" or not; page numbers or arrows; old rows faded under the spinner or the spinner alone. The first of each is the default. Also: a portrait only turned, or cropped too.

## Choices made without asking

- All three filters (elections, constituencies, who answers) use the same searchable list.
- Changing a question's category drops the filters the new category does not allow.
- The old name "Scope" reads "Filters" in the tab.
- "Compare with the official list" is a tool on Candidates, since it was not in the list of groups.
- Before the setup has run, Settings, Look, Support requests and Jobs stay open.
- What is typed in a setup step but not saved is kept while the person visits other pages.
- A larger constituency folds the smaller ones; a search that finds a smaller one shows its larger one too.
- Importing into a project that already has content stays on the Export project page.
- A picture is always drawn from the chosen file, so editing again loses nothing until it is saved. The background's colour is the commonest along the edges, or picked from the picture; white inside the logo stays unless asked.

## Found on the way

- daisyUI has a class named `steps`, which lays its children out as a progress line.
