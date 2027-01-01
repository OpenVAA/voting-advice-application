---
spike: 057
idea: voter-view-controller
name: voter-view-controller
type: feasibility
validates: "Given the voter's state as plain facts, when a view is asked for, then one controller decides the view shown, the steps from it, what is open and what to do next, with no condition left in a page"
verdict: STEPS 1 TO 3 VALIDATED; STEP 4 (SELECTION OUT OF THE ADDRESS, COMMANDS, SHORT IDS) BUILT AND TRIED
related: [031, 045, 056]
tags: [voter-app, routing, state]
---

# Spike 057: one controller for the Voter App's views

Asked by the operator on 2026-12-31: instead of pages that each check their own conditions, one controller takes the application state and says which macro state is shown, which others are open, and what the next logical step is. Step 1 asks whether that logic is easy to handle. Step 2 builds the screens from the state, replicating the present app.

`OpenVAA/ai-ui-test` (the constraint composer) is the more advanced relative: it also decides where each action is placed. This spike takes only its first two steps, Enable (conditions over state) and Predict (the next step), and keeps the present screens.

## Step 1: is the logic easy? Yes

The model is in `apps/frontend/src/lib/voterFlow/`, about 420 lines of pure TypeScript with no Svelte and no address in it:

| File            | What                                                                                                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `facts.ts`      | `VoterFacts`: twelve settings and the voter's state (selection, visit, data, saving choice, questions with answered flags, bookmarks)                                           |
| `views.ts`      | 14 views the voter can ask for, 7 shown only in place of another, 12 conditions, and one table saying which view depends on which conditions in which order                     |
| `controller.ts` | `resolve` (which view for what is wanted), `steps` (next, previous, skip, with labels), `availability` (for the menu), `suggest` (the next logical step, wherever the voter is) |

How a view is decided:

1. The address says what the voter wants (an `Intent`), nothing else.
2. The view's conditions are asked in order. The first unmet one shows its own view **in place** of the wanted one (`gated`): the election picker, the constituency picker, loading, the page that asks about saving answers, the questions intro for choosing categories. The address stays, so when the condition is met the wanted view follows by itself. This replaces the `next=` parameter.
3. A condition the voter cannot meet (a tool the project has off) leads elsewhere, and so does an intro the project does not show (`forwarded`). The address changes.

### What it replaces

The same decisions are in thirteen places today:

| Where                                                                        | Decision                                                                                                                                                  |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `(voters)/+layout.svelte`                                                    | closed project: maintenance page                                                                                                                          |
| `(voters)/+page.svelte`, `introContinueRoute`                                | where Start leads                                                                                                                                         |
| `elections/+page.ts`, `constituencies/+page.ts`                              | two redirect tables for the order of the selection                                                                                                        |
| `(located)/+layout.ts`                                                       | no selection: redirect to a picker with `next=`                                                                                                           |
| `(located)/+layout.svelte`                                                   | project full, loading, load error                                                                                                                         |
| `questions/+layout.svelte`                                                   | ask about saving first, no questions, question outside the chosen categories, `handleJump` (next, previous, category intro, results, back target, labels) |
| `questions/+page.svelte`                                                     | intro not shown: redirect; too few categories: no start                                                                                                   |
| `questions/category/[categoryId]/+page.svelte`                               | category intros not shown: redirect; skip target                                                                                                          |
| `bookmarks/+page.ts`, `bookmarks/compare/+page.ts`, `nominations/+layout.ts` | tool off: redirect                                                                                                                                        |
| `VoterNav.svelte`                                                            | which items are disabled or left out                                                                                                                      |

### Evidence

`controller.test.ts`, 23 tests, 3 seconds:

- Each row of the tables above as a named case.
- Every combination of the settings and the voter's state the controller reads (331 776 states) with 18 wanted views, six million decisions: none goes in a circle, and none shows a view whose own conditions are unmet.
- From every one of them, meeting each condition in the way reaches the wanted view or a dead end that says why (closed, full, load error, no questions, unknown question).
- From every one of them, the next step alone leads from the front page through every chosen question to the results, and the previous step leads back.

The walk over every state found one fault in the first draft at once (a forwarded view lost the fact that it was also gated), which a page-by-page design shows only in a browser.

### What stays outside

- **Which elections and constituencies are implied.** `selectionOrder.ts` and `impliedParams.ts` already decide it from the data. The controller reads the result as `needed`, `chosen` or `implied`.
- **Results tabs and the entity drawer.** They are places within one view, and keep their address rules.
- **Popups** (tracking consent, returning voter, notification). They are conditions over the same facts and belong here; not modelled yet.

### Differences from the present app, by choice

- A picker shown as a gate keeps the address of the wanted view. Today the address changes to the picker's and carries `next=`.
- `/elections` asked for by hand while the election is implied leads on to the questions. Today it leads to the constituency picker even when a constituency is chosen.
- A gated menu item need not be disabled: pressing it leads through the gate. `availability` reports `gated` with the condition, so the menu can keep disabling it.

## Step 2: screens from the state

Built on the same branch. The Voter App runs from the controller: front page, intro, pickers, answer saving, questions intro, category intros, questions, results, bookmarks, comparison, nominations.

### How it is put together

| Piece                        | What it does                                                                                                                                                                            |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `address.ts`                 | Reads the address as a wanted view, and writes a wanted view as an address. Nothing else.                                                                                               |
| `voterFlow.svelte.ts`        | Collects the facts from the voter context, asks the controller, and offers the answers to components: the view to show, the steps, what is open, the suggestions, `go()` and `href()`.  |
| `VoterViewHost.svelte`       | One host in the Voter App's layout. Shows the resolved view, changes the address when the controller forwards, and loads the questions and nominations when the wanted view needs them. |
| `screens.ts`                 | One table: view to screen.                                                                                                                                                              |
| `Screen.svelte` and `parts/` | Draws a screen that is given as a list of parts (hero, heading, body, actions).                                                                                                         |
| `screens/`                   | The screens that are still one component each.                                                                                                                                          |

The route tree stays, as the grammar of the address only. The pages under it for the pickers, the questions intro, the category intro and the question are empty files, and the load functions and redirects that guarded them are gone.

### The table

| View                                                                           | Screen                                                                  |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| home, intro, info, about, privacy, nominations, results, bookmarks, comparison | the route's own page, unchanged                                         |
| elections, constituencies                                                      | one component each (`ElectionsScreen`, `ConstituenciesScreen`)          |
| questionsIntro                                                                 | `QuestionsIntroScreen`                                                  |
| question                                                                       | parts, see step 3                                                       |
| categoryIntro                                                                  | parts: `CategoryHero`, `CategoryHeading`, `CategoryInfo`, `StepButtons` |
| answerSaving                                                                   | `AnswerSavingPage`, as before                                           |
| noQuestions                                                                    | parts: `EmojiHero`, `SuggestionButtons`                                 |
| full                                                                           | parts: `EmojiHero`, `FullNotice`                                        |
| loading, loadError, notFound, maintenance                                      | one small component each                                                |

`StepButtons` and `SuggestionButtons` take their content from the controller (`steps`, `suggest`), so a screen made of parts needs no logic of its own.

### What it showed

- **It works.** In a browser on the default data: front page, intro, then `/questions` shows the constituency picker in place, then the answer-saving page, the questions intro, a category intro, and the questions with their next and previous steps. `/results` asked for with nothing chosen shows the picker at that address and the results once chosen. The menu disables and enables its items from `availability`.
- **The pages lose their logic.** The constituency picker lost about 40 lines of `next=` handling, the question layout its branches for answer saving, no questions and jumps, the questions intro its redirect. Outside tests the change is 1 415 lines in and 1 456 out, with the controller, host and table included.
- **One more condition appeared.** A full page load with a constituency in the address failed on the server, because the data root is empty when the facts are first read. It became a fact (`base`) and a condition (`baseReady`), found and fixed in one place.
- **Parts are easy where a screen has no state of its own**, and the category intro, no questions and full screens are such. The question screen is not: its parts share local state (disabled while saving, the delete epoch, validity, the preview drawer). Splitting it needs that state moved into the flow first.

### Cost and open ends

- **The data loads in the browser.** The questions and nominations were loaded by a route `load`, which also ran on the server. The host now loads them once the selection is known, so a located view's first paint is a loading screen. Keeping server rendering means resolving the view in a server load as well; the controller is pure, so it can run there.
- **Forwards are client-side.** A view that leads on (an implied step, a question outside the chosen categories) changes the address in the browser instead of answering 307.
- **33 unit tests in four files** (front page, intro, voter layout, menu) fail: they mock the voter context and need a stub of the flow. Ten test files of the deleted load functions went with them; the controller's tests cover the same rules.
- **Browser tests.** The existing `voter-journey` project passes, 5 of 5, after one change to the shared walker: a picker counts at any address, since it stands in for the wanted view. Its first run found one real fault, a lost results link on the category intros: the top bar of the questions section was set by the question screen alone. The host sets it now. The other voter projects were not run; those that assert `/elections`, `/constituencies` or `next=` will need the same kind of change.
- **Not modelled yet:** an election implied because it alone has nominations (the counts are not a fact), the popups, pausing a video when a gate replaces a question, the results' tabs and drawer.
- **Not tried:** several elections, constituencies first, answer saving as a popup.

## Step 3: the question from parts, and a door for a program

The operator accepted step 2 on 2026-12-31 and named two aims: all app state in one central place, with the question screen's split as the natural next step, and a later AI chat that can navigate the app and knows its routing logic.

### The question screen

`questionState.svelte.ts` holds what the question screen kept to itself: which question is shown, whether the inputs wait, the input's validity, when the input must be mounted anew, the entity of the preview drawer, and the acts (`setAnswer`, `confirm`, `deleteAnswer`, `next`, `skip`, `previous`, `startFromHere`, `openPreview`). The flow owns one, as `flow.question`.

With that, the screen is a row in the table like the others:

| Place                        | Parts                                                                       |
| ---------------------------- | --------------------------------------------------------------------------- |
| setup (no place on the page) | `QuestionSetup`: progress bar, video, preview drawer, the `start` parameter |
| note                         | `QuestionMatchesSoFar`, when the results preview is on                      |
| hero                         | `QuestionHero`                                                              |
| heading                      | `QuestionTitle`                                                             |
| body                         | `QuestionBackground`                                                        |
| actions                      | `QuestionImportance`, `QuestionAnswer`, `QuestionSteps`                     |

The table gained two things for it: a part can say `when` it is shown, and a screen can have `setup` parts. No part holds state, so any of them can stand in another screen.

### The door for a program

`port.ts`, reached as `flow.port`, in plain data:

- `guide()`: every view in words with its conditions in the order they are checked, and what is shown or where it leads when one is unmet. Text for a program's instructions, made from the same tables the controller decides from, so it cannot fall out of step.
- `describe()`: the wanted view, the shown view, the condition in the way, the steps, the suggestions, every view's conditions with which are met, the answer count, a picker's choices, and the shown question with its choices and answer.
- `act(command)`: `go`, `step`, `select`, `chooseSaving`, `answer`, `deleteAnswer`. A move answers at once which view it leads to and which condition stands in the way, before the page has changed.

Every act goes through the controller the way a button does, so a program reaches nothing a voter cannot. `explain(facts)` in the controller is the routing logic as data, tested against `resolve` over every state.

Tried in a browser by a script that uses only the port: asked for the results, was told the constituencies stand in the way, chose one, asked for a question, was told the answer-saving choice stands in the way, chose, answered six questions and reached the results. In development the port is on `window.__voterFlow`.

### Evidence

- 24 controller tests pass, `svelte-check` reports no errors.
- The existing `voter-journey` browser project passes 5 of 5 on the question built from parts.
- Its first run failed 2 of 5 and showed the one rule a part must keep: read values that tell their readers only when they change. The shown question was read anew with every change of the facts, so the answer input, which seeds its own selection when the question changes, cleared an unfinished ranking. The question is a derived value now.

### Open after step 3

- The pickers and the questions intro are still one component each; their state (the selection being made, the chosen categories) is the next to move.
- The results' tabs, entity drawer and nomination are not yet part of the intent, so a program cannot open a candidate through the port. The audit of URL parameters lists them: https://claude.ai/artifact/5h6G2hKVHGSAbHNWCRW3PA
- The port describes and acts but does not yet say what an act would change beyond the view (for example how many answers remain after one).

## Step 4: selection out of the address, Commands, short ids

Asked by the operator on 2026-12-31 as three further spikes.

### The selection without `electionId` and `constituencyId`

`contexts/voter/chosenSelection.svelte.ts` keeps the chosen elections and constituencies in the tab (session storage). The voter context, the controller and the filter context read it instead of the address, and the pickers write it through a Command. An address that still names the ids, as a link made earlier or the saved-answers popup does, gives them to the tab's state and loses them, so old links keep working.

Tried in a browser: no address carries a selection; a reload keeps it; an old link with `?constituencyId=` shows the results and the parameter is gone.

What it costs, and what it leaves:

- **A shared link carries no constituency.** The receiver meets the picker in place and chooses their own, then sees what was shared. For results that is arguably right, since they depend on the receiver's answers too.
- **The server does not know the selection**, so it cannot render a view that depends on it. The controller waits for the browser before deciding those views. A cookie would let the server know.
- **The results' own load** canonicalised `/results` to `/results/<election>` from `electionId` in the address. With none there it does nothing, and the layout's fallback to the current election serves. It belongs in the controller with the rest of the results' place.
- **The support form** read the selection from the address for its context and now sends none. It should read the voter context.
- **Removable once old links need no support:** the persistent search parameters in `buildRoute`, `paramState`, `addressWithoutUnknownIds` and the layout load that calls it.

### The controller's acts as Commands

`commands/voter/index.ts` is the Voter App's registry in the Admin App's form: a description as a tool states it, a zod schema of the payload, and the effect. `voterFlow/commandHandlers.ts` carries each out through the controller, and a transport runs them in the browser and answers the same `CommandResult` a server Command does. They are called as `flow.commands.<name>(payload)`, the way a page calls `getAdminContext().commands.<name>(payload)`.

| Command              | Effect | What it does                                                               |
| -------------------- | ------ | -------------------------------------------------------------------------- |
| `goTo`               | read   | Ask for a view. Answers the view it leads to and the condition in the way. |
| `takeStep`           | read   | Next, previous or skip from the shown view.                                |
| `chooseSelection`    | change | Choose elections, constituencies or both.                                  |
| `chooseAnswerSaving` | change | Device or tab; only while the app asks.                                    |
| `answerQuestion`     | change | The shown question or a named one.                                         |
| `deleteAnswer`       | delete | The shown question or a named one.                                         |

The pickers call `chooseSelection`. The door for a program lost its own `act`: it now hands out these Commands, and `tools()` lists each with the JSON Schema of its input, which is what a chat model takes as a tool definition. A payload that fits no schema is refused with the issues named, as on the server.

Differences from the Admin App's Commands, by need:

- They run in the browser, because the voter's answers and choices are kept there. No writer is involved, since nothing is written to the database.
- The schemas are sent to the browser, where the Admin App keeps them on the server.
- `programUse` is unset: no connected program is given them. A chat inside the app is not a connected program.

Not yet Commands: what the question parts and the answer-saving page do (they call the question state directly), the choice of question categories, importance, bookmarks, filters and the places within the results.

### Short ids

`utils/shortId.ts` and `short-ids.sql` beside this file. A short id is a row's number within its project, written in 29 characters with a check character at the end:

- **Alphabet** `123456789bcdfghjkmnpqrstvwxyz`: no vowels, so no words; no `0`, `o`, `i`, `l`, so nothing to mistake. Capitals, spaces and hyphens are accepted, and a typed `i` or `l` is read as `1`.
- **Length** grows with the project: 3 characters for the first 840 rows, 4 up to 24 388, 5 up to 707 280.
- **Check character**: the sum of each character's value times its position, modulo 29. Because 29 is prime it catches every single mistyped character and every swap of two neighbours, which the test proves over 4 000 ids. A typo names nothing instead of another row.
- **Database**: one counter per project shared by every table, so an id names one row of the project whatever its kind; a `short_id` column on elections, constituency groups, constituencies, question categories, questions, organizations, candidates, factions, alliances and nominations; given by a trigger on insert and never changed; `resolve_short_id(project, id)` says what an id names.

Tried on the local data in a transaction that was rolled back: 756 rows got ids of 3 characters (`1gx`, `1hz`, `x32`), none used twice, an update cannot change one, and the database writes the same ids as the app's function for nine test numbers.

Choices made, the operator's to overrule:

- **One counter per project, not per table.** Ids stay unique across kinds, so an address can be as short as `/x32` later. The price is that ids run out of 3 characters sooner.
- **Numbers in order.** An id shows roughly when its row was made and how many rows a project has. If that matters, the number can be scrambled per project before it is written, at no cost in length.
- **Not wired into the app.** `address.ts` is the one place where an address becomes a wanted view, so it is where a short id would be read and written. It needs the id on the data objects, which is a change to `@openvaa/data` and the data adapter.
- **`external_id` stays** what imports match by. A short id is for addresses only.

### Evidence for step 4

- `svelte-check`: no errors. Tests: 24 of the controller and 5 of the short ids pass.
- Browser, by a script that only calls Commands: asked for the results, chose a constituency, asked for a question, chose answer saving, answered, took a step, reloaded. No address carried a selection.
- The existing `voter-journey` browser project passes 5 of 5 with the selection kept in the tab and the pickers calling a Command.

## Step 5: shared links, the place within the results, short ids in addresses

Asked on 2026-12-31: carry on, and when the receiver's own selection makes a shared link invalid (the candidate is not nominated in that constituency), show a dialog or a warning, with the right constituency suggested if possible.

### A link to a candidate outside the receiver's selection

Before this step the details simply did not open, and nothing said why.

- **The intent names the candidate.** `Intent.entity` (`type`, `id`, `nominationId`) is read from the address by `address.ts`.
- **One new fact, `linked`**: `none`, `checking`, `present` (in the loaded selection), `placed` (nominated in the project, but not in the selection, or nothing is chosen yet) or `missing` (nominated nowhere).
- **One new decision, `notices(resolution, facts)`**: what to say over the shown view. Three notices: `linkedEntityElsewhere`, `linkedEntityMissing` and `linkedEntitySuggestsSelection`.
- **One new read, `getNominationPlaces`** in the data provider: the elections and constituencies where a candidate or party is nominated. The flow reads it once for each named candidate, with the candidate's name.
- **One dialog, `parts/LinkedEntityNotice.svelte`**, mounted by the host. Texts `results.linkedEntity.*` in seven languages (the translations need a native reader's check).

What the receiver sees:

| Receiver                           | Shown                                                                | Offered                                                                   |
| ---------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Nothing chosen yet                 | The constituency picker, with "Use the link's constituency?" over it | "Choose Uudenmaa South", "Choose another constituency"                    |
| Another constituency chosen        | The results, with "Not on the ballot in your constituency"           | "Switch to Uudenmaa South" (up to three places), "Stay in Uudenmaa North" |
| The candidate is nominated nowhere | The results, with "Not found"                                        | "Back to results"                                                         |

Choosing the offered constituency goes through the `chooseSelection` Command, the address stays, and the details open by themselves. Elections the receiver chose stay chosen, with the candidate's election added. A closed dialog stays closed for the same candidate.

A change this needed: `flow.choose` leads on to the next step only from a picker the voter asked for. A picker shown in place of another view gives way to that view by itself, and a view that is shown reads the new selection where it is.

### The place within the results

`Intent` also carries `electionId` and `tab` (an entity type). `placeResults(intent, facts)` in the controller decides the place from a new fact, `results` (each election with nominations and its entity types):

- an election or a list that is not asked for is implied (the only election, the election's first list) and stays out of the address;
- one that is asked for but has no list is dropped, and the address is corrected through the controller's ordinary forwarding;
- several elections and none asked for: the voter chooses (`pickElection`).

The two results loads (`[[electionTab]]/+layout.ts` and the innermost `+page.ts`) are deleted. They had been inert since the selection left the address. `flow.port.describe()` gives the place and the lists on offer, and `goTo` takes `electionId`, `tab` and `entity`, so a program can open a list or a candidate.

A finding: a list or open details can only be written in an address after their election (every segment is optional, so `/results/organizations` reads as an election called `organizations`). `flow.href` fills the implied election in.

Still decided twice: `voterContext.currentResultsElection` and `currentResultsEntityType` read the route params by the same rule as `placeResults`. The results components read those and `page.params`, not `flow.results`. Half an open candidate (a type without an id) and a segment that matches nothing are no longer answered with a redirect or a 404.

### Short ids in addresses

Two seams hold all of it, in `routes/addressIds.ts`:

- **Written** by `buildRoute`: the route params `categoryId`, `electionTab`, `id` and `questionId` are replaced by the row's short id. Every link of the app is built there.
- **Read** by the `reroute` hook, before the route is matched: each segment that is a short id of the project is replaced by the row's id. Route params therefore still hold ids, and no component changed. Only the address bar and the links hold short ids.

Because the alphabet has no vowels, no route word (`results`, `questions`, `candidates`) and no locale prefix can be a short id, so a segment is never mistaken.

Seen in a browser on the default data: `/results/123/candidates/candidate/d5p`, `/questions/category/1bn`. A reload opens the same candidate, `D5P` in capitals does too, and one wrong character (`d52`) names nobody and gets the "Not found" notice above.

Shortcuts of the spike, and what the real thing needs:

- **The app reads every short id of the project at once** (`public.short_ids`, 49 kB for 756 rows). A project with thousands of candidates needs the short id read with each row (on the `@openvaa/data` objects) for writing, and `resolve_short_id` for reading one address.
- **Single-project mode only**: the hook reads `PUBLIC_PROJECT_ID`. In host mode the ids must be kept by host.
- **`nominationId` stays long** in the query. As a short id names one row of the project whatever its kind, a nomination's short id alone could be the whole link to a candidate.
- **The SQL is not a migration.** It is applied to the local database by hand. Without it, addresses carry ids as before.
- **Tests take ids from the address.** With short ids on, `voter-journey` passes 2 of 5: the helpers build a locator from the question id in the address (17 such reads in the voter specs, fixtures and helpers). They need the id from the page instead.

### Evidence for step 5

- `svelte-check`: no errors. Unit tests: 34 of the controller, 5 of the short ids, and all 745 of `lib/routes` and `lib/voterFlow` pass.
- Browser scripts: the four shared-link cases above; the results' place (plain, a stale election in the address, a Command to another list); short ids (a card's link, reload, capitals, a typo, a question).
- `voter-journey` browser project: 5 of 5 with ids as before (short ids switched off in the local database), 2 of 5 with short ids on, for the reason above.

## Step 6: every view, the follow-ups, the results, server rendering

Asked on 2026-12-31: were all voter views gone through, what about the three suggested follow-ups, the results in the same paradigm, and server rendering.

### Every view is drawn from the table

Before this step nine views were still the pages of their own routes, only gated by the controller. Now `screens.ts` has no `'route'` entry for a view of the Voter App:

| Drawn from                               | Views                                                                                                                                                                                        |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Parts                                    | category intro, question, no questions, full                                                                                                                                                 |
| One component, moved from its route page | home, intro, info, about, privacy, nominations, bookmarks and comparison (one component), results, elections, constituencies, questions intro, answer saving, loading, load error, not found |
| The app's root layout                    | maintenance                                                                                                                                                                                  |

A route file of the Voter App is now either a comment (the address grammar) or a load that reads data: `(voters)/+page.ts` and `intro/+page.ts` (the counts for the steps) and `nominations/+layout.ts`. No route file decides or redirects.

### The three follow-ups

1. **`start` is a Command.** `startFromQuestion` chooses every category, makes the question the first and goes to it. An address with `?start=…` (a link from outside the app) is answered by the host calling the Command once, and the address it goes to has no parameter left. A finding: the host must call it once per address, because the Command changes the facts the host's effect reads; without that guard it restarted the navigation forever.
2. **The results' place** was done in step 5. This step also makes it the only decision: see below.
3. **`isVoterAppPath` and its tests are deleted.** Nothing builds a `next` target.

### The results in the same paradigm

- The three results route files are one screen, `screens/results/` (`ResultsScreen`, `ResultsLists`, `ResultsList`), in the table as `results`.
- They read `flow.resultsPlace` and no route param. The voter context's `currentResultsElection` and `currentResultsEntityType` follow the same place (`resultsPlaceOf`, set by the flow), so the election and the list are decided once, by `placeResults`.
- Changing the election, changing the list and closing a candidate's details are `goTo` Commands (`keepScroll` keeps the place on the page).
- A finding: the route builder keeps the route params of the present address, so an address of the results must write each member, also the absent ones. Without it, closing a candidate's details went to the same address.
- The existing `voter-results-redraw` browser tests, which assert by DOM identity that the results do not remount, pass 7 of 7.

Not done: the results as parts (intro, election picker, list tabs, list, drawer), and Commands for filters, bookmarks and the answer editor in the results.

### Server rendering

What the app did before the spike: the server redirected to a picker, and drew the frame of a page. It never drew the questions or the results, because the data of a selection and the count of the visit are read in the browser, and the elections reached the data root in an effect, which does not run on the server.

What the spike does now:

- **The selection travels in a session cookie**, `voter-selection` (ids only, `contexts/voter/selectionCookie.ts`), instead of session storage. The root server load reads it, so the server and the browser decide from the same facts. The selection is therefore shared by the tabs of a browser session.
- **The elections and constituencies are given to the data root before the first render**, on the server too (the root layout).
- **The flow no longer waits for the browser.**

Seen with scripts switched off: `/questions`, `/results` and `/bookmarks` without a selection are drawn by the server as the constituency picker, in place. With the cookie the server knows the selection and draws the loading state for those views, as before the spike, and the picker when it is asked for.

Two findings:

- A picker the server draws can be used before the browser has taken it over, and those presses are lost (the journey test deselected an election and found the button still enabled). The host therefore keeps a server-drawn view `inert` until hydration, except the five views that are only text and links.
- A forwarded address (an implied step, a corrected results address) is still forwarded by the browser. The server could answer it with a 307 from the same `resolve`.

Drawing the questions and the results on the server is now possible but not done: it needs the selection's data read in a load (the cookie gives the server the selection) and the visit counted by the server.

### Evidence for step 6

- `svelte-check`: no errors.
- Unit tests: 34 of the controller. Whole frontend suite: 33 of 24,051 fail, in the four files known since step 2 (front page, intro, voter layout, `VoterNav`), which need a stub of the flow. The tests of the privacy, about and info pages were pointed at the moved files and pass.
- Browser scripts: all 14 addresses show their view with no page error; the four shared-link cases; the results' place; closing a candidate with Escape; `?start=true`; the cookie written and the address without a query.
- Browser test projects, with short ids switched off: `voter-journey` 5 of 5, `voter-results-redraw` 7 of 7. The first run of `voter-journey` on this step failed 2 of 5 on the two findings above (closing the details, the picker before hydration); both are fixed.
- Not run: the other voter browser projects and the full suite.

### Open after step 6

- Moved onto `akita-ship-wip` (d19f3ddf8, with PR 1041 merged) on 2026-12-31 as one commit; the 22 commits of the steps stay at a5b580f0f. Ten files conflicted, none where the two sides wanted different behaviour. The question state now uses the base's `inputEpoch` helper to mount the input anew. On the new base `voter-journey` passes 5 of 5 and `voter-results-redraw` 7 of 7.
- A decision the base makes outside the controller: the Voter App's layout shows the saved-answers popup unless the route is under `(located)`. It could ask the controller instead.
- Short ids: read them with each row instead of all at once, key them by host, shorten `nominationId`, and give the tests another source for ids than the address.
- The dialog's texts need a native reader.
- The 33 unit tests need a stub of the flow.

## Step 7: the Contestant App in the same paradigm

Asked 2027-01-01: bring the Contestant App to the same paradigm, with an eye on what the other threads change.

### What was there

The Contestant App already had two of the three pieces: a gate list (`CONTESTANT_GATES`, decided by the shared `firstNeededGate`) and the task state (`taskStateOf`: what is left, what is open, where each button leads). What was still spread out was who is shown what: thirteen conditions in the server hook, eight loads and three pages.

| Condition | Where it was decided |
| --- | --- |
| a session on an entry screen | server hook (`appGates`) |
| registration offered, by mode | three server loads (`refuseUnlessRegistrationOffered`) |
| a code or link request held | an effect in each of three pages |
| no session on a protected view | server hook and the protected layout's load |
| an administrator with nothing to edit here | the protected layout's load |
| a gate to pass | the protected layout's load and view |
| the list of entities read, none, one or several | the root page's load |
| an entity page without an entity | the resolver page's load |
| an entity the user edits | the entity layout's load |
| the entity read, failed or not found | the entity layout's load |
| a nomination | the `(nominated)` layout's load |
| the editor open | the `(edit)` layout's load |
| the preview open | the preview page's load |

### The controller

`apps/frontend/src/lib/contestantFlow/`, pure TypeScript like the Voter App's: `views.ts` (22 askable views, five shown only in place, the conditions), `facts.ts`, `controller.ts` (`resolve`, `availability`, `suggest`, `explain`), `address.ts` (route to intent and back, facts from the loads' data), `follow.ts` (what a load calls).

Three things differ from the Voter App's controller, all because the facts here are read on the server, in stages, and guard a signed-in user's data:

- **It decides as far as the facts reach.** A fact not read yet is `undefined`; the resolution then names it as `pending` and changes nothing. Each load asks with what has been read so far, and a test holds that more facts never take a decision back.
- **A forward is answered with its first hop** (`via`), as a 307, and the next request decides again on what it reads. The browser's copy resolves to the end, for the menu and a program.
- **The gates and the task state stay where they are.** The first needed gate is a fact (any string), so a gate another thread adds to `CONTESTANT_GATES` is shown with no change here. The next step is read from the task state.

The seven loads below the hook are now one call each (`follow` or `followData`). They still run where they ran, because that is where each fact is read; none holds a rule. The three pages' own effects are one effect in the Contestant App's layout, over `flow.forward`, which follows only the condition the server cannot know.

`ContestantFlow` (`contestantFlow.svelte.ts`) is the browser's side: `intent`, `facts`, `resolution`, `next`, `open(entity)`, and a `port` for a program (`describe`, `tools`, `goTo`, `takeStep`; `window.__contestantFlow` in dev). `tools` lists the views and the existing Contestant App Commands, which already store everything the user edits.

### What it showed

- **A redirect loop in today's rules**, found by the exhaustive test. For a user with one entity whose data the read does not find, the entity load led to the app root and the app root led back to the entity. Two existing tests asserted each half. The controller shows the read-failure view in place for that case.
- The existing tests of the loads were the parity check: of 2,869 Contestant App unit tests, all but those of three files passed untouched. Changed: the entity load's two tests of the loop, the editor guard's test data (it now needs the parent data a real request has), and the three pages' tests of the moved effect, which are now a test of the flow.
- The paradigm fits, and more cheaply than in the Voter App, since the loads already passed their facts down.

- **A fault of step 6, found by the contestant browser tests.** Step 6 gave the election data before the first render in every app, so the nomination editor's election step was drawn on the server and its Continue could be pressed before it worked. The early data is now the Voter App's alone, whose host keeps a server-drawn view unusable until it is hydrated. A host for the Contestant App would need the same guard.

### Evidence for step 7

- Types clean. Unit tests: 33 of the flow; 3,571 of the Contestant App, the routes and the Voter App's flow, all passing.
- Browser test projects, short ids off: `contestant-journey` 7 of 7, `contestant-code-registration` 8 of 8, `contestant-entity-selection` 58 of 58 (57 before the fix above), `voter-journey` 5 of 5, `voter-results-redraw` 7 of 7.
- Not run: the other contestant projects (identity provider, password recovery, mail registration, the scans) and the full suite.

### Left as it was

- The server hook's two session rules (`appGates`), shared with the Admin App. The controller states the same two conditions and the protected layout asks it.
- The registration guard's three loads and the password reset's load: small, and on pages the sign-in threads are changing.
- The screens: every view is still its route's page. A `SCREENS` table and one host, as in the Voter App, would be the next step; pages with form actions keep their route file for the action.
- The protected layout's gate view (`GateOutlet`), which PR 1047 and the sign-in thread both change.

### Where the other threads meet it

- PR 1047 (second factor before the password) and the sign-in thread's contestant second factor add entries to `CONTESTANT_GATES`: no change needed here.
- The SaaS build's "Your settings" screen shared with the Contestant App is the `settings` view; its rules on who may open a closed app become facts of `resolve` (a closed app is one more condition before `signedIn`).
- PR 1045 (voter data kept and cleared in one place) touches the Voter App's context, not the controller.
