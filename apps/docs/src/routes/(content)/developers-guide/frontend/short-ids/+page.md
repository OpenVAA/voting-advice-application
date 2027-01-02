# Short ids in addresses

Addresses of the Voter App name questions, elections, candidates and the other rows by a short id, such as `/questions/3z7n`, instead of a 36-character id. Everywhere else, in the code, the data and the database's references, a row is named by its id.

## What a short id is

- It has 3 to 12 characters of an alphabet of 29 without vowels and lookalikes, so that it spells no word and can be read aloud. The last one is a check character.
- It is unique in its project, and is given by the database when the row is made: a counter of the project, scrambled, so that consecutive rows do not look alike. It never changes. See `504-short-ids.sql`.
- Capitals, `i` and `l` for `1`, and hyphens are read. A mistyped one fails its check character, without a question to the server.

Elections, constituencies, question categories, questions, the four kinds of entity and nominations have one. It is no secret: who may read the row is decided when the row is read.

## How it gets into an address and back

Code outside these files never sees a short id. `getRoute` and `buildRoute` take ids, and a route's parameters hold ids.

1. The data adapter notes the short id of each row it reads (`noteShortId`), for the request on a server and for the tab in a browser.
2. `buildRoute` writes it into the address. A row whose short id is not known keeps its id there.
3. The `reroute` hook puts the id back before the route is matched (`pathWithIds`). A short id it does not know, as on arrival by a shared link, it asks from `GET /api/address-ids`, which answers only for rows that the caller may read.

An address with a full id works as well. The parameters that are shortened are listed in `src/lib/routes/addressIds.ts`: `electionTab`, `categoryId`, `questionId`, `id` and the search parameter `nominationId`.

## Rules

- **Never read an id off an address yourself.** In the app, read the route's parameters, or a search parameter through `idOfAddress`. In a browser test, use `idOfAddress(page)` of `tests/tests/utils/addressId.ts`.
- **A new parameter that names a row** is added to the list in `addressIds.ts`, and its table to the tables with a short id if it has none.
