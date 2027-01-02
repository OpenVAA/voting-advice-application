# Phase 379: Short Ids in Addresses

**Built 2027-01-02.** Requirements SID-06 to SID-10.

## What there is

- `buildRoute` writes the short id of each row an address of the Voter App names: `electionTab`, `categoryId`, `questionId`, `id` and the search param `nominationId`. Callers keep passing ids, and route params keep holding ids.
- The adapter remembers a row's short id as it maps the row (`noteShortId` in `toDataObject`), so no request reads a list of short ids. On a server what is known belongs to the request; in a browser, to the tab.
- `reroute` puts the ids back before the route is matched. What the runtime has not read, as on arrival by a shared link, it asks from `GET /api/address-ids`, which reads `resolve_short_ids` with the request's own session and project. Host mode needs nothing of its own: the endpoint is served on tenant hosts.
- Capitals, `i` and `l` for `1`, and hyphens are read. A mistyped short id is refused by its check character without a question to the server, and the view says that nothing was found. An address with an id works as before.

## Choices Kalle may change

1. **A cold address costs one extra database call**, since a server keeps no short ids between requests. Keeping them would need a rule for hidden rows and for deleted ones.
2. **`electionId` and `constituencyId` in the search keep ids.** The Voter App writes them only in a redirect that the browser cleans at once.
3. **The address of a typed form is not corrected.** `/questions/3Z7N` stays so in the address bar until the next step.

## Evidence

- Unit: see phase 377; `shortId`, `addressIds` and the endpoint have their own tests.
- Browser, each wrapper exit 0: `voter-short-ids` 4 (an entity opened at an address of short ids and read by a new tab; a question by its short id, a mistyped one not found), `voter-journey` 5, `voter-results-redraw` 7, `eperm07-term-trigger` 3, `a11y-smoke` 38, `perm-question-weights` 15.
