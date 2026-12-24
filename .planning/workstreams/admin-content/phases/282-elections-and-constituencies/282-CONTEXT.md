# Phase 282 context: Elections, Constituency Groups and Constituencies

**Goal:** an admin builds and changes the electoral structure of a project. Requirements STRUCT-01 to STRUCT-05. Started on the coordinator's go-ahead (2026-12-24), a reversible choice.

## Decisions
- **D-01 Three collections, one format.** `openvaa-structure` v1 holds elections, constituency groups and constituencies, because each refers to the next. The three list pages open the same Export and Import. IO-01 is pulled forward from Phase 285, which then keeps the generic write for the other collections.
- **D-02 Links are fields.** An election's groups and a group's constituencies are reference lists stored in join tables. The writer reads them as if they were columns; one database function writes the row and its links together, over the row's version.
- **D-03 Who is bound.** A parent cycle is refused for every writer. A nomination shape or a removed link that stored nominations contradict is refused for a signed-in user, an import included. The service role is not bound: seeds and the contestant app's tests change shapes under stored nominations on purpose, and the contestant app copes with it.
- **D-04 The refusal names nominations by id only.** The page reads their names on the admin's own session.
- **D-05 A delete is previewed.** The database counts what goes and what changes; the delete carries the counts and is refused when they no longer hold.
- **D-06 A question that applies only to the deleted election or constituency blocks the delete.** Taking the last id out of its scope would make it apply everywhere. Where other ids remain, the id is taken out.
- **D-07 Not in the editor:** colours, custom data and subtype (import only), and images (Phase 283, with the entities).
