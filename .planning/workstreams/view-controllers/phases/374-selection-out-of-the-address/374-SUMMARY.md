# Phase 374: Selection out of the Address — summary

Closed 2027-01-02. Requirements VSEL-01 to VSEL-05.

## Built

- **The selection is kept for the visit** in a session cookie, `openvaa-voter-selection` (ids only, not `HttpOnly`, `SameSite=Lax`), in `lib/voterFlow/selectionCookie.ts`. The server reads it in `(voters)/+layout.server.ts` and `(located)/+layout.server.ts`; the browser reads `document.cookie`. The voter context's `chosenSelection` and `chooseSelection` are the one reader and writer in components.
- **No address the app builds names the selection.** `buildRoute` keeps no search param of the current address (`PERSISTENT_SEARCH_PARAMS` is gone). The pickers and the saved-answers popup keep the selection and go to a plain address.
- **An address made earlier is honoured once.** An address that names any id is the whole selection; the browser keeps it and replaces the address with the clean one (`VoterFlow.keepNamedSelection`, after each navigation). A load that redirects on the server still names the ids once (`carrySelection`), because a universal load cannot set a cookie there.
- **A kept id the project no longer holds** is forgotten in the browser and the loads read again.
- **Registry:** `chosenSelection` in `lib/privacy/voterData.ts`, `keptIn: 'visitCookie'`, cleared with the bookmarks, as the saved selection is.
- **Shared links (VSEL-04):** `getNominationPlaces` in the data provider; `lib/voterFlow/linkedEntity.ts` (pure); `LinkedEntityNotice` in `lib/dynamic-components/linkedEntity`, mounted by the results details page (details did not open) and by both selection steps (the deferred target names a candidate or party). Texts `results.linkedEntity.*` in seven languages, taken from the spike. The results' election-tab load lets a details address through when its election is not in the selection, so that the notice can explain it.

## Choices made for the operator

1. The cookie lasts for the browser session and is not `HttpOnly`, so that the browser can write it without a request.
2. An address that names one id of the two is taken whole: the other is then empty or implied, not filled from the cookie.
3. Clearing the voter's data with "keep bookmarks" keeps the chosen selection, as it keeps the saved one.
4. The notice is a dialog, closes for good for that candidate on the visit, and offers at most three places.
5. The translations of the notice other than English and Finnish need a native reader.

## Left for later

- The notice is not yet a decision of the controller (`notices(resolution, facts)` of the spike): it is mounted by the pages. Phase 375 moves it to the host.
- Extended sharing (a link that carries the sender's selection) is a to-do of the voter-compare thread; a received link opens without any cookie today and meets the notice or the picker.

## Evidence

- Unit: 12,765 passed over `routes/(voters)`, `lib/voterFlow`, `lib/_guards`, `lib/contexts`, `lib/dynamic-components`, `lib/routes`, `lib/privacy`, `lib/api`, `lib/i18n`. Typecheck clean on the changed paths.
- Browser, on a9bcd2abe: `voter-journey` 5/5, `voter-results-redraw` 7/7, `perm-localisation-positive` with its chain 714/714 (holds the three specs changed: `perm-not-located-2e2cg`, `perm-missing-nominations`, `perm-localisation-positive`).
- Browser, on e3ed17407, by hand on the demo data: a link to a candidate with nothing chosen shows the notice over the constituency step and "Choose Uudenmaa North" opens the details; with another constituency chosen the results show "Not on the ballot in your constituency" and "Switch to" opens the details; an old `/questions?electionId=…&constituencyId=…` ends at `/questions` with the selection kept.
- Not run: a browser spec of the notice in the canonical suite (joins at the close, phase 381), and the full suite.
