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
| Languages chosen each on their line, with Default on each when there are several | `LanguagesField.svelte` | Also in the settings. Default is a radio button (comment 2027-01-01). On `Input` with `select-multiple`, which needs an `optionAction` snippet beside `imageAction` for the end of a chosen row. The hint is the `info` of the `Input` (comment 2027-01-01) |
| This and every other input on `Input`, its several-choices kind where possible, with type to search (comment 2027-01-01) | `LanguagesField.svelte`, `ScopePicker.svelte`, `choices.ts`, every form | `FormField`, `Picker`, `DateField` and `ColorField` of Admin go. `Input` already searches in both kinds of choosing. It clones its value, so a reactive array is given as a snapshot. Texts in several languages are still the test bed's own here; the app's `LocalizedField` is on `Input` already |
| Another page of a table does not scroll (comment 2027-01-01) | `DataTable.svelte` | `data-sveltekit-noscroll` on the links of the pages, sorting and filters |
| Candidates and parties as two views, no tabs (comment 2027-01-01) | `ContestantsView.svelte`, `pages.ts` | Two routes with one shared view; old links redirect |
| The section's icon repeated in the title, its size, distance and colour set once (comment 2027-01-01) | `PageTitle.svelte`, `iconOf` in `pages.ts`, `.title-icon` in `style.css` | The bookmarks page has it only for itself: an `Icon` with `me-8 inline-block align-[-0.35em]` in its own `heading` snippet. Make one title component with an `icon`, drawn by `MainContent` (Voter and Candidate App) and `AdminPage`; Admin takes the icon from `ADMIN_FEATURE_PAGES`. Then the bookmarks page uses it and drops its snippet. Pages of one thing (a candidate, a question) have no icon |
| An account with several projects (2027-01-01) | `ProjectsView.svelte`, `AccountView.svelte`, `AppMenu.svelte` | A list of the projects, the account's own page, and the open project chosen at the top of the menu, with type to search |
| The service administrator (2027-01-01) | `ServiceView.svelte`, `CustomersView.svelte`, `AccountView.svelte` | A home of its own in the same blocks; the same projects list with the customer's column; the account page with its limits open to change |
| Your settings, last in the menu and on Home below a divider, one view for both apps (2027-01-01) | `UserSettings.svelte` (shared), `SettingsView.svelte`, `PageGroups.svelte` | Made from the Candidate App's settings page, in a place both apps import. Admin's page `second-factor` moves into it. See below |
| Pictures turned (contestants), cropped and freed of their background, with smooth edges (administrators and party editors) (2026-12-31, fourth ask) | `PictureField.svelte`, `PictureEditor.svelte`, `picture.ts` | `ImagePart`, which both apps share, with a `tools` prop. All in the browser, no library: the result is an ordinary new file, so uploading and its limits stay as they are. WebP or PNG when transparent. The original is not kept once saved. Icons (comment 2026-12-31): `screen_rotation_up` for turning, a quarter turn counter-clockwise as the icon shows, `upload` in place of `sync` for choosing another; the first is new in `icons.ts` |

## The project's settings (asked 2027-01-01, with a search)

`ProjectSettingsView.svelte`, `SettingField.svelte`, `projectSettings.ts`. The groups, settings, texts, defaults and contradictions are the app's own, read from `lib/admin/settings`.

- One page in place of a list of groups and a page for each: the groups fold, and a search or "Changed" leaves only what it finds, open under its group.
- The search takes the start of any word of a setting's name, hint, group and choices, in any order, without regard to accents. A setting found only by a choice says which one.
- A change stays when the search hides it, the save panel names what has changed, and an error's link shows its setting whatever is searched.
- Every control is `Input`. Questions on a card are chosen in the same list as its other contents. The default language is chosen in the list of languages.

For the build: one save covers several groups, so `saveSettings` takes them together, all or none, each with its version and its right (`project.edit_project_settings` is another right than `project.edit_app_settings`; without one, its groups are read only). `/settings/[group]` redirects to the group on the page, and a link to one setting opens its group. The search works on the texts of the language in use and could stand in the address as `?q=`. What a save leads to is still asked first (`settingEffects`), which the test bed leaves out. The warning and the default are to be named in the field's `aria-describedby`, as now.

Comments of 2027-01-01: a switch has the boolean `Input`'s own `info`; a group's introduction stays when it is open, `gap-md` below its title; "Expand all" or "Collapse all" opens or folds every group shown. `confirmOn` and `confirmOff` are what the boolean `Input` still lacks.

## Who sees the apps while they are closed (asked 2027-01-01, read from the code)

"Administrator" is a project, account or service administrator, "editor" a project editor. Both are in `ADMIN_GRANTS`, and every rule below treats them alike.

| State | Voter App | Candidate App |
| --- | --- | --- |
| Not open to voters, suspended, archived, or its time used up | The whole app. `authenticated_select_app_settings` and the other read rules let in whoever holds `project.read_structure`; the answer then has no `projectClosed`. Such a visit is not counted (`countVoterSession`) | Not affected |
| `access.contestantApp` off | Not affected | Only as one candidate or party, from its Admin page ("Open in the Candidate App"). Any other page sends to the Admin App |
| Under maintenance | Closed to them too. **To change** (operator, 2027-01-01): they get in, as when it is not open | Closed to them too, also as a candidate. **To change** likewise; test candidates get in as well |

- Candidates and parties need a confirmed nomination to show, for an administrator as for a voter.
- Who owes a second factor is not read as an administrator, and meets the closed page.
- **Gap, several projects on hosts of their own:** the Admin App is on another host than the two apps and the session is per host. The sign-in on the project's host lets an administrator through the closed Candidate App only on the way to one candidate's page. Nothing leads to the closed Voter App: it opens only for who has already signed in that way.
- No link in the Admin App leads to the closed Voter App.
- Covered by `perm-closed-project.spec.ts` ("grant holder preview", in single mode) and `30-closed-project.test.sql`.

## Test candidates and parties (asked 2027-01-01)

`TryView.svelte`, `addTests` and `addTest` in `data.svelte.ts`. One page, Try the apps, under Tools, a step of Getting started and a tool of the Candidates and Parties lists. It opens both apps and makes invented parties and candidates, confirmed, with portraits, answers and nominations in every constituency; each can be signed in as.

For the build:

- A column `is_test` on `candidates`, `organizations` and `nominations` (the last must equal its entity's). Set only by the command that makes them, never changed after.
- The public term of the read rules, `nomination_entities_confirmed` and `storage_path_is_public` get `AND NOT is_test`, so that no voter ever reads one, whatever the project's state. `get_nominations` leaves them out for everybody once `project_open_for_voters`, so an administrator then sees what voters see.
- Left out of `contestants_held`, statistics, the official list, mailings, pending tasks and exports. In place of the plan's limit, a cap of its own.
- Making them: one command, all or none, added to those there are. Names, portraits and the answer model come from `@openvaa/dev-seed`, whose generators need a build for the server. Confirming is an administrator's right (`nomination.confirm`), so the command lets an editor make confirmed test nominations and nothing else confirmed.
- Signing in: an account at an address in `.invalid`, made when the link is first asked for, and the link of `copy-link`. No mail may go to such an address. The account goes with the entity.
- The closed Candidate App must let in the account of a test candidate; today it shows every candidate the closed page.
- Hosts of their own: "Open the Voter App" has to sign the administrator in there. Least work: let the sign-in on the project's host through for the Voter App as for a candidate's page, with the second factor asked there. Better: a code used once, made by the Admin App and exchanged on the project's host, keeping the second factor.
- Maintenance lets in administrators and editors (operator, 2027-01-01). `+layout.svelte` decides it from the settings alone, so the root server load has to answer whether the caller holds an Admin grant in the project, and the setting's hint has to say so.
- **Kept from real contestants.** `get_nomination_parent_options` and the matching of names run as `SECURITY DEFINER`, past the read rules, so the filter there does not reach them. Without a change a confirmed test party would be suggested to every real candidate. Needed:
  - `get_nomination_parent_options` lists test parties and alliances only to a test candidate or party.
  - `validate_nomination` refuses a real nomination under a test one, whatever wrote it, an import or an administrator included.
  - A test candidate may name a real party only in a contest where that party is nominated already, so that it never creates a real party's nomination (`parent_nomination_resolved`).
  - Accepting a requested party matches a name against real parties only (`admin_nomination_actions`, `pending_tasks_page`).
  - Admin's own party choosers leave test parties out for a real candidate.
  - A pgTAP test for each, and one that reads the list as a real candidate beside a test party.
- Adding: many at a time from the Voter App's box, a single one from the Candidate App's (comments 2027-01-01). A single one is filled in up to: a name, basic information, nominations, most answers, all answers. Each step holds those before it.

## The Preview button and preview links (asked 2027-01-01)

`PreviewButton.svelte`, shown over a stand-in app in the view "An app in preview" (`AppView.svelte`); links in `TryView.svelte`.

**The button.** Shown only while the reader sees an app that the public does not: closed, suspended or under maintenance. Dragged anywhere, it rests at the nearer side and stays there for the visit. Dragging has two stand-ins (WCAG 2.5.7): the arrow keys, and "Move to the other side". Opened, it says what everybody else sees, why the reader sees the app, and leads out. It has to lie below modals and drawers, and have no `view-transition-name`.

For the build: today an administrator's answer does not say that the project is closed (no `projectClosed`), so the root server load has to answer `preview: { reason, by, until }` beside the settings.

**Preview links.** A link opens the Voter App, or the Candidate App as one test candidate or party, without signing in. Made, copied again and withdrawn on Try the apps, by administrators and editors. 1, 7 or 30 days.

- Table `preview_links`: project, name, the test entity if any, expiry, times opened, who made it; only a hash of the secret. The secret is derived on the server from the id, so that it can be copied again.
- `/preview/<secret>` on the project's host sets a cookie and goes to the app. Pages get `noindex` and no referrer. The browser reads from Supabase directly, so the secret goes along as a header, `x-openvaa-preview`, from the browser's client and the server's. To check first: that Supabase's gateway lets the browser send it.
- The database decides: `project_open_for_voters` stays the public's answer, and a new function beside it (open, or a valid link for this project in the header) takes its place in the anon and authenticated read rules. Reading only: a link gives no grant and no right to write. Withdrawn or run out, it stops with the next request.
- Test candidates and parties show to who previews, administrator or link, never once the app is open.
- Maintenance lets a link in, as it does administrators. Suspended, archived or out of its plan's time does not: otherwise links would replace paying.
- Against use as a public app: 30 days at most, 10 links a project, 100 openings a link. My numbers, to confirm.
- Visits by link are not counted as voter sessions, and their answers, feedback and analytics are not stored.
- Candidate App: the server signs the visitor in to the test account, only for an entity that `is_test`. Sessions are shared, so whoever has the link sees the others' changes. The link goes with the candidate.
- "Sign in as" and a preview link then are one mechanism; the former works once, for the administrator.
- After opening, a link leads to the open app.
- pgTAP: a link reads its own project only, none after expiry, withdrawal or suspension, never writes, and drafts stay hidden.

## Your settings: what is new compared with today

- The Candidate App's page has the email, the password and the deletion of the account. Name, two-step sign-in and passkeys are new there; Admin has only its two-step page.
- No name is stored for an administrator. A candidate's is their entity's, so it is shown locked.
- Two-step sign-in for candidates is a decision of its own: off, optional or required per project. Administrators also need a way to remove a lost factor for them.
- Supabase marks passkeys as experimental, so that part may come later.
- Deleting an administrator's own account is a new rule in the database; the last administrator of an account must not be able to.

## Options left to the operator

A tab shows its part only, or scrolls to it; the warning has "Save and leave" or not; page numbers or arrows; old rows faded under the spinner or the spinner alone. The first of each is the default. Also: a portrait only turned, or cropped too; the title's icon in the text's colour or the primary one; what of the two-step sign-in and passkeys comes first.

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

## Choices made without asking, 2027-01-01

- With one project nothing is added to the menu: no list of projects, no chooser.
- An account's own administrators read the limits and ask the service for more; only the service changes them.
- Organisations get Material's `business` icon, new in `icons.ts`, so that the flag stays with parties.

## Found on the way

- daisyUI has a class named `steps`, which lays its children out as a progress line.
