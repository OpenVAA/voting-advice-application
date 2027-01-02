# Phase 375, part 3: the results' place

Built 2027-01-02. Commit e8b489db4.

## Built

- The intent of the results carries `electionId`, `tab` and `entity`, and says when the address is `malformed`. `address.ts` reads and writes them.
- `placeResults` in the controller decides the election, the list and the open details from the intent and the new fact `results`. `flow.resultsPlace` is what the three results screens read; the voter context's `currentResultsElection` and `currentResultsEntityType` follow it.
- Moves within the results go through `flow.goInResults`. No results screen calls `goto`.
- The two results loads are deleted. The controller corrects an address that names an election the voter did not choose, adds the only chosen one, and takes half-named details out. A last segment that names nothing is a 404.

## Choices made for the operator

- A corrected results address is followed by the browser, no longer answered by a load's 307. Phase 377 answers on the server what it can.
- The shared-link notice stays mounted by the results list and the two pickers, not by the host: the pickers still have addresses of their own until phase 377.

## Evidence

- Unit: `src/lib` and `src/routes/(voters)` 21,618 passed, 60 skipped; typecheck 0 errors; lint clean.
- Browser on e8b489db4, each wrapper exit 0: `voter-results-redraw` 7 of 7, `voter-journey` 5 of 5, `perm-org-matching` chain 848 of 848.
