# Roadmap: OpenVAA

This file is the roadmap of the `view-controllers` workstream (thread "Spike central Voter App controller", branch `claude/project-thread-jbgoge`). Phase numbers are shared across the workstreams; **370 to 379 are reserved for this workstream's v2.30**. 350 to 359 belong to `sign-in-protection`, 360 to 369 to `admin-components`.

The model was spiked first: `.planning/spikes/057-voter-view-controller/README.md` (steps 1 to 7). The spike's code is the reference for every phase and is not merged as it is: each phase builds its part on `akita-ship-wip` with the tests, documents and review a phase has.

## Milestones

- 📋 **v2.30 View Controllers and Commands** — Phases 370-379 (planned 2027-01-01, nothing built)
- 💤 **Short ids in addresses** (spike 057 steps 4 and 5) — not in v2.30; a milestone of its own, since it needs a migration on every table an address names

## Order

The controller comes first in each app, then its Commands: a move is a Command, and a Command that moves goes through the controller, so the controller is what the Commands rest on. The Contestant App comes before the Voter App: its part is small, keeps every page where it is, and proves the shared pieces before the Voter App's larger change.

## Phases

- [ ] **Phase 370: Shared Ground** — the pieces both controllers use, and the rules the two threads next to this one change
- [ ] **Phase 371: Contestant App Controller** — one controller decides who is shown which view; the loads ask it
- [ ] **Phase 372: Contestant App Commands, Complete** — every act of the app is a Command, moves included, and a program can read and drive it
- [ ] **Phase 373: Voter App Controller** — the conditions of every voter view in one place, the pages still drawn by their routes
- [ ] **Phase 374: Selection out of the Address** — elections and constituencies kept for the visit, old links honoured, a shared link outside the receiver's selection explained
- [ ] **Phase 375: Voter App Screens from One Table** — one host draws every view from its parts; the question and the results in the same form
- [ ] **Phase 376: Voter App Commands** — every act of the voter is a Command; the door for a program
- [ ] **Phase 377: Server Rendering of the Voter Views** — views drawn on the server, forwards answered with a redirect
- [ ] **Phase 378: Documents and Skills** — the developers' guide, CLAUDE.md, the component skill, the checklist
- [ ] **Phase 379: Close** — the new browser tests in the canonical suite, one full run, the audit

## Phase Details

### Phase 370: Shared Ground
**Goal**: Both apps' controllers are written against the same small kernel, and every rule another thread is changing is read as a fact, never copied.
**Depends on**: nothing
**Requirements**: CORE-01 to CORE-05
**Success Criteria** (what must be TRUE):
  1. `#lib/flow` holds the types both controllers share (intent, resolution, condition, staged facts) and the local Command transport, with unit tests; neither app imports the other's controller.
  2. A written list, agreed with the three threads, of each fact they own (`CONTESTANT_GATES`, `preview`, the closed-app settings, the voter data registry) and the one place this workstream reads it.
  3. A guard test fails when a voter or contestant load, page or layout calls `redirect` or decides a view outside the controller's callers.
**Plans**: 370-01

### Phase 371: Contestant App Controller
**Goal**: What a caller of a Contestant App address is shown is decided by one pure function, on the server and in the browser alike.
**Depends on**: 370; lands after PR 1047 (second factor before the password) and the loop fix, which change the same loads
**Requirements**: CCON-01 to CCON-07
**Success Criteria**:
  1. Every condition of the table in the spike's step 7 is a condition of `resolve`, and the loads below the server hook are one call of it each.
  2. The exhaustive test holds: no combination of facts loops, shows a protected view to a visitor, or shows an entity the user does not edit.
  3. A gate added to `CONTESTANT_GATES` is shown with no change to the controller (test with an unknown gate id).
  4. A closed Contestant App and the `preview` fact are conditions of the controller once `admin-components` has built them; until then the layouts' present check stays.
  5. The existing unit tests of the loads pass with no change of meaning; `contestant-journey`, `contestant-entity-selection` and `contestant-code-registration` are green.
**Plans**: 371-01 (controller and loads), 371-02 (the browser's side, the menu reads it)

### Phase 372: Contestant App Commands, Complete
**Goal**: Nothing a contestant can do is reachable only through a page's own handler.
**Depends on**: 371; the sign-in Commands land after `sign-in-protection` 352 and 354, which change the sign-in calls
**Requirements**: CCMD-01 to CCMD-06
**Success Criteria**:
  1. The moves (`goTo`, `takeStep`) and the session acts (sign in, ask for a link, register with a code, set and change a password, log out, the settings) are Commands in the registry, called through the contestant context.
  2. The Commands guard lists no exception for the Contestant App but the identity provider's redirect.
  3. A program reads `describe()` and drives a whole journey through the port in a browser test: sign in, nomination, profile, every question, preview.
**Plans**: written after 371

### Phase 373: Voter App Controller
**Goal**: The conditions of every voter view are decided in one place, with no change to what a voter sees.
**Depends on**: 370
**Requirements**: VCON-01 to VCON-08
**Success Criteria**:
  1. `resolve`, `steps`, `availability` and `suggest` decide every view on the facts of the voter context; the loads and layouts under `(voters)` hold no condition of their own.
  2. An unmet condition shows the view that resolves it in place, and the wanted view follows by itself.
  3. The menu, the question navigation and the results' buttons read availability and the next step from the controller.
  4. Answer saving, the category introductions, the minimum of answers and maintenance are conditions of the controller; the closed Voter App and `preview` as in 371.
  5. `voter-journey`, `voter-results-redraw` and the voter tools projects are green.
**Plans**: written after 370

### Phase 374: Selection out of the Address
**Goal**: A voter's elections and constituencies are the visit's, not the link's.
**Depends on**: 373
**Requirements**: VSEL-01 to VSEL-05
**Success Criteria**:
  1. No voter address carries `electionId` or `constituencyId`; the selection is kept in a session cookie the server reads.
  2. An old link with the params is honoured once and the address cleaned.
  3. A link to a candidate or party outside the receiver's selection shows a notice that names the fitting selection and offers it.
  4. The voter data registry (`lib/privacy`) lists the cookie, and clearing the voter's data clears it.
**Plans**: written after 373

### Phase 375: Voter App Screens from One Table
**Goal**: Every voter view is drawn by one host from a table of its parts.
**Depends on**: 373
**Requirements**: VSCR-01 to VSCR-06
**Success Criteria**:
  1. The route files under `(voters)` are the address grammar alone; each view's parts are listed in one table.
  2. The question is drawn from parts over one question state; the results' place (election, list, entity) is a fact of the controller.
  3. The results do not remount on a tab or drawer move (the two results-navigation invariants hold, by their existing tests).
  4. The page tests that remain are of screens and parts; none mounts a route file.
**Plans**: written after 373

### Phase 376: Voter App Commands
**Goal**: Everything a voter can do is a Command a button, a test and a program call alike.
**Depends on**: 375
**Requirements**: VCMD-01 to VCMD-05
**Success Criteria**:
  1. Moves, choosing the selection, answering and deleting an answer, a question's weight, saving and comparing, the answer-saving choice, clearing the answers, filters and feedback are Commands with one payload schema each.
  2. The port (`guide`, `describe`, `tools`, `commands`) answers in plain data, and a browser test walks from the front page to the results through it alone.
  3. Phase 999.1 of the main roadmap (the Command paradigm) is closed by this phase and 372 together.
**Plans**: written after 375

### Phase 377: Server Rendering of the Voter Views
**Goal**: A voter's first response holds the view, not a loading state.
**Depends on**: 374, 375
**Requirements**: VSSR-01 to VSSR-04
**Success Criteria**:
  1. Every view whose facts the server can read is in the first response; a view drawn on the server cannot be used before it is hydrated.
  2. A forward the server can decide is a 307.
  3. No other app's page is drawn earlier than before (the nomination editor's finding of the spike).
**Plans**: written after 375

### Phase 378: Documents and Skills
**Goal**: The next person adds a view or a Command without reading this roadmap.
**Depends on**: 372, 376
**Requirements**: DOCS-01 to DOCS-04
**Success Criteria**:
  1. The developers' guide has a page on the view controllers and one on the two apps' Commands; the routing page and the two README files of the route trees are rewritten.
  2. CLAUDE.md, the `components` skill and the code review checklist name the rule: a view's condition lives in its controller, an act is a Command.
**Plans**: written late

### Phase 379: Close
**Goal**: The milestone is proved as a whole.
**Depends on**: every phase above
**Requirements**: CLOSE-01 to CLOSE-03
**Success Criteria**:
  1. The phases' throwaway browser tests are in the canonical suite or deleted.
  2. One full browser run and the visual project are green on the merged tree.
  3. The milestone audit has no gap.
**Plans**: written late
