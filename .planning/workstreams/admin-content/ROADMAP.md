# Roadmap: OpenVAA

This file is the roadmap of the `admin-content` workstream (branch `feat/admin-content-editing`). Phase numbers are shared across the workstreams; 240 to 248 are this workstream's v2.21, 260 to 275 are v2.23's (`multi-tenant`), and **280 to 299 are reserved for this workstream's v2.24**.

## Milestones

- ✅ **v2.21 Admin App — Component Harmonisation & Question Editing** — Phases 240-248 (shipped 2026-12-18; audit `tech_debt`, no gaps)
- 📋 **v2.24 Admin App — Complete** — Phases 280-292 (built 2026-12-24, awaiting the operator's review)

## Phases

<details>
<summary>✅ v2.21 Admin App — Component Harmonisation & Question Editing (Phases 240-248) — SHIPPED 2026-12-18</summary>

Full details: `.planning/milestones/v2.21-ROADMAP.md` · requirements: `.planning/milestones/v2.21-REQUIREMENTS.md` · audit: `.planning/milestones/v2.21-MILESTONE-AUDIT.md` · phase directories: `.planning/milestones/v2.21-phases/`. Research stays in `research/` and the restack record in `restack/` beside this file.

- [x] Phase 240: Admin Component Audit and Library Decision (3/3 plans) — completed 2026-12-13
- [x] Phase 241: Admin Kit and Existing Pages Migrated (11/11 plans) — completed 2026-12-13
- [x] Phase 242: Draft Questions and Categories (3/3 plans) — completed 2026-12-13
- [x] Phase 243: Question Integrity Guards (2/2 plans) — completed 2026-12-13
- [x] Phase 244: Question Interchange Format (5/5 plans) — completed 2026-12-13
- [x] Phase 245: Category and Question Management (14/14 plans) — completed 2026-12-14
- [x] Phase 246: Question Editor (18/18 plans) — completed 2026-12-15
- [x] Phase 247: Question Import and Export (17/17 plans) — completed 2026-12-16
- [x] Phase 248: Question Management End to End — Sign-off and Docs (17/17 plans, 10 of them UAT gap closure) — completed 2026-12-18; native translation review (UAT 1, 2) deferred by the operator, UAT 6 blocked until v2.20 merges

</details>

## v2.24 Admin App — Complete

**Milestone goal:** an administrator sets up and runs a whole election project in the Admin App. 58 requirements in 13 phases; `REQUIREMENTS.md` beside this file is the source of truth, with the assumptions A1–A8 that stand unless the operator overrules them.

**Base:** `ship/v2.23-13-planning` at `05604c81f` (PR #982), chosen by the operator 2026-12-23. When that stack is re-cut or merged, rebase with `git rebase --onto <new base> 05604c81f`. Never merge the deployment-readiness branch or v2.20 into this one; `DEPLOYMENT-READINESS-FIXES.md` lists what to mind.

**Standing rules.** v2.21's rules hold (`.planning/milestones/v2.21-ROADMAP.md`, § Standing rules): admin writes through `requireAdminAction` and the admin writer on the caller's own session, an appended migration with pgTAP per new refusal, all seven locales, the axe gate, negative controls, comment hygiene. Two differ, and two are new:

- **E2E (operator, 2026-12-18):** the full suite runs only at the milestone's close, where new specs join it. A phase closes on an existing targeted spec or a throwaway scoped one; a plan runs one only if needed.
- **Every route, query and RPC names the project** (v2.23): pages live under `routes/admin/[[project=uuid]]/(protected)/`, and import and export take the project as an argument (IO-08).
- **Reuse before new (operator, 2026-12-23):** each plan names the existing component or module it extends, or says why none fits. Refactoring one is in scope when it lacks something.
- **`bits-ui` only inside the kit (operator, 2026-12-23, replaces v2.21 D4):** pages use kit components, never the library.

### Waves

| Wave | Phases | Why together |
|---|---|---|
| A1 | 280 | The kit everything is drawn with |
| A2 | 281 | Every collection repeats what it extracts |
| B | 282, 287, 288 | Structure, settings and overrides share no tables |
| C | 283, 285 | Entities need elections and constituencies to exist; structure import needs 282 |
| D | 284, 289 | Nominations and invitations; account tools and filters |
| E | 286, 290 | Entity import carries nominations and invitations; mail needs the filters |
| F | 291 | Needs nominations and the import tooling. The operator asked for it "in a later phase" |
| G | 292 | Close |

### Phase Details

### Phase 280: Admin Kit on bits-ui
**Goal**: The Admin App has one set of generalised components for every control the milestone needs, on a headless library where native HTML falls short.
**Depends on**: Nothing
**Requirements**: CORE-03, CORE-05, CORE-06, CORE-07
**Success Criteria** (what must be TRUE):
  1. `bits-ui` is pinned, importable only from `lib/admin/components/**` (a lint rule seen failing), its `Dialog` and `AlertDialog` are banned, and a build shows none of it in the voter's files.
  2. The kit has a searchable single and multiple picker that takes 5 000 options, an actions menu, a popover, a date field, a filter bar, a selection-aware bulk action bar and a collection list and editor shell, each with unit tests, an axe check and a keyboard test.
  3. The questions, contestants, pending-tasks and support pages use them, their near-copies are deleted, and their targeted E2E specs pass.
  4. Navigation and front page show grouped pages, and hide those the caller has no permission for.
**Plans**: 7
**UI hint**: yes

### Phase 281: Shared Collection Tooling
**Goal**: The question editor's logic, import and export become patterns that the next collection uses without copying them.
**Depends on**: 280
**Requirements**: CORE-01, CORE-02, CORE-04, CORE-08
**Success Criteria** (what must be TRUE):
  1. Question pages behave as before on the extracted code: their unit tests pass with import paths and names as the only changes, and files exported before the change import after it.
  2. A collection is described in one place (fields, references, table columns, permission), and a test-only sample collection gets a list, an editor, an export and an import from it.
  3. A stale save is refused for all seven remaining content tables, proved by pgTAP.
**Plans**: 5
**UI hint**: yes

### Phase 282: Elections, Constituency Groups and Constituencies
**Goal**: An admin builds and changes the electoral structure of a project.
**Depends on**: 281
**Requirements**: STRUCT-01, STRUCT-02, STRUCT-03, STRUCT-04, STRUCT-05
**Success Criteria** (what must be TRUE):
  1. From an empty project an admin creates an election with two constituency groups and their constituencies, and a voter can select them.
  2. A constituency can be taken out of a group and a group out of an election; if nominations depend on the link, the page lists them and the save is refused.
  3. A deletion names the counts of what it removes, and the counts match what is gone afterwards.
  4. A parent cycle and a shape change that stored nominations contradict are refused by the database, proved by pgTAP.
**Plans**: 4
**UI hint**: yes

### Phase 283: Organizations, Candidates, Alliances and Factions
**Goal**: An admin creates and maintains every kind of entity.
**Depends on**: 281, 282
**Requirements**: ENT-01, ENT-02, ENT-03, ENT-04, ENT-05
**Success Criteria** (what must be TRUE):
  1. An admin creates one entity of each of the four types with name, image, colour and info answers, and finds it in its list.
  2. Before confirming, the page says whether voters will see the entity and, if not, why (no confirmed nomination, project closed).
  3. A deletion names answers, nominations, accounts and invitations first, and leaves no orphaned file or grant.
  4. The existing contestant pages keep their addresses and functions.
**Plans**: TBD
**UI hint**: yes

### Phase 284: Predefined Nominations and Invitations
**Goal**: An admin sets where an entity stands and how its user gets in, one at a time or for a selection.
**Depends on**: 283
**Requirements**: NOM-01, NOM-02, NOM-03, NOM-04, NOM-05
**Success Criteria** (what must be TRUE):
  1. A candidate created with a nomination and an email invitation signs in and finds that nomination.
  2. The same works with a code, which the admin sees once and can replace; the old code then stops working.
  3. Inviting 200 selected candidates by code gives one file with 200 codes, and nothing readable remains in the database.
  4. A nomination the election's shape does not allow is refused with a reason in the admin's language.
  5. The announcement mail holds no token, goes to people without an account, and is sent at most once per person per request.
**Plans**: TBD
**UI hint**: yes

### Phase 285: Structure Import and Export
**Goal**: Elections, constituency groups and constituencies move in and out as files.
**Depends on**: 281, 282
**Requirements**: IO-01, IO-04
**Success Criteria** (what must be TRUE):
  1. A structure exported as JSON, CSV or XLSX and imported into an empty project gives the same structure, links included.
  2. The preview shows a link the file leaves out as a removal, and removes it only when the admin chooses that.
  3. A file with one bad row changes nothing, and the row is named.
**Plans**: 285-01
**UI hint**: yes

### Phase 286: Entity Import and Export
**Goal**: Candidates, organizations, alliances and factions move in and out with nominations, invitations and answers.
**Depends on**: 284, 285
**Requirements**: IO-02, IO-03, IO-05, IO-06, IO-07, IO-08
**Success Criteria** (what must be TRUE):
  1. A sheet of candidates with party, constituency and email creates entities, nominations and invitations in one commit.
  2. 5 000 candidates with nominations import within the request limits, measured, or the limit is stated before the upload.
  3. A project exported as one file and imported into another shows voters the same content.
  4. An export file holds no code, identifier or unasked-for address, proved by a test that searches it.
  5. Import and export run from a server-side test with an explicit project and no page.
**Plans**: 286-01
**UI hint**: yes

### Phase 287: App and Project Settings
**Goal**: An admin changes how the application behaves without touching the database.
**Depends on**: 281
**Requirements**: SET-01, SET-02, SET-03, SET-04, SET-05
**Success Criteria** (what must be TRUE):
  1. A check fails when a settings key has neither a form field nor a stated reason for having none.
  2. Changing one setting stores only that setting; an unknown stored member, `contestantApp.nominations` included, is still there afterwards.
  3. Two admins who edit different groups both keep their change; the same group gives a conflict.
  4. Contradicting settings are reported with the field that fixes them.
  5. Opening the project to voters, removing a language and changing the default language each state their effect first.
**Plans**: 287-01
**UI hint**: yes

### Phase 288: Translation Overrides
**Goal**: An admin rewords any text of the application in any project language.
**Depends on**: 281
**Requirements**: TRANS-01, TRANS-02, TRANS-03, TRANS-04
**Success Criteria** (what must be TRUE):
  1. An admin finds a text by what it says, overrides it in two languages, and sees it in the Voter App after a reload.
  2. An override that drops a parameter or breaks a plural form is refused; one already stored broken is flagged.
  3. A translator's sheet round-trips with only the changed texts stored.
  4. The catalogue reaches only the Admin App's page: the voter bundle does not grow.
**Plans**: 288-01
**UI hint**: yes

### Phase 289: Contestant Accounts and Filters
**Goal**: An admin finds the contestants who need help and gets them signed in.
**Depends on**: 283
**Requirements**: USER-01, USER-02, USER-03
**Success Criteria** (what must be TRUE):
  1. "Send password reset" and "Send sign-in link" each deliver a mail that does what the button says; the copied link does the same.
  2. The filter for unanswered questions and the contestant's own home page agree for every contestant of a test dataset with election-, constituency- and type-scoped questions.
  3. The filtered list answers within a second for 5 000 candidates, measured.
**Plans**: 289-01
**UI hint**: yes

### Phase 290: Mass Mail
**Goal**: An admin mails a chosen group of contestants safely.
**Depends on**: 284, 289
**Requirements**: USER-04, USER-05, USER-06, USER-07
**Success Criteria** (what must be TRUE):
  1. An admin filters to "no opinion question answered", writes a mail in two languages, sends themselves a test, and sends it to the group; each recipient gets one mail in their language.
  2. Closing the browser during a send of 500 does not stop it, and starting it again sends nobody a second copy.
  3. Nothing is sent without a confirmation that states the exact count; a group that changed since the preview is reported.
  4. An invited person without an account receives the mail, and the variables that need an account are refused for that group.
**Plans**: 290-01
**UI hint**: yes

### Phase 291: Official Nomination List
**Goal**: An admin brings the project's nominations into line with the authority's official list.
**Depends on**: 284, 286
**Requirements**: LIST-01, LIST-02, LIST-03, LIST-04, LIST-05, LIST-06, LIST-07
**Success Criteria** (what must be TRUE):
  1. A sheet with every row state of LIST-02 is sorted correctly, and nothing is written yet.
  2. The admin confirms all matching rows with one action; those nominations are confirmed for voters.
  3. Uploading the same sheet again shows every row as already confirmed.
  4. Nominations absent from the sheet stay as they are unless the admin picks them.
  5. A candidate who signed in with their bank is matched by identity code; one birth date shared by two candidates confirms neither without the name; no identity code or birth date is in an access token, an export, a log or a public read.
  6. The same list in three notations of dates, names and codes gives the same matches, and a row that fits two candidates is never confirmed without a choice.
**Plans**: 291-01
**UI hint**: yes

### Phase 292: Admin App End to End — Sign-off and Docs
**Goal**: The Admin App is proved complete from an empty project to voter results.
**Depends on**: 282 to 291
**Requirements**: CLOSE-01, CLOSE-02, CLOSE-03, CLOSE-04
**Success Criteria** (what must be TRUE):
  1. One E2E test does it all in the Admin App: structure, questions, entities, nominations, settings, open to voters, results.
  2. The new specs are in the canonical suite and one full run is green.
  3. Accessibility, 320 px and locale checks cover every new page.
  4. The guides are published with screenshots.
**Plans**: 292-01
**UI hint**: yes

## Progress

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 240. Admin Component Audit and Library Decision | v2.21 | 3/3 | Complete | 2026-12-13 |
| 241. Admin Kit and Existing Pages Migrated | v2.21 | 11/11 | Complete | 2026-12-13 |
| 242. Draft Questions and Categories | v2.21 | 3/3 | Complete | 2026-12-13 |
| 243. Question Integrity Guards | v2.21 | 2/2 | Complete | 2026-12-13 |
| 244. Question Interchange Format | v2.21 | 5/5 | Complete | 2026-12-13 |
| 245. Category and Question Management | v2.21 | 14/14 | Complete | 2026-12-14 |
| 246. Question Editor | v2.21 | 18/18 | Complete | 2026-12-15 |
| 247. Question Import and Export | v2.21 | 17/17 | Complete | 2026-12-16 |
| 248. Question Management End to End — Sign-off and Docs | v2.21 | 17/17 | Complete | 2026-12-18 |
| 280. Admin Kit on bits-ui | v2.24 | 7/7 | Complete | 2026-12-23 |
| 281. Shared Collection Tooling | v2.24 | 5/5 | Complete | 2026-12-24 |
| 282. Elections, Constituency Groups and Constituencies | v2.24 | 4/4 | Complete | 2026-12-24 |
| 283. Organizations, Candidates, Alliances and Factions | v2.24 | 4/4 | Complete | 2026-12-24 |
| 284. Predefined Nominations and Invitations | v2.24 | 4/4 | Complete | 2026-12-24 |
| 285. Structure Import and Export | v2.24 | 1/1 | Complete | 2026-12-24 |
| 286. Entity Import and Export | v2.24 | 1/1 | Complete | 2026-12-24 |
| 287. App and Project Settings | v2.24 | 1/1 | Complete | 2026-12-24 |
| 288. Translation Overrides | v2.24 | 1/1 | Complete | 2026-12-24 |
| 289. Contestant Accounts and Filters | v2.24 | 1/1 | Complete | 2026-12-24 |
| 290. Mass Mail | v2.24 | 1/1 | Complete | 2026-12-24 |
| 291. Official Nomination List | v2.24 | 1/1 | Complete | 2026-12-24 |
| 292. Admin App End to End — Sign-off and Docs | v2.24 | 1/1 | Complete | 2026-12-24 |
