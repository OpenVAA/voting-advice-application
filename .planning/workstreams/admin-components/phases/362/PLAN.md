# Phase 362: pages

Status: built 2027-01-01, checks at the end still running (see Checks). Source: spike 058, `README.md` (rulings) and `BUILD-OUTLINE.md` step 3.

## Built

1. Home and the menu in five groups (`ADMIN_PAGE_GROUPS`), with the access badge.
2. Candidates and parties as two lists (`AdminAppContestantList`, the old address redirects), portraits and logos inside the name cell.
3. One candidate's page: Confirmed as a `Toggle` saved with the rest, no "Edit nominations"; the page in `SectionTabs` (Details, Nominations, Account, History). Account holds accounts and invitations.
4. Questions: a question applies only where its category does (OV028, migration 00115); filters as the shared `Input` `select-multiple`; the question editor (Text, Answers, Where asked, Settings) and the category editor (Names, Where asked) in `SectionTabs`, a tab with an error marked; choices as tinted rows with white fields, value before the texts.
5. Constituencies as one list by group (`lib/admin/structure/constituencyTree.ts`, `lib/server/admin/constituencyTree.ts`): a group whose every member lies inside a member of another group shares that group's band, the smaller ones indented under their larger one, which folds them; search by name and short name; a smaller one moved to another larger one of its band from its menu or several selected ones together, through the Command `moveConstituencies` (one `saveCollectionRow` per row with its version; the database refuses cycles and contradicted nominations). The list of constituency groups redirects here and is `unlisted`; its editors go back here.

## My choices, the operator's to overrule

- Moving is by menu and dialog. Dragging a smaller one to another larger one and sorting the larger ones from the list are left out of this version.
- A legacy question stored outside its category stays until it is edited; a category cannot be narrowed past its questions.
- The new texts (tabs, constituency list) are unread by native speakers.

## Checks

- Unit: `src/lib/admin/questions` 444 passed; `src/routes/admin src/lib/admin/contestants` 733 passed; `constituencyTree` 5 + 7 passed; commands 279 passed; svelte-check 0 errors, 0 warnings; tests typecheck clean.
- Browser: `admin-questions` 109 passed; `admin-contestants` 48 passed after three adapted tests; `admin-nomination-review` green after one adapted test; `admin-project-setup` 16 passed; a throwaway test moved a constituency to another larger one and back.
- Still to run: `admin-a11y-scan`, `yarn lint:check`, the full unit run, the downstream contract block.
- Left for phase 369: docs alt text that names the old Home groups; the regenerated route map.
