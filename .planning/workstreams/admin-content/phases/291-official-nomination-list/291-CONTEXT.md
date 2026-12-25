# Phase 291 context: Official nomination list

**Goal:** an admin uploads the official list, sees how each row compares with the stored nominations, and confirms, corrects and adds them in bulk. Requirements LIST-01 to LIST-07. Started on the coordinator's go-ahead (2026-12-24), not the operator's own, so the phase waits for the operator's review. Same branch, no pull request, nothing deployed.

## The operator's rulings (2026-12-24)
- The main identifier is the one the bank sign-in gives: the personal identity code or the birth date by default, sometimes another.
- Matching is flexible, since lists come in different formats.
- The identifiers are kept readable, in a protected table.

## Decisions
- **D-01 The list is read and compared in the browser.** Only its identifiers go to the server, to be looked up; they are neither stored nor logged. The comparison is a pure function, so a choice is recomputed without a round trip.
- **D-02 No stored identifier leaves the database for the comparison.** The database answers which candidates a value names. The one place an admin sees one is the recorded look-up on a contestant's page.
- **D-03 Only an exact match on a unique key is confirmed in bulk:** an identity code, another identifier or an external id, or a birth date with the name. Everything else shows likely candidates for a person to choose. An identifier whose holder has quite another name also asks.
- **D-04 Confirming a row publishes it:** the candidate and the party it stands under are confirmed with it, else voters would not see it. A parent request that waits for a decision is left to the pending tasks.
- **D-05 A candidate created from the list is unconfirmed** (A7) and is confirmed from the list in a second step.
- **D-06 A nomination missing from the list is only listed** (A8); the admin can select such nominations and remove their confirmation.
- **D-07 At most 500 changes a batch,** each batch all or none (about 2.5 s).
- **D-08 The mapping is remembered in the browser** by header, with the constituencies and parties given a counterpart; nothing of a person.
