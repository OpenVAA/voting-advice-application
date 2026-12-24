---
phase: 292
status: complete
requirements-completed: [CLOSE-01, CLOSE-02, CLOSE-03, CLOSE-04]
requirements-open: [CORE-03]
---
# Phase 292 summary: Admin App End to End, Sign-off and Docs

Started on the coordinator's go-ahead (2026-12-24), not the operator's own; it waits for the operator's review. On the branch, no pull request, nothing deployed, fictional data and local test mail only.

**Delivered**
- **`admin-project-setup`**, the last project of the browser suite: 11 steps from an emptied project to a voter's results, through the Admin App alone (structure, questions, entities, candidates with nominations and invitations from a sheet, the official list, answers given while acting as the candidates, settings and texts, a mass mail, opening to voters, the project file).
- **`admin-a11y-scan`** covers every new page: axe in light and dark, 320 px, and untranslated English.
- **Guides**: "Setting up in the Admin App" for publishers, with six screenshots, and "Adding a collection" for developers.

**Fixed on the way**
- The multiple picker kept the previous search after a choice, so the next search was appended to it.
- The texts pages show a text's key as code.

**Success criteria**
1. One browser test does it all in the Admin App, and the voter sees the two confirmed candidates in the order of agreement.
2. The new specs are in the suite, and one full run is green: 1238 of 1238 (`292-full3`, 2026-12-24, 1.7 h on 4 CPUs).
3. The scans cover every new page. The suite works one form with the keyboard alone. A script, not kept in the suite, pressed Tab through 38 of the new pages with the demo data: every control was reached and none held the focus. Tab skips only a picker's arrow button, whose text field opens the same list, and the unselected tab of a tab list.
4. The guides are written with screenshots, and the docs site builds. They are published with the next docs release.

**Limits to know**
- **CORE-03 stays open.** Search, filters, sorting, paging, selection and bulk actions exist on the contestants list. The lists of elections, constituency groups, constituencies, alliances and factions have search, sorting and paging only.
- The keyboard walk did not open a faction's or a party's editor or a stored mailing: the demo data has none. Their forms are the ones walked on the "new" pages. The states of the official list after a file is chosen are covered by axe, not by the walk.
- The browser suite reads the pages in English, Finnish and Swedish, the languages the upstream project offers. For the other four, unit tests check that every text exists.
- Texts other than English are the author's and need a reader.

**Checks**
- Full browser suite, three runs. First: 684 passed, 1 failed, 553 did not run; a reload took longer than the 10 s allowed on this small host, which `E2E_SLOW_HOST` now raises to 20 s. Second: 1227 passed, 1 failed, 10 did not run; the journey started while the server still remembered the previous spec's languages, and that spec now waits for the restored ones. Third: all passed.
- Unit tests: frontend 18946 passed, Edge Functions 2434, shared package 955, dev-seed 1416, repository gates 453, infrastructure 1150. `yarn lint:check` and the docs build pass. They ran before the two test-only fixes above, which were checked with ESLint and the browser suite. No database change, so phase 291's pgTAP result stands.
