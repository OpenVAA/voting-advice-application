# Phase 361: shared kit

Status: built 2027-01-01. Source: spike 058, `README.md` (rulings) and `src/` (the test bed's components are the reference for looks, never copied as code).

## Built

1. `AdminPage`: title, introduction and main buttons centred as on Home; the section's icon beside the title (`PageTitle`, shared with the Voter App's bookmarks); the link back above the title, by default Home for a section's own page and the section for a page below it (`pageAbove` in `lib/admin/features.ts`), `back={null}` for none. Forms sit in a centred column, tables take the page.
2. One guard for unsaved changes in the Admin layout (`lib/admin/unsaved`), fed by every `FormActions`. The pages with their own `LeaveDialog` (`EditorForm`, the three branding forms) opt out with `guardsLeave={false}`; they move to the one guard when their pages are rebuilt.
3. `FormActions`: spans the window with its text and buttons in the column; a `note` snippet below the state; after a save that went well only the outcome and a Close button (`[data-form-save]`, which takes Save's `submitId` and its focus) until something changes.
4. `SectionTabs` (`lib/admin/components/sectionTabs`): one part shown at a time, the others hidden but in the document; the part kept in the search parameter `part` through `replaceState`; built on the shared `Tabs`, whose tabs gained a `mark` (a dot for unsaved changes or something to fix); a link on the page into a hidden part opens it.
5. Tables: an empty list keeps its columns and says so in one row; `Pagination` is one low sticky row of page numbers with `data-sveltekit-reset="false"`; `Waiting` fades the table under a sign after 300 ms while another page, order or narrowing of the list is fetched (`CollectionList`); `groups.edit` puts an edit button on a group's heading row (used by the questions list for its categories).
6. `Toggle` (`lib/admin/components/toggle`): the boolean `Input` as a switch, with `confirmOff` and `confirmOn`.

## Moved to the pages' phases (my choice, the operator's to overrule)

- Every Admin field on the shared `Input`: `FormField` is used by 39 files, `Picker` by 8, `DateField` by 3, `ColorField` by 2, and their browser tests address native controls. Each page's fields move when the page is rebuilt in phases 362 to 365, so that a page's browser tests change once. `FormField` already has the `Input`'s look.
- `SectionTabs` on the question, category and candidate editors: phase 362, with their browser tests.
- A portrait column: phase 362, with the candidates list.

## Checks

- Unit: `src/lib/admin`, `src/routes/admin`, `src/lib/components`, `src/lib/_guards`: 327 files, 4,654 tests passed; svelte-check 0 errors, 0 warnings; downstream contract block matches; `yarn lint:check` passes.
- Browser: `admin-questions` 109 passed (after the save bar); `admin-contestants` 48 passed, 2 changed (the empty list now keeps its table; spec adapted) and rerun green with the dataset test (5 passed). Pictures of nine Admin pages, desktop and phone, looked at.
- Not run in this phase: `admin-a11y-scan`, the other Admin projects; they run with phase 362, whose pages they cover.
