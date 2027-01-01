# Phase 372, plan 01: the moves are Commands

Plan 02 (sign in, ask for a link, register with a code, set and change a password, log out, the settings; the Commands guard; the journey driven through the port in a browser) waits for PR 1048 of `sign-in-protection`, which changes those calls.

## Built

- `lib/commands/contestant/moves.ts`: `CONTESTANT_MOVE_COMMANDS` with `goTo` (`view`, `entity?`, `questionId?`, `params?`, `replace?`) and `takeStep`, each with its payload schema; `CONTESTANT_VIEWS` is held equal to the controller's `VIEW_ROUTES` by a test. They store nothing and run in the browser.
- `lib/contestantFlow/moveHandlers.ts`: the handlers over the flow, on the kernel's `localTransport`. A move answers `{ shows, unmet?, reason? }`; it refuses `leavesApp` for a view of another app and `noStep` when nothing is left to do.
- `ContestantFlow.moves` are the callers; `port.tools()` lists the moves with the Commands that store, each with its payload as a JSON Schema, and `port.moves` calls them.
- `contestantCtx.goTo(route, options?)`: what a page calls to move. It reads the route as an intent and calls the `goTo` Command; a refused move is logged.
- Fifteen navigations in nine pages go through it: profile, question, preview, the nomination editor's three steps, register, register with a code, sign in. The guard's list of pages that move holds only the sign-in page, whose Back leads to the Voter App.

## Found by the browser run

- `contestant-entity-selection` was 57 of 58 on the first run: the editor's steps pass their elections and constituencies as lists, and the move's payload took only strings, so Continue did nothing for a selection of several. Fixed (`params` takes lists), with a unit test of the address.

## Evidence

- Unit: 3,016 tests of `routes/contestant`, `lib/contestantFlow`, `lib/contexts`, `lib/_guards`, `lib/commands` and `lib/flow`.
- Browser, on the final code (233d546e7): `contestant-journey` 7 of 7, `contestant-code-registration` 8 of 8, `contestant-entity-selection` 58 of 58.
