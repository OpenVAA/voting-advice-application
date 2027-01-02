# Phase 377: Server Rendering of the Voter Views

Built 2027-01-02.

## Built

- The project's elections and constituencies are given to the data root before the first render, on the server too, for the Voter App's addresses only. The Contestant App and the Admin App are drawn as before.
- A view that needs the selection shows the step that is left in its own place, at its own address. `/results` without a selection is the elections' step, then the constituencies', then the results. The detour over `/elections?next=…` is gone, and `next` with it.
- The located load reads what the step is drawn from (`lib/voterFlow/readStep.ts`, shared with the steps' own loads) and reruns when the selection changes (`SELECTION_DEPENDENCY`), which the Commands `chooseSelection` and `clearAnswers` ask for.
- Forwards the server can decide are redirects: the results' corrected address, and the one election the nominations leave on offer.
- What the server drew is `inert` until the browser has taken it over, except the views of text and links.
- The notice of a shared candidate link is mounted by the host at a step as well as at the results.

## Choices made for the operator

- Questions, results, the saved list and the list of all nominations still begin with a loading state: their data is streamed, and the visit is counted in the browser.
- The steps shown in place are one address, so the browser's Back leaves the results rather than returning to the first step. The steps' own addresses keep their history.
- One page view is counted for the asked view, none for the steps shown in its place.
- Clearing the answers on a view that needs the selection shows the first step there.

## Evidence

- Unit: the whole frontend with phases 378 to 380 on top, 24,490 passed. Lint, typecheck and every repository assertion pass.
- Browser, each wrapper exit 0: the runs in the summary of phase 376; `cold-entry-dataroot` 11, of which four new ones read the first response with scripts off (`/`, `/elections`, `/questions`, `/results`); `perm-not-located-2e2cg` 5; `a11y-smoke` 38.
- Two tests took the selection off an address, which carries none since phase 374. They open a link that names it (`linkWithSelection`).
- The guard of phase 370 was red on this phase's load: its redirect moved into `follow.ts`.
