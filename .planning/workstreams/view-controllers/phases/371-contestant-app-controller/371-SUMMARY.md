# Phase 371: Contestant App controller

## 371-01: the controller and the loads

- `apps/frontend/src/lib/contestantFlow/`: `views.ts` (22 askable views, five shown only in place, 13 conditions), `facts.ts`, `controller.ts` (`resolve`, `availability`, `suggest`, `explain`), `address.ts` (route to intent and back, facts from the loads' data), `follow.ts` (what a load calls: `follow`, `followData`, `leaveFor`). Written on the kernel's types (`#lib/flow`).
- The seven loads below the server hook are one call of the controller each; none imports `redirect`. The three entry pages' own `goto` effects are gone: the contestant layout follows `flow.forward`, the one forward only the browser can decide.
- The guard's lists shrank by seven loads and two pages.
- The loop for a user whose only entity the read does not find is answered in place and logged, the same rule and log line as PR 1050, so that PR merges without a change of behaviour.
- CCON-05: `sessionRules.test.ts` holds the hook's gate row and the controller to one answer for every view (entry screens, protected routes, both targets). The password reset is outside the protected group; its own load asks for a session, with the same answer.
- CCON-07 waits for the `preview` fact (`admin-components`, phases 366 to 368): `routes/contestant/+layout.svelte` keeps its closed-app check until then.
- Found on the way: the app root's page has the route id of the protected group, not of `ROUTE.ContestantAppHome`, so the browser's flow read no intent at the root. `address.ts` maps both.

## 371-02: the browser's side

- `ContestantFlow` (`contestantFlow.svelte.ts`) is built once by the contestant context and read as `contestantCtx.flow`: `intent`, `facts`, `resolution`, `forward`, `next`, `open(entity)`, and a `port` for a program.
- The layout follows `flow.forward`.
- A choice, the operator's to overrule: the menu keeps reading the task state for what it closes, its reasons and its badge. The task state owns those rules (CCON-04) and feeds the controller, so routing the menu through the flow would move no rule. A test holds the two to one answer: the task state blocks exactly the items the controller's `availability` closes.

## Left as it is

- The hook's `appGates`, the registration guard's three loads (`refuseUnlessRegistrationOffered`), the password reset's load and the sign-in action's 303: on pages phase 372 turns into Commands.
- `redirectToAdminApp` in the protected layout and the entity load: leaving the app is the controller's answer (`leaves`), carried out by the load.

## Evidence

- Unit: the flow's 37 tests, and the 3,749 tests of `lib/_guards`, `lib/flow`, `lib/contestantFlow`, `lib/contestant`, `lib/routes` and `routes/contestant`.
- Browser, after the controller and the loads: `contestant-journey` 7 of 7, `contestant-code-registration` 8 of 8, `contestant-entity-selection` 58 of 58. After the flow moved onto the context: see STATE.md.
- `akita-ship-wip` with PR 1050 merged in on 2027-01-01 (0c4cb3e13).
