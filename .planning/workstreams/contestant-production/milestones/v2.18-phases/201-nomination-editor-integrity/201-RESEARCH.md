# Phase 201: Nomination Editor Integrity - Research

**Researched:** 2026-11-30, on `feat/v2.18-contestant-production` at `94df882d2`
**Domain:** Supabase plpgsql write path (`set_entity_nominations`), the Contestant App nomination editor (SvelteKit, Svelte 5), the task-state module, Playwright perm-chain specs, axe scans
**Confidence:** HIGH for what exists (read from the tree); MEDIUM for the in-call window and the transient-state reaches (designed here, to be proven red-first by the executor)
**Mode:** non-interactive (operator precedent of wave A: no CONTEXT.md, no UI-SPEC). Every discretionary choice is recorded in § Open Questions (RESOLVED) and repeated in the plan that applies it.

## Summary

The four requirements discharge five pending todos filed by Phase 177 (October 2026) and one of 2026-11-28. **Much of what the October todos describe has been built since they were filed**; the plans must start from the tree, not from the todos' text:

- **NOM-09.** The todo says "nothing is read again before the write". That is no longer true. `public.set_entity_nominations` takes a fourth argument, `p_expected_versions` (id → `updated_at` of every writable nomination the client read), and refuses with SQLSTATE `OV003` when the stored writable set differs (`503-entity-rpcs.sql` l.952, l.1076-1123). The client sends it (`supabaseDataWriter.ts` l.782, `readFrom` = the nominations the cards were built on), maps `OV003` to `refused: changed`, and the details page rebuilds its cards and says `changed` (`details/+page.svelte` l.564-584). pgTAP file `50-nomination-write-guards.test.sql` holds the STALE block (sequential "changed since read"). What remains:
  1. **The in-call window.** The comparison reads the writable rows with no lock; the `UPDATE` statements that follow are `WHERE id = v_row_id` with no condition on what was read. An administrator's write committed between that read and an `UPDATE` is overwritten. The `DELETE` uses ids from the read (`v_delete_ids`), so a row *added* during the window is never deleted, but a row *changed* during the window and omitted from the set is deleted. The header says so itself: "a write committed by another transaction between that read and this call's own statements is not seen by the comparison" (l.952).
  2. **No E2E test makes the concurrent add or change.** Only the "removed elsewhere" row of the todo's table is provoked in a browser (`save-and-leave.spec.ts` `refused: nominations removed elsewhere …`). Success criterion 1 asks for "an E2E test that makes the concurrent change".
  3. **A rebuilt draft can still drop an administrator's nomination.** After `changed`, `buildCardsAnew()` builds cards from `chosenPairsOf(...)`: the address's contests plus the kept elections. `buildCards` gives every stored nomination a card, but `removed` "when its election is not among the chosen ones" (`nominationDraft.ts` l.160). A nomination the administrator added in an election the candidate did not choose therefore comes back as a **removed** card, and the next press of the main button (now reading "Save and Continue") deletes it. The candidate never chose that. This is the one client defect left under NOM-09.
- **NOM-10.** Item 1 of its todo (the `p_nominations` bound, 1000) was done by Phase 177.1 (`private.nomination_list_checked`, asserted in file 46 LIST). Item 2 (`p_contests` of `get_nomination_parent_options`) is also bounded now (l.531, `> 1000` → NULL; file 50 BOUND). A parent entity of another project, or an id that names no entity, is refused with 22023 (file 46 XPROJ). Election and constituency tenancy is held by the `validate_nomination` trigger for every writer (`011-validation-functions.sql` l.326-336, raising `P0001` with no SQLSTATE of its own) and the constituency rule by the same trigger (`23514`). What remains:
  1. **`p_expected_versions` has no bound.** `jsonb_each(p_expected_versions)` runs over the whole object before anything is checked against it; a caller can send millions of keys.
  2. **An election of another project passes the function's own validation.** The check is "names an election_id that is no election the caller can read" (l.1172); a signed-in candidate can read the published elections of every project that is open for voters (file 23 READ: "a reader holding a grant in ONE project sees another project PUBLIC nomination"). Such an object passes validation, the call deletes and updates, and only the trigger refuses the insert, with `P0001`. The whole call is rolled back, so no corrupt row is stored, but the refusal is not the function's own, has no 22023 code and comes after writes, contradicting the header's "The whole argument is validated before anything is written".
  3. **A constituency outside its election, or outside the project, is likewise refused late**, by the trigger at insert (`23514` or `P0001`), not in the validation loop.
  4. **A parent of another project is refused late too**: `private.parent_nomination_resolved` raises 22023 when the parent is resolved, in step 3, after the deletes and updates (the header says "so nothing the call wrote before it is stored"). Moving the project check into the validation loop makes the header's sentence true.
  5. **Item 3 of the todo (a parent not held to the listed options, i.e. an unconfirmed organization of the project) is still an open operator ruling**, and the editor itself sends `entity` with the stored, possibly unlisted, parent on every moved card (`nominationDraft.ts` l.491, l.537). Refusing unlisted parents would break the move of a card whose party was un-confirmed after it was linked. Not in this phase (see Q3).
- **NOM-11.** The two todos list 28 + 13 items. Grouped by what a browser can reach:
  - Component-only states a browser can reach with a network stub or a state step: `failed` (route-abort the write), `tooManyPending` (ten unconfirmed parent nominations `created_by` the editor's user, then name a party with no nomination at the contest), the options error (route-fail `get_nomination_parent_options`), the constituency step's kept section (a second nomination in a several-constituency election by `addNomination`), the two removal lines, start-from-constituency for an entity with nominations, and the refused save whose re-read forwards to another editor step.
  - Unscanned states: the election step with an election checked; the constituency step with several pickers, with the kept section, as one picker over a group, with the "no election here" sentence; the details step with a moved card, a card whose parent is no longer listed, a group that lists no entity, Other with its name filled, a required group in error; the main button reading Return measured at phone width; the saving state (holdable by delaying the write's route) and the loading state (holdable by delaying the options read).
  - The "reads a person must make": rows 1-3 (320 px in da, et, fi, fr, lb, sv) are assertable by a page-width and clipping check per locale; rows 5-7 are partly assertable (accessible name of the group with its legend and Required; `aria-describedby` of Keep; the message region's live role); rows 4, 6-10 (what a screen reader says, VoiceOver/WebKit, the Button-as-link question) and 8 (one ruling for `role="status"` on both hints) cannot be automated and go to Phase 206's walk; row 11 (voter election page with a long name) is reachable with a renaming state step; rows 12 and 13 are already Phase 206's.
  - Not reachable: the view's seventh state (no facts in page data: the layout above shows an error view in its place) and the transient rebuild frame after `changed`; both are stated limits.
- **NOM-12.** The todo's field name is stale: the field is now **`nominationEntryOffered`** (`taskState.ts` l.73, optional, "A caller that leaves it out is answered as for an editor that would turn the entity away"). Three production callers: `contestantContext.svelte.ts` l.227 (passes it), the profile page l.202 and the question page l.124 (both omit it; they always pass `hasNomination` true-ish from the saved entity, so the field is not read there, but omission compiles). Test fixtures typed `TaskStateInput`: `taskState.test.ts` `input()`, `ContestantNav.svelte.test.ts` `COMPLETE_FACTS`, nominations `page.svelte.test.ts` `ALL_COMPLETE`, entity home `page.svelte.test.ts` `NOMINATED_FACTS`.

**Primary recommendation:** seven plans. 01 the database (statement-level compare-and-set for NOM-09, the four early refusals and the version-map bound for NOM-10, migration 00008); 02 NOM-12; 03 the client half of NOM-09 and its concurrency E2E tests; 04, 05, 06 the three slices of NOM-11 (reach the component-only states; scan and measure the unscanned states; turn the person-reads into assertions and carry the rest to 206); 07 the phase close.

## Standard Stack

Nothing new is installed. Everything used is in the tree:

| Tool | Where | Used for |
|------|-------|----------|
| pgTAP via `supabase test db` (`yarn workspace @openvaa/supabase test:db`) | `apps/supabase/supabase/tests/database/` | NOM-09 window and NOM-10 refusals, red-first |
| Vitest (jsdom) | `apps/frontend` | the rebuild rule (NOM-09 client), task-state types (NOM-12), component cases kept |
| `svelte-check` (`yarn workspace @openvaa/frontend typecheck`) | `apps/frontend` | NOM-12's type error at every caller, with a `@ts-expect-error` guard |
| Playwright + the wrapper `tests/scripts/e2e-run.sh` | `tests/` | NOM-09 concurrency tests, NOM-11 reaches |
| `declareScans` of `tests/tests/utils/contestantAxeScan.ts` | `tests/tests/utils/` | every new scan (the one shared gate; `yarn assert:a11y-scan-wiring` checks the wiring) |
| `page.route` (Playwright) | specs | holding or failing `rpc/set_entity_nominations` and `rpc/get_nomination_parent_options`: both are called from the browser through the client adapter (`contestantCtx.setEntityNominations`, `getNominationParentOptions`) |

## Architecture Patterns

### Pattern 1: compare-and-set on every statement (NOM-09, database)

Keep the up-front comparison (it gives the clean `OV003` for the common, sequential case) and make each write conditional on what the comparison read:

- `DELETE FROM public.nominations n WHERE n.id = ANY (v_delete_ids) AND n.updated_at = <the read updated_at of that id>` — express it as a join on `jsonb_each(v_writable)` or a second array of timestamps aligned with `v_delete_ids`.
- Each of the seven `UPDATE` forms gets `AND updated_at = (v_stored ->> 'updated_at')::timestamptz`.
- On a shortfall (`ROW_COUNT` below the expected count, or `NOT FOUND` after an UPDATE) the function asks, as the caller, whether the row is still visible with a different `updated_at` (or gone): if it is still writable-visible with another `updated_at`, or has vanished while the comparison saw it, raise `OV003` with the existing message; otherwise keep the existing `42501` (`c_unwritten`, the RLS-hidden lock case). The comparison's read sees the row, so "vanished" between read and statement is a concurrent delete, i.e. a change.
- New rows the administrator inserted during the window are already safe (deletes are by the read's ids). The header paragraph at l.952 is rewritten to state the code as it now is.

`updated_at` is set by `public.update_updated_at()` to `now()` (`010-utility-functions.sql` l.9-13), the **transaction** start time. Two different transactions get different values, so the guard holds between a candidate's call and an administrator's transaction. Inside one pgTAP file everything is one transaction: see Pitfall 1.

### Pattern 2: a planted interleaving for the pgTAP proof of the window

pgTAP cannot run two sessions (Phase 177.1 recorded the same for item 4). The window can still be entered deterministically inside one transaction: the statements run in a fixed order (1. DELETE, 2. kept UPDATEs, 3. INSERTs, l.1188-1340). A test creates, as `postgres` inside the rolled-back test transaction, an `AFTER DELETE` trigger on `public.nominations` (a `SECURITY DEFINER` test function in `pg_temp` or `public`, dropped by the rollback) that, when a marker row is deleted, updates **another** writable nomination of the same entity (its symbol, and its `updated_at` to an explicit later timestamp). The candidate's call then deletes the marker row (step 1), the planted trigger changes the kept row (the "administrator's commit"), and step 2's UPDATE of the kept row must not write over it:

- On today's function: the UPDATE succeeds and the administrator's symbol is overwritten by the candidate's → the call answers counts and the row holds the candidate's value (red).
- After Pattern 1: the UPDATE matches zero rows, the shortfall is classified, and the call raises `OV003` (green). The refusal rolls back the call's subtransaction, the planted change included, so the cell asserts the raised code and that the candidate's value was not stored, not that the planted value survives. The same rollback is why "nothing was written before a refusal" (NOM-10) is observed with a planted trigger that raises its own SQLSTATE on the first write, never with a log table.

A second UPDATE-side cell uses an `AFTER UPDATE` planted trigger: the set changes two kept rows, A then B (step 2 runs kept rows in set order, `ORDER BY new, index`, so the order is fixed), and the trigger fired by A's update changes B. B's own UPDATE must then be refused `OV003`.

The DELETE path has no deterministic interleaving: the DELETE is the call's first write, and nothing that fires a trigger runs between the comparison and it (the validation loop only reads). One `DELETE … WHERE id = ANY(...)` also visits rows in an unspecified order (Pitfall 3). Its `updated_at` condition is therefore proven by reading the code plus one sequential cell: a row whose `updated_at` in `p_expected_versions` is right but whose stored `updated_at` is changed **after** the comparison cannot be produced, so the cell instead asserts the classification helper directly (a shortfall on a visible row with another `updated_at` answers `OV003`, on a hidden row `42501`) if the executor extracts the classification into a private helper; otherwise the evidence states the DELETE condition as code-read only. The requirement is at least the two deterministic red-first UPDATE cells.

### Pattern 3: early refusals in the validation loop (NOM-10)

Inside the existing `FOR v_item … LOOP` (l.1125-1186), after each object's shape check:

- Election: replace `SELECT e.current_round … WHERE e.id = v_election_id; IF NOT FOUND` with a read that also requires `e.project_id = v_project_id`, refusing with 22023 and a message naming `p_nominations[%]` ("names an election that is no election of the entity's project"). Whether to keep the "caller can read" wording for a same-project election the caller cannot read is the executor's call; both are 22023.
- Constituency: refuse with 22023 a new or moved object whose constituency is not a constituency of a constituency group the election is linked to (the same predicate as `validate_nomination` l.369-374, through `election_constituency_groups` and `constituency_group_constituencies`) or is not of the project. A kept object (same constituency as stored) is not judged, as the trigger does not judge it (an unlinked stored constituency stays editable: trigger comment l.359).
- Parent: for `entity`, ask `private.entity_project_id(v_parent_type, v_parent_entity_id) IS DISTINCT FROM v_project_id` in the loop and raise the same 22023 message `parent_nomination_resolved` raises, so the refusal precedes every write. `parent_nomination_resolved` keeps its own check (it serves `create_invitations` too).
- `p_expected_versions`: refuse with 22023 an object of more than 1000 keys, **before** the per-key `jsonb_each` validation. State the bound once: either call a sibling helper beside `private.nomination_list_checked` or reuse the same constant by extending that helper's doc; the plan picks a new private helper `private.nomination_versions_checked (p_versions jsonb, p_prefix text, p_label text)` so the bound and the shape check of the version map live in one place, with the same revoke/grant form.

Each new refusal gets a pgTAP cell that was seen failing first (today: the wrong code, `P0001` / `23514`, or no refusal for 1001 keys) and passes after.

### Pattern 4: keep a nomination that appeared since the draft (NOM-09, client)

> **Correction (plan check, 2026-11-30):** adding the appeared elections to the chosen pairs is not enough. For a candidate `buildCards` reads only the first pair of an election, so a nomination added in a chosen election at another constituency becomes a moved card and the next save deletes it. Plan 201-03 (D-201-08) protects appeared nominations by id instead (`appearedIdsOf`, `buildCards`' `appeared` input). Also: the tenancy trigger raises `check_violation` (23514), not P0001 (`011-validation-functions.sql` l.330, l.336).

In the details page's `changed` branch (`notStoredOutcome`, l.576-582), the cards are rebuilt by `buildCardsAnew()` from `chosenPairsOf(nominations)`. Add the elections of every managed nomination that is in the new read and not in `startedFrom` (by id) to the chosen pairs for that rebuild, each with the constituency of its first nomination, exactly as `chosenPairsOf` adds the kept elections. Put the rule in `nominationDraft.ts` as a pure exported function (for example `appearedContestsOf(startedFrom, stored): Array<NominationContest>`), unit-tested there; the page passes its result into the rebuild. Result: an administrator's added nomination comes back `kept`, the main button reads as it would for an untouched draft, and a press cannot delete it. A nomination that **changed** (same id, new `updated_at`) is rebuilt from what is stored, which shows the administrator's value; what the candidate typed is dropped and the `changed` message says so (existing behaviour, l.30 of the page's docblock).

Svelte rules: the page reads `contestantCtx.nominations` directly in its functions (never a destructured or `$derived` alias of `dataRoot`); keep `untrack(buildCardsAnew)` as is.

### Pattern 5: required input with a compile-time guard (NOM-12)

- `taskState.ts`: `nominationEntryOffered: boolean` (drop `?`), and rewrite its doc to drop "A caller that leaves it out is answered as…".
- Context: expose the value the context already computes as a reactive accessor `nominationEntryOffered` on `ContestantContext` (type in `contestantContext.type.ts` with the "A reactive accessor: read `ctx.nominationEntryOffered`, never destructure" sentence the neighbours carry; a `#nominationEntryOffered = $derived.by(...)` field read by `#taskState`; a getter). The profile and question pages pass `nominationEntryOffered: contestantCtx.nominationEntryOffered`. Add it to the accessor list in `.claude/skills/components/context-reactivity.md`.
- Guard: one `// @ts-expect-error` cell in `taskState.test.ts` that builds a `TaskStateInput` without the field. If the field ever becomes optional again, `svelte-check` reports the directive as unused: the negative control is that run, recorded red by temporarily restoring the `?`.
- Every test fixture typed `TaskStateInput` states the field. Mock contexts that a page under test reads (`contestantContext.testUtils.svelte.ts`, the page tests' inline mocks with `get taskState()`) get a `nominationEntryOffered` getter where the page now reads it.

### Anti-patterns to avoid

- A `SELECT … FOR UPDATE` of the writable rows instead of Pattern 1: under the nominations lock the update policy hides rows from a locking read (header l.986), which would turn a lock into a false `OV003`. Pattern 1 needs no row lock.
- Raising `OV003` for every shortfall: an RLS-hidden row (lock) must stay `42501`, which the client maps to `failed` and the lock re-read turns into `stale`/`closing`.
- Building the NOM-09 E2E tests on a sleep: the concurrent change is made by a state step between two page steps (the page is open; the administrator's write is a service-role write), exactly as the existing `refused:` and `stale:` tests do.
- Adding scans outside `declareScans` (the wiring assert fails), or a scan whose reach does not end on the steps that assert the state.

## Don't Hand-Roll

| Problem | Don't build | Use instead |
|---------|-------------|-------------|
| Writing a nomination as an administrator in a test | ad-hoc REST calls | `addNomination` / `setNominations` / `nominationsOf` of `tests/tests/fixtures/contestant/perm-contestant-nominations.ts`; for a changed symbol add one state step `changeNomination(entity, externalId, { electionSymbol })` beside them, over `SupabaseAdminClient.update` |
| Unconfirmed parent rows `created_by` the editor | a new seed template | a state step that inserts them with the service role and the editor's user id (`SupabaseAdminClient` already resolves user ids: `candidateIdsForUser`, `authUserIdForIdentity`), removed in `finally` and by `clearWrittenNominations` |
| Axe scans | a local `AxeBuilder` call | `declareScans` entries in `scans.spec.ts` |
| Phone-width checks | new geometry code | the `pageGeometry` fixture the phone spec already uses |
| A bound on the version map | a second literal `1000` in the function body | one helper with the constant, as `nomination_list_checked` does |

## Common Pitfalls

1. **`now()` is the transaction time in pgTAP.** Every row a test file writes has the same `updated_at`, and a planted update in the same transaction leaves `updated_at` unchanged. The planted trigger must set `updated_at` explicitly to a different value (for example `now() + interval '1 second'`); `update_updated_at` is a `BEFORE UPDATE` trigger that overwrites `NEW.updated_at = now()`, so either disable that trigger for the planted statement (`ALTER TABLE … DISABLE TRIGGER set_updated_at` inside the rolled-back transaction, as `postgres`) or seed the rows with an older explicit `updated_at` (an INSERT is not touched by the BEFORE UPDATE trigger) so that the planted update's `now()` differs from it. The second is simpler: seed the writable rows with `updated_at = now() - interval '1 hour'` and pass those values in `p_expected_versions`.
2. **The planted trigger runs as the caller** (`authenticated`, impersonated). Make its function `SECURITY DEFINER` owned by `postgres` so it can write any row, and fully qualify names.
3. **`DELETE` order within one statement is unspecified**: do not design a cell that depends on which of two rows one `DELETE` visits first (Pattern 2).
4. **Existing pgTAP cells whose expected SQLSTATE changes**: any cell in files 23, 43, 46, 50 or 54 that asserts `P0001`/`23514` for a set naming a foreign election or a constituency outside its election through `set_entity_nominations` will now see 22023 at validation. Grep them before the change (`grep -n "23514\|does not belong\|no constituency of its election" tests/database/{23,43,46,50,54}-*.sql`) and update each to the new code and message; cells that go through direct INSERTs or `create_invitations` keep the trigger's codes. Record every changed cell.
5. **The moved card sends `entity` with its stored parent.** Not affected by this phase's refusals (the stored parent is an entity of the project), but it is why Q3 keeps the listed-options rule out.
6. **The field rename.** Searching for `nominationsEditable` finds only `nominationsEditableOf` (a different function). The field is `nominationEntryOffered`.
7. **Migration lesson (STATE, Phase 198):** a phase that adds a migration must reset the database (or check `supabase_migrations.schema_migrations`) before its targeted and closing runs; a green run against a database without 00008 proves nothing about it.
8. **Locale prefixes and Phase 202.** Phase 202 changes which locale is unprefixed on a Finnish-default instance; the E2E instance keeps `en` as its default (202's criterion 2), so `/fi/…` stays a valid prefix. The per-locale width test must build its URLs with the suite's existing locale helper or the route builder, never a hand-written prefix, so a merge with 202 changes nothing here.
9. **`page.route` patterns.** The browser calls PostgREST at `PUBLIC_SUPABASE_URL` (`http://127.0.0.1:54321/rest/v1/rpc/<name>`); match on `**/rest/v1/rpc/set_entity_nominations` and unroute in `finally`. A server-side load that calls the same RPC is not intercepted: `get_nomination_parent_options` must be confirmed client-side by reading `details/+page.svelte` l.243 (`contestantCtx.getNominationParentOptions`) — it is.
10. **The cap counts `created_by = auth.uid()` and `NOT confirmed`** among organization and alliance rows (`301-auth-functions.sql` l.809-816, cap 10 in `011-validation-functions.sql` l.563-575). The state step must write `created_by`; the import path may not, so use `SupabaseAdminClient.update` after the import or a direct service-role insert.

## Code Examples

Current comparison and write statements (to change): `apps/supabase/supabase/schema/503-entity-rpcs.sql` l.1099-1123 (read + compare), l.1188-1204 (DELETE), l.1295-1331 (the seven UPDATE forms).
Current client mapping: `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts` l.771-804.
Current rebuild: `details/+page.svelte` l.193-210 (`buildCardsAnew`), l.215-221 (`chosenPairsOf`), l.569-584 (`notStoredOutcome`).
Existing concurrency E2E analog: `tests/tests/specs/perm/perm-contestant-nominations/save-and-leave.spec.ts` l.119-150.
Existing scan entries: `scans.spec.ts` l.110-520 (fifteen entries).

## Shared Files with Sibling Phases (wave B)

| File / area | 201 | Sibling | Handling |
|---|---|---|---|
| `apps/supabase/supabase/migrations/00008_*.sql`, `migrations.manifest.json` | adds 00008 | 202 → 00009, 203 → 00010 | Reserved numbers; the manifest is append-only, so the merge conflict is a two-line ordering conflict resolved in wave order (201, 202, 203), and a number is renumbered (file renamed, manifest sha recomputed) if merge order differs |
| `packages/supabase-types/` (generated) | regenerated by `yarn db:types` (no public signature changes are planned, so an empty diff is expected) | 202, 203 | After merge, regenerate once on the merged tree; never hand-merge the generated file |
| `.claude/skills/database/SKILL.md`, `schema-reference.md` (counts) | pgTAP file and assertion counts | 202, 203 | Re-measure counts with the skill's own command after the merge |
| `apps/supabase/supabase/tests/database/61-*.test.sql` | new file 61 | 202/203 may also take 61 | pgTAP files are independent; on a name clash at merge the later phase renames to the next free number |
| `apps/frontend/src/lib/contexts/contestant/contestantContext.svelte.ts`, `.type.ts` | NOM-12 adds the `nominationEntryOffered` accessor | 203 (preferred locale) or 205 may touch the context | Additive members; textual conflict at most; `svelte-check` after merge |
| `(nominated)/profile/+page.svelte`, `(nominated)/questions/[questionId]/+page.svelte` | NOM-12: one added line in each `taskStateOf({...})` call | 205 (UX-01 grouping, UX-02 autosave, UX-03 one-view) | The line travels with the call. A new 205 view that calls `taskStateOf` must pass the field: that is NOM-12's point, and `svelte-check` on the merged tree enforces it |
| `apps/frontend/src/lib/contestant/tasks/taskState.ts` | NOM-12 | 205 may read it | Type change only |
| translations (`apps/frontend/src/lib/i18n/translations/*/` or Paraglide messages) | none planned; if a plan must add a string it ships all seven locales | 202, 203, 205 | Additive keys merge cleanly |
| the nomination editor (`nominations/**`, `lib/contestant/nominations/**`) | 03, 04, 05, 06 | none (205 works on profile/questions; 209 later) | — |
| `tests/tests/specs/perm/perm-contestant-nominations/**`, its fixture | 03-06 | none | serial inside the phase |
| E2E stack | db reset for 00008 | every sibling's runs | every reset and run under `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c '...'` |

## Validation Architecture

| Requirement | Proof | Command | Red first |
|---|---|---|---|
| NOM-09 (database window) | pgTAP planted-interleaving cell: overwritten UPDATE refused `OV003`, administrator's value stored | `yarn workspace @openvaa/supabase test:db` | yes, on today's function |
| NOM-09 (client) | Vitest cases of the appeared-contests rule; E2E `concurrent:` tests (added in a chosen election, added in an unchosen election, changed symbol) | `yarn workspace @openvaa/frontend vitest run src/lib/contestant/nominations`, wrapper `--project perm-contestant-nominations` | yes: the unchosen-election test is red on today's page (card `removed`); the other two by a planted defeat of the guard in the adapter |
| NOM-10 | pgTAP cells: 1001-key version map; foreign election; constituency outside its election; constituency of another project; foreign parent before any write | `test:db` | yes (today: no refusal, `P0001`, `23514`, refusal after writes) |
| NOM-11 | E2E reaches and scans per item; per-locale width test; a11y attribute assertions | wrapper `--project perm-contestant-nominations` (and `contestant-a11y-scan` if a scan lands there) | each new test seen red (a planted break of the state it names) |
| NOM-12 | `svelte-check` with a `@ts-expect-error` cell | `yarn workspace @openvaa/frontend typecheck` | yes: restoring `?` turns the directive into an error |

Sampling: per task the quick command; per plan its targeted runs; at phase close one full run with the database reset (migration 00008).

## Open Questions (RESOLVED)

- **Q1. Does NOM-09 need a database change, given `p_expected_versions` exists?** RESOLVED: yes, Pattern 1, because the header itself admits the in-call window and the requirement says "never". The change is small, testable red-first with Pattern 2, and needs no lock.
- **Q2. What does "the candidate is told and shown the current state" require beyond today's `changed` path?** RESOLVED: the message (exists), the cards rebuilt from the database (exists), and the administrator's added nomination shown as kept rather than removed (Pattern 4, new). After a refusal whose re-read forwards to another editor step (todo item 5) the user sees no message: plan 04 reaches that state; if the forward is a client `goto` the plan carries the `changed` outcome into the target step through SvelteKit page state, otherwise it records the state as a limit carried to 206.
- **Q3. Does NOM-10's "holds the parent … to the project's elections" include todo item 3 (refuse a parent not among the listed options)?** RESOLVED: no. Item 3 is an open operator ruling since Phase 177, and the editor's own moved card names a possibly unlisted stored parent. NOM-10 is read as: the parent is an entity of the entity's project and stands at a contest of the project's elections, refused **before any write**. Surfaced to the operator in the phase's report.
- **Q4. A byte bound on the jsonb arguments (unknown keys are ignored by design)?** RESOLVED: not added. PostgREST's request-size limit bounds the body; the arrays and the version map are bounded by count, and each read key is bounded in length. Recorded as a decision.
- **Q5. Where does the NOM-12 value come from on the profile and question pages?** RESOLVED: a new reactive accessor `contestantCtx.nominationEntryOffered` (Pattern 5), not a literal `false`: passing a literal would be the same silent default the todo complains about, written out.
- **Q6. Which NOM-11 items are carried to Phase 206?** RESOLVED: read rows 4, 6 (what a screen reader says), 8 (the operator's ruling on `role="status"` for both hints), 9 (VoiceOver/WebKit), 10 (Button with `href` announced as a button); the view's seventh state and the transient rebuild frame as stated limits; todo item 5 if the forward cannot carry the message. Plan 06 writes them into ROADMAP Phase 206 as "Carried from Phase 201".
- **Q7. Migration number?** 00008 (reserved for 201 by the orchestrator), renumbered at merge if merge order differs.

## Sources

All primary, read on the tree at `94df882d2`: the five todos under `.planning/todos/pending/` named in REQUIREMENTS.md; `apps/supabase/supabase/schema/503-entity-rpcs.sql`, `011-validation-functions.sql`, `010-utility-functions.sql`, `104-nominations.sql`, `301-auth-functions.sql`; pgTAP files 46 and 50; `apps/frontend/src/lib/contestant/tasks/taskState.ts`, `lib/contestant/nominations/{nominationDraft,editorFacts}.ts`, `lib/contexts/contestant/contestantContext.svelte.ts`, `lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts`, `details/+page.svelte`, the profile and question pages; `tests/tests/fixtures/contestant/perm-contestant-nominations.ts`, the specs of `perm-contestant-nominations/`; the last full run `tests/e2e-runs/v218-merged-full-2/results.json` (perm-contestant-nominations 106 tests, contestant-a11y-scan 41, perm-unnominated-entities 76, total 773).
