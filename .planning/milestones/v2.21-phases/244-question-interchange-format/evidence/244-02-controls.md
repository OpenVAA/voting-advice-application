# 244-02 negative controls

Every control below was seen failing, then restored. Gate lines are from `244-applied-versions.txt` (applied list `00001 … 00028 00029` in every hold).

## SQL control `exists` — the same-project EXISTS term dropped

- Hold gate: `2026-12-13T10:07:43Z 45f54bae0 02-ctl-exists applied=[00001 … 00028 00029] PASS`
- Applied with psql (`CREATE FUNCTION`): `bulk_import` from the `00029` body with `IF target_id IS NULL OR NOT ( … EXISTS … ) THEN` replaced by `IF target_id IS NULL THEN`.
- pgTAP 80 with 00-helpers: `Failed 3/25 subtests`, exactly the foreign-uuid cells, each `caught: no exception / wanted: P0001`:
  - 14 `SCOPE: a question's constituencies naming another project's constituency by its bare uuid is refused` (service role)
  - 15 `SCOPE: a category's elections naming another project's election by its bare uuid is refused` (service role)
  - 24 `SCOPE: a project admin's reference to another project's election is refused` (`admin_a`)
- Restore in the same hold: `2026-12-13T10:08:03Z 45f54bae0 02-ctl-exists-restore applied=[00001 … 00028 00029] PASS`

## SQL control `ambiguity` — the "given together" check dropped

- Hold gate: `2026-12-13T11:03:19Z 45f54bae0 02-ctl-ambiguity applied=[00001 … 00028 00029] PASS`
- Applied with psql (`CREATE FUNCTION`): `bulk_import` from the `00029` body with the `IF item ? scope_column THEN RAISE … are given together … END IF;` block removed.
- pgTAP 80 with 00-helpers: `Failed 2/25 subtests`, exactly the two ambiguity cells, each `caught: no exception / wanted: P0001`:
  - 16 `SCOPE: an item giving elections together with election_ids is refused`
  - 17 `SCOPE: an item giving constituencies together with constituency_ids is refused`
- Restore in the same hold: `2026-12-13T11:03:38Z 45f54bae0 02-ctl-ambiguity-restore applied=[00001 … 00028 00029] PASS`

## Schema-equivalence control

- `schema/501-bulk-operations.sql` copied to the scratchpad; inside the hold one character of `bulk_import`'s body changed (`'Unknown collection: %'` → `'Unknown collection; %'`).
- Hold gate: `2026-12-13T10:01:24Z 45f54bae0 02-eq-mutated applied=[00001 … 00028 00029] PASS`
- `eq-mutated exit=1` — `DIFFERENT … The objects that differ: Name: bulk_import(jsonb); Type: FUNCTION; Schema: public`
- File restored from the copy inside the same hold: `cmp exit=0`
- Hold gate: `2026-12-13T10:08:21Z 45f54bae0 02-eq-clean applied=[00001 … 00028 00029] PASS`
- `eq-clean exit=0` — `EQUAL -- the database built from the schema files … is the database built from the migrations`

## Parity control — `'constituencies'` removed from `BULK_IMPORT_LINK_KEYS.questions`

- `npx vitest run tests/template/permittedKeys.test.ts` in `packages/dev-seed`: `Tests 3 failed | 34 passed (37)`:
  - `BULK_IMPORT_LINK_KEYS equals the join CASE and the scope arrays of bulk_import in BOTH directions` — `questions: expected [ 'elections' ] to deeply equal [ 'elections', 'constituencies' ]`
  - `admits elections and constituencies on the two question collections` — `questions: expected false to be true`
  - `the guard passes a question row carrying the scope keys` — `expected 'assertKnownRowProps: unknown property…' to be ''`
- Restored from the copy (`cmp` equal); the same file then passes 37/37.
