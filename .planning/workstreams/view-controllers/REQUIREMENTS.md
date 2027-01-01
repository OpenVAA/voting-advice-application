# Requirements: v2.30 View Controllers and Commands

Asked by the operator on 2027-01-01 after spike 057: implement the model, take the other threads' changes to the order of views into account, bring the Contestant App and the Voter App to the Command paradigm in the same batch, and structure the work as a milestone.

## Shared ground

- **CORE-01** One set of types for an intent, a resolution, a condition and staged facts, used by both apps' controllers.
- **CORE-02** A controller is pure: it imports no Svelte, no SvelteKit and no data reader, and is tested exhaustively.
- **CORE-03** A rule another workstream owns is read as a fact from the one place that owns it.
- **CORE-04** A guard keeps view conditions out of loads, pages and layouts.
- **CORE-05** Commands that run in the browser use the registry's form (`CommandDefinition`) with a local transport.

## Contestant App controller

- **CCON-01** Every condition of a Contestant App view is a condition of one `resolve`.
- **CCON-02** It decides as far as the facts read so far reach, and more facts never take a decision back.
- **CCON-03** The server answers a forward with its first hop; no combination of facts loops.
- **CCON-04** The gate list and the task state stay the owners of their rules and feed the controller.
- **CCON-05** The server hook's session rules and the controller state the same conditions, from one definition.
- **CCON-06** The browser's side offers the resolution, the next step and what is open to the layout and the menu.
- **CCON-07** A closed app and a previewer are conditions of the controller.

## Contestant App Commands

- **CCMD-01** Moves are Commands that go through the controller.
- **CCMD-02** Signing in, asking for a link, registering with a code and logging out are Commands.
- **CCMD-03** Setting and changing a password and the user's settings are Commands.
- **CCMD-04** The Commands guard covers the Contestant App with its exceptions named.
- **CCMD-05** A port describes the app to a program and lists its tools.
- **CCMD-06** A program can reach nothing the signed-in user cannot.

## Voter App controller

- **VCON-01** Facts, views and conditions of the Voter App as plain data.
- **VCON-02** `resolve`: the view shown for an intent; an unmet condition shows its view in place.
- **VCON-03** `steps` and `suggest`: the next logical step from any state.
- **VCON-04** `availability`: what else can be opened, and what closes the rest.
- **VCON-05** Answer saving, category introductions, the minimum of answers, maintenance and a closed app are conditions.
- **VCON-06** The menu and every button that continues read the controller.
- **VCON-07** No load or layout under `(voters)` decides a view.
- **VCON-08** What the voter sees is unchanged, by the existing browser tests.

## Selection out of the address

- **VSEL-01** The selection is kept for the visit in a cookie the server reads.
- **VSEL-02** No address the app writes carries the selection.
- **VSEL-03** An old link's selection is honoured once.
- **VSEL-04** A shared entity outside the receiver's selection is explained, with the fitting selection offered.
- **VSEL-05** The cookie is in the voter data registry and is cleared with the voter's data.

## Voter App screens

- **VSCR-01** One host draws every view.
- **VSCR-02** One table lists each view's parts.
- **VSCR-03** The question from parts over one state.
- **VSCR-04** The results' place is a fact; its moves are Commands.
- **VSCR-05** The results-navigation invariants hold.
- **VSCR-06** Route files hold no markup of a view.

## Voter App Commands

- **VCMD-01** Moves and the selection.
- **VCMD-02** Answers, weights, the answer-saving choice, clearing.
- **VCMD-03** Saved entities, comparison, filters, order and search.
- **VCMD-04** Feedback and the other acts that send something.
- **VCMD-05** The port: `guide`, `describe`, `tools`, `commands`.

## Server rendering

- **VSSR-01** Views whose facts the server reads are in the first response.
- **VSSR-02** A server-drawn view cannot be used before hydration.
- **VSSR-03** Forwards the server can decide are redirects.
- **VSSR-04** No other app is drawn earlier than before.

## Short ids

- **SID-01** A short id on every row an address names, unique within its project.
- **SID-02** One counter per project; the id grows in length only when the shorter ones are used up.
- **SID-03** A check character refuses a single wrong character and two swapped neighbours.
- **SID-04** Reading by short id follows the row's own read rule and the project's scope.
- **SID-05** Import and project copy handle short ids.
- **SID-06** Addresses are written with short ids by the route builder.
- **SID-07** Addresses are read back to ids before the route is matched.
- **SID-08** Short ids arrive with the rows already read; host mode works.
- **SID-09** Capitals and lookalikes are read; a typo is not found; an id still works.
- **SID-10** Browser tests run with short ids on.

## Documents

- **DOCS-01** Developers' guide: the view controllers.
- **DOCS-02** Developers' guide: the apps' Commands and the port.
- **DOCS-03** CLAUDE.md, the `components` skill, the two route READMEs.
- **DOCS-04** The code review checklist and the review skill's lens.

## Close

- **CLOSE-01** The phases' browser tests joined to the canonical suite.
- **CLOSE-02** One full browser run and the visual project green.
- **CLOSE-03** The milestone audit.

## Out of scope

- The Admin App's views: its Commands exist; its controller is not asked for.
- Customised views built from several parts, and the AI chat itself: the port is their ground.
