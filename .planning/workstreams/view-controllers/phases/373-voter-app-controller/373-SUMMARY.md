# Phase 373: Voter App controller

No visible change. The conditions of the Voter App's views are decided by `lib/voterFlow`, and the loads, the layouts, the menu and the buttons that continue ask it.

## Built

- `lib/voterFlow/views.ts`, `facts.ts`, `controller.ts`: the views (14 the voter can ask for, 6 shown only in place of another), the facts as plain data, and the pure `resolve`, `steps`, `availability` and `suggest`. Facts are staged: one that is not read yet answers `pending`. A walk over every state (more than 500,000 decisions) proves that no state forwards in a circle and that every forward ends in a view that is shown.
- `address.ts`: the intent an address states and the route of an intent. `readFacts.ts`: the settings the controller reads, the selection an address comes to (`selectionOf`), and what a step's outcome means (`stepOf`). The order of the selection stays in `#lib/routes/selectionOrder.ts` and feeds facts.
- `follow.ts`: what the loads call. `leadToNeededStep` (the located load), `leadFromStep` (the two selection steps), `leadFromViewNotOffered` (all nominations, the saved list, the comparison). Each load keeps only how its own address is written.
- `voterFlow.svelte.ts`: `VoterFlow`, on the voter context as `voterCtx.flow`. It reads the facts from the context and the address and offers `resolution`, `located`, `forward`, `steps`, `availabilityOf`, `menuItem`, `suggestions`, `href` and `go`. The located layout sets its two facts, `visit` and `data`.
- Asking it: the voter layout (maintenance), the located layout (full, read error, loading), the questions layout (where the answers are saved, no questions, the forwards past an intro the project does not show, previous and next), the questions intro and the category intro (their buttons), the front page and the intro (where Start and Continue lead), and the menu (what is listed and what is open).
- The guard's lists shrank: four loads no longer redirect by themselves, and four pages no longer call `goto`.

## Left for later phases, by design

- A step of the selection shown in place of a located view is still reached by a redirect to the step's address with `next=`, until phase 374 takes the selection out of the address. The two pickers' own submit stays a `goto` until then.
- The results' place (election tab, entity tab, the open entity) stays with its three loads and layouts until phase 375; so does `(voters)/+layout.ts`, which answers unknown ids.
- The top bar's results button and the saved-answers popup still compare with `resultsAvailable` and the minimum of answers themselves. They become the controller's `availability` and `suggest` with the screens table (375) and the Commands (376).
- `preview` (a closed app an administrator may enter): `admin-components` landed the fact as `page.data.preview` in its phase 366. It becomes a fact of both controllers when that reaches `akita-ship-wip`.

## Choices made for the operator, his to overrule

- The menu closes an item when asking for it would show a step of the selection instead; it hides an item the project does not offer. This is what the menu did before, now said by the controller.
- In the browser the selection counts as settled at the address of a located view, because the located load has already led to it; the context's lists of the selected can lag a navigation.

## Evidence

- Unit: 3,084 tests of `routes/(voters)`, `lib/voterFlow` (78), `lib/_guards`, `lib/contexts`, `lib/dynamic-components`, `lib/utils` and `lib/layouts`.
- Browser, on 10eb2d768: `voter-journey` 5 of 5, `voter-results-redraw` 7 of 7, `perm-startfromcg` with its chain 675 of 675, `perm-optional-features` with its chain 895 of 895. `perm-closed-project` (1,468 tests with its chain, nearly the full suite) is left to the close; the closed branch is covered by the voter layout's unit tests.
