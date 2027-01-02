# Phase 378: Short Ids in the Database

**Built 2027-01-02.** Requirements SID-01 to SID-05.

## What there is

- `short_id` on elections, constituencies, question categories, questions, organizations, candidates, factions, alliances and nominations. One counter per project, shared by the nine tables, so a short id names one row whatever its kind. Three characters name the first 840 rows, four the rows up to 24 388.
- The trigger `assign_short_id` gives it on insert. A stated value is ignored, and the id never changes while the row stays in its project.
- `resolve_short_ids(project, short_ids)` reads the rows an address names, in one call, under each table's own read rule. A hidden row answers as an unknown one.
- `get_nominations` answers `short_id` and `entity_short_id`; `get_questions` answers whole rows, so it has them already.
- `00113_short_ids.sql` fills the stored rows in the order they were made, elections first, without touching `updated_at`.

## Choices Kalle may change

1. **Constituency groups get none.** No address names one.
2. **Numbers are taken in blocks inside a long transaction** (1, 2, 4 … 256). One update of the counter for every row made 30,000 rows cost 8.5 s, because the time grows with the square of the rows. With blocks, 20,000 candidates take 5.8 s against 4.6 s without short ids. At most 255 numbers go unused per transaction.
3. **Importing a row again takes no number**, so a daily import does not lengthen the ids.
4. **A copied project gets its own short ids**, and an import that states one is ignored.
5. **Two long transactions inserting into one project take turns**, because the counter row is held until the transaction ends.

## Evidence

- pgTAP: 148 files pass on an isolated, seeded database, `99ze-short-ids.test.sql` (39 assertions) among them. It tries every single wrong character and every swapped pair of neighbours over 4,000 ids.
- `check-schema-equivalence.sh`: EQUAL. `assert:migrations-frozen`: passes. The schema advisors: 0 errors ; `yarn db:lint:sql` on the migrated stack passes.
- Seed package: unit tests and typecheck pass; frontend typecheck passes.

## Left

- **The migration's number.** The Admin App branch (PR 1052) holds `00113` to `00121`, and its first is already applied to a deployed database. So this one lands after it, takes the next free number then, and joins `get_nominations` from that branch's last body. Until then it is `00113` on this branch only, because `assert:migrations-frozen` refuses a gap.
