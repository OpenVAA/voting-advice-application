# Phase 244: Question Interchange Format - Pattern Map

**Mapped:** 2026-12-13
**Files analyzed:** 27 (new and modified, tests included)
**Analogs found:** 25 / 27 (the table flatten/unflatten and the zod-issue-to-code mapper have no direct analog)

**Numbering (overrides RESEARCH.md):** migration `00029_bulk_import_question_scope_links.sql`; the new pgTAP file is **`80-bulk-import-question-scope-links.test.sql`**. Phase 243 takes `00028` and `79-question-integrity-guards.test.sql`. RESEARCH.md's `79-…` name is stale.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `packages/app-shared/src/data/interchange/questionInterchange.schema.ts` (new) | model (zod schema) | transform / validation | `packages/app-shared/src/data/schemas/nominationReview.schema.ts` | exact |
| `packages/app-shared/src/data/interchange/questionInterchangeErrors.ts` (new) | utility (code vocabulary + zod issue mapping) | transform | `QUEUE_KINDS` / `NOMINATION_ACTION_OUTCOMES` consts in `nominationReview.schema.ts:10-34` | partial (const pattern only) |
| `packages/app-shared/src/data/interchange/parseQuestionInterchange.ts` (new) | utility (parser) | request-response (pure) | `packages/app-shared/src/data/customDataBounds.ts` + schema `safeParse` usage | role-match |
| `packages/app-shared/src/data/interchange/questionInterchangeTable.ts` (new) | utility (flatten/unflatten) | transform | none | no analog |
| `packages/app-shared/src/data/interchange/toBulkImportItems.ts` (new) | utility (mapper) | transform | `packages/dev-seed/src/template/linkSentinels.ts` `importLinkFor` (refs to `{ external_id }`) | partial |
| `packages/app-shared/src/data/interchange/index.ts` (new, optional) | barrel | — | `packages/app-shared/src/data/schemas/index.ts` | exact |
| `packages/app-shared/src/data/interchange/*.test.ts` (new) | test | — | `packages/app-shared/src/data/schemas/storedSettings.schema.test.ts`, `customDataBounds.test.ts` | exact |
| `packages/app-shared/src/utils/csv.ts` (new, moved) | utility | file-I/O (bytes ↔ rows) | `apps/frontend/scripts/translation-review/csv.ts` | exact (moved code) |
| `packages/app-shared/src/utils/csv.test.ts` (new, moved) | test | — | `apps/frontend/scripts/translation-review/csv.test.ts` | exact |
| `packages/app-shared/src/index.ts` (modified) | barrel | — | itself | exact |
| `apps/frontend/scripts/translation-review/csv.ts` (modified → adapter) | utility (adapter) | file-I/O | itself (keeps `CannotDecideError` + messages) | exact |
| `apps/frontend/scripts/translation-review/csv.test.ts` (modified/trimmed) | test | — | itself | exact |
| `apps/supabase/supabase/schema/501-bulk-operations.sql` (modified) | SQL function (RPC) | batch / CRUD | its own join-link-key block, lines 328-347 | exact |
| `apps/supabase/supabase/migrations/00029_bulk_import_question_scope_links.sql` (new) | migration | batch | `migrations/00025_name_request_clear_short_name.sql` (one function, same signature, re-created) | exact |
| `apps/supabase/supabase/migrations.manifest.json` (modified) | config | — | itself (append entry) | exact |
| `apps/supabase/supabase/tests/database/80-bulk-import-question-scope-links.test.sql` (new) | test (pgTAP) | batch | `tests/database/53-bulk-import-constituency-links.test.sql` | exact |
| `packages/dev-seed/src/template/permittedKeys.ts` (modified: fifth source) | config / guard | transform | `RELATIONSHIP_REFS` (lines 442-464) + `derivePermittedKeys` (599-633) + `RefKeysFor` type (746-751) | exact |
| `packages/dev-seed/tests/template/permittedKeys.test.ts` (modified) | test (SQL-reading parity) | file-I/O | its own `parseRelationshipCase` + parity `it` (lines 41-62, 290-305) and the `skip_columns` regex in `tests/assertKnownRowProps.test.ts:341-358` | exact |
| `packages/dev-seed/src/pipeline.ts` (modified: `attachSentinels`) | service (pipeline step) | transform | itself, lines 200-279 | exact |
| `packages/dev-seed/tests/pipeline.test.ts` (modified) | test | — | its own "per-row declaration overrides full-fanout" tests, lines 112-164 | exact |
| `packages/dev-seed/src/supabaseAdminClient.ts` (likely unchanged; verify) | service | batch | `bulkImport`, lines 385-444 | exact |
| `packages/dev-seed/src/interchange/templateFromQuestionInterchange.ts` (new) | utility (doc → Template) | transform | `packages/dev-seed/src/templates/load.ts` | role-match |
| `packages/dev-seed/src/cli/resolve-template.ts` (modified) | utility (CLI loader) | file-I/O | itself, `loadJsonTemplate` lines 77-89 | exact |
| `packages/dev-seed/src/cli/seed.ts` (modified: pass prefix in) | CLI | request-response | itself, lines 79-98 | exact |
| `packages/dev-seed/tests/cli/resolve-template.test.ts` (modified) | test | file-I/O | itself, lines 1-60 (tmp JSON fixture pattern) | exact |
| `packages/dev-seed/tests/integration/interchange.integration.test.ts` (new) + fixture JSON | test (integration, live DB) | batch | `tests/integration/default-template.integration.test.ts` | exact |
| `apps/docs/src/routes/(content)/developers-guide/backend/data-import-and-deletion/+page.md` (modified) | docs | — | its own "Constituency links" bullet, line 36 | exact |

## Pattern Assignments

### `packages/app-shared/src/data/interchange/questionInterchange.schema.ts` (model, validation)

**Analog:** `packages/app-shared/src/data/schemas/nominationReview.schema.ts`

**Imports + file header** (lines 1-7): one `import { z } from 'zod';`, then a file-level TSDoc stating the shape and strictness rule:
```ts
import { z } from 'zod';

/**
 * The answers an administrator's nomination review reads, ...
 *
 * Every object is strict at its own level, because strictness does not descend: a key the producer adds without this file following is a refused answer rather than a silently dropped field. ...
 */
```

**Exported `as const` vocabulary + derived type** (lines 9-19) — use for `SUPPORTED_QUESTION_INTERCHANGE_VERSIONS`, the entity-type list, and in the errors file for `INTERCHANGE_ERROR_CODES`:
```ts
/** The kinds of pending task, as `admin_pending_tasks` names them. */
export const QUEUE_KINDS = [
  'requested-party',
  ...
] as const;

/** A kind of pending task. */
export type QueueKind = (typeof QUEUE_KINDS)[number];
```

**Private sub-schemas, each with one-line TSDoc** (lines 36-46, 171-172) — localized text, entity type, colour:
```ts
/** The entity types the database names. */
const EntityTypeSchema = z.enum(['candidate', 'organization', 'faction', 'alliance']);

/** Text by locale, as the database stores a localized name. */
const LocalizedTextSchema = z.record(z.string(), z.string());

/** The colour of a created party. */
const ColorSchema = z.strictObject({ normal: z.string(), dark: z.string().optional() });
```
`z.record` takes two arguments in zod 4 (`storedAnswers.schema.ts:74` notes it).

**Shared field spreads + discriminated union of strict objects** (lines 86-142) — the pattern for the per-question-type variants (choice types vs non-choice types), discriminated on `type`:
```ts
/** The keys every queue row has. */
const QueueRowBase = { id: z.string(), sort_at: z.string() };

const QueueRowSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('requested-party'), ...QueueGroupFields }),
  ...
]);
```

**Refinement on an array** (lines 160-166) — pattern for duplicate choice ids; replace `message` with `params: { code }` (no English, per RESEARCH Pattern 2):
```ts
const MembersSchema = z
  .array(VersionedIdSchema)
  .min(1)
  .max(MAX_ACTION_MEMBERS)
  .refine((members) => new Set(members.map(({ id }) => id.toLowerCase())).size === members.length, {
    message: 'Members must be distinct'
  });
```

**JSON-valued column** (line 288): `custom_data: z.json(),` — for `custom_data` / `settings` use `z.record(z.string(), z.json())`.

**Inferred type exports at file end, each with TSDoc** (lines 313-338):
```ts
/** The answer of `admin_pending_tasks`. */
export type PendingTasksPage = z.infer<typeof PendingTasksPageSchema>;
```

**Enum source:** `QUESTION_TYPE` (`packages/data/src/objects/questions/base/questionTypes.ts:61-64`) and `QUESTION_CATEGORY_TYPE` (`packages/data/src/objects/questions/category/questionCategoryTypes.ts`) as `z.enum(Object.values(QUESTION_TYPE))`. Caveat: every existing app-shared import of `@openvaa/data` is `import type` (`extendedData.type.ts:5`, `customData.type.ts:2`, `dynamicSettings.type.ts:2`); a value import is the first runtime use of `@openvaa/data` from app-shared. It is a declared dependency, so it is allowed, but measure it with the voter-bundle check (RESEARCH Pitfall 8).

**Locale source (if needed for default locale ordering):** `import { staticSettings } from '../../settings/staticSettings';` as in `storedAnswers.schema.ts:2`.

---

### `packages/app-shared/src/data/interchange/questionInterchangeErrors.ts` (utility, transform)

**Analog for the vocabulary:** `NOMINATION_ACTION_OUTCOMES` (`nominationReview.schema.ts:21-34`), quoted above: `export const INTERCHANGE_ERROR_CODES = [...] as const; export type InterchangeErrorCode = (typeof INTERCHANGE_ERROR_CODES)[number];`.

**No analog for the zod-issue → code mapping.** Use RESEARCH.md Pattern 2 (exhaustive `switch` over `issue.code` with a `never` default; custom issues read `issue.params.code`). The `InterchangeIssue` type in RESEARCH.md Pattern 2 is the contract.

---

### `packages/app-shared/src/data/interchange/parseQuestionInterchange.ts` (utility, pure parse)

**Analog for an exported pure function with full TSDoc:** `packages/app-shared/src/data/customDataBounds.ts` lines 1-21:
```ts
import { isPlainObject } from './utils/isPlainObject';

/**
 * Read a pair of numeric bounds out of a question's `custom_data`. ...
 * @param customData - The question's `custom_data`, of any shape.
 * @param keys - ... @defaultValue `{ min: 'min', max: 'max' }`, ...
 * @returns The bounds that are numbers, as `min` and `max`.
 * @example `getCustomDataBounds({ maxSelections: 3 }, ...)` returns `{ max: 3 }`.
 */
export function getCustomDataBounds(customData: unknown, keys = ...): { min?: number; max?: number } {
  if (!isPlainObject(customData)) return {};
  ...
}
```
Reuse `isPlainObject` from `packages/app-shared/src/data/utils/isPlainObject.ts` for the envelope check (`not_an_object`) and reuse `getCustomDataBounds(customData, { min: 'minSelections', max: 'maxSelections' })` for the per-type selection-bounds preflight instead of re-reading `custom_data`.

**Core flow:** RESEARCH.md § Code Examples "Version-first parse with coded issues" (lines 381-405).

---

### `packages/app-shared/src/data/interchange/questionInterchangeTable.ts` (utility, transform)

**No analog in the codebase.** Use RESEARCH.md Pattern 6 for columns, cell rules and refusal codes. Follow the same TSDoc and no-English rules as the parse module. Locales come from an option or from `staticSettings.supportedLocales`; no hard-coded locale list.

---

### `packages/app-shared/src/data/interchange/toBulkImportItems.ts` (utility, transform)

**Analog for the reference shape:** `packages/dev-seed/src/template/linkSentinels.ts:283-295` `importLinkFor`. It emits references as `{ external_id }` objects inside an array:
```ts
return { key: rule.target.linkKey, refs: hit.ids.map((id) => ({ external_id: id })) };
```
Emit `category: { external_id }` (the `_bulk_upsert_record` relationship form, `501-bulk-operations.sql:125-128`) and `elections` / `constituencies` as `Array<{ external_id }>`. `resolve_external_ref` accepts that form (`501-bulk-operations.sql:38-56`). Add no `project_id`: the caller stamps it.

---

### `packages/app-shared/src/data/interchange/*.test.ts` (tests)

**Analog:** `packages/app-shared/src/data/schemas/storedSettings.schema.test.ts` lines 1-20. It has a file-header TSDoc listing what is covered, imports the module from beside the test, and calls `safeParse` with issue-revealing expectations:
```ts
import { describe, expect, it } from 'vitest';
import { StoredSettingsSchema } from './storedSettings.schema';

describe('StoredSettingsSchema', () => {
  it("accepts the package's own shipped `dynamicSettings` as a representative full payload", () => {
    const result = StoredSettingsSchema.safeParse(dynamicSettings);
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
  });
```
Use the same `result.success === false ? result.issues : …` idiom on `parseQuestionInterchange` results so a failure prints the codes. The round-trip skeleton is in RESEARCH.md (lines 447-460).

---

### `packages/app-shared/src/utils/csv.ts` + `csv.test.ts` (utility, file-I/O; moved)

**Analog (source to move):** `apps/frontend/scripts/translation-review/csv.ts` (109 lines, whole file). Keep these unchanged: `BOM` (line 11), `DELIMITERS` (line 14), `writeCsv` (lines 21-24), `quoteField` (29-31), `detectDelimiter` (55-63) and `parse` (68-109). Change only the two throws:
```ts
// lines 41-47: becomes { success: false, code: 'not_utf8' }
try {
  text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
} catch {
  throw new CannotDecideError('The sheet is not UTF-8 text. ...');
}
// line 103: becomes { success: false, code: 'unclosed_quote' }
if (quoted) throw new CannotDecideError('The sheet ends inside a quoted field: a closing quote is missing.');
```
`parse` must return a result or a sentinel instead of throwing so `readCsv` can answer `CsvReadResult` (RESEARCH Pattern 7). Also return the detected delimiter.

**Test to move:** `apps/frontend/scripts/translation-review/csv.test.ts` lines 9-58. Keep the `ROWS` fixture and the BOM/CRLF/semicolon/no-final-newline cases. Change the last two cases (lines 51-58) to assert `{ success: false, code: 'not_utf8' }` and `{ success: false, code: 'unclosed_quote' }`. Drop `// @vitest-environment node` (line 1) only if app-shared's vitest config already runs in node. Drop the `.ts` import extension (`from './csv'`), following the canonical package paradigm.

### `apps/frontend/scripts/translation-review/csv.ts` (adapter)

Keep `CannotDecideError` (lines 5-8) and the two English messages (lines 44-46, 103) here, and map the codes to them. Callers that must keep working: `applyReviewSheets.ts:17,90`, `exportReviewSheets.ts:15`, `applyReviewSheets.test.ts:11,146,323` (asserts `CannotDecideError`; line ~333 asserts `/CSV UTF-8/`), and `exportReviewSheets.test.ts:11,235`. The adapter's `readCsv` keeps the throwing signature `Array<Array<string>>`. Today no file under `apps/frontend/scripts` imports `@openvaa/app-shared`. The frontend package does depend on it (`apps/frontend/package.json:58`), but the scripts need a built `packages/app-shared/dist`.

### `packages/app-shared/src/index.ts` (barrel)

One `export * from './…'` line per leaf, in alphabetical order (current file lines 1-20), e.g.:
```ts
export * from './data/interchange/parseQuestionInterchange';
...
export * from './utils/csv';
export * from './utils/mergeSettings';
```
Alternative: give `data/interchange/` its own `index.ts`, as `data/schemas/index.ts` does (7 `export *` lines), and add one `export * from './data/interchange';` line.

---

### `apps/supabase/supabase/schema/501-bulk-operations.sql` (SQL RPC, batch)

**Analog:** the join-link-key block of `bulk_import` itself.

**DECLARE additions** go beside the existing link variables (lines 241-249):
```sql
  -- The link keys taken off the items, written after the constituencies collection
  link_key text;
  link_refs jsonb;
  ...
  link_ref jsonb;
  target_id uuid;
```
Add `scope_link_keys text[] := ARRAY['elections', 'constituencies'];` and `scope_link_collections text[] := ARRAY['question_categories', 'questions'];`, plus `scope_key text; scope_column text; scope_ids jsonb;`. Use the `skip_columns text[] := ARRAY[…]` literal form (lines 105-107) so the dev-seed test can regex it.

**Insertion point:** in the item loop after `item_project_id := …` (line 326) and before `was_inserted := public._bulk_upsert_record(…)` (line 350). The existing array check and refusal wording to mirror (lines 333-338):
```sql
IF link_key IS NOT NULL AND item ? link_key THEN
  link_refs := item -> link_key;
  IF jsonb_typeof(link_refs) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Collection "%" item %: % must be a JSON array of references',
      col_name, item ->> 'external_id', link_key;
  END IF;
  item := item - link_key;
```
**Same-project check and wording to mirror** (lines 294-300):
```sql
target_id := public.resolve_external_ref(link_ref, 'constituencies', link_project_id);
IF target_id IS NULL OR NOT EXISTS (
  SELECT 1 FROM public.constituencies c WHERE c.id = target_id AND c.project_id = link_project_id
) THEN
  RAISE EXCEPTION 'Collection "%" item %: % names a row that is not a constituencies row of the item''s project',
    link ->> 'collection', link ->> 'external_id', link ->> 'key';
END IF;
```
A full sketch is in RESEARCH.md lines 416-444. ⚠ Unlike the join keys, the scope keys are resolved **inline before the upsert** and written back as `election_ids` / `constituency_ids` (jsonb array of `id::text`), not deferred to `pending_links`.

**Header comment:** extend the "Two keys are links rather than columns" paragraph (lines 221-224) with the two scope keys. The comments must follow comment hygiene: no phase references.

**Collision warning:** `constituencies` is already a join link key on `constituency_groups` items (lines 329-332). The new block must be gated by `col_name = ANY (scope_link_collections)` so the two meanings never overlap.

---

### `apps/supabase/supabase/migrations/00029_bulk_import_question_scope_links.sql` (migration)

**Analog:** `migrations/00025_name_request_clear_short_name.sql`. It re-creates one function with the same signature, uses the WHAT IT ADDS / CHANGES / LEAVES header, and repeats the function's own doc block (lines 1-30):
```sql
--------------------------------------------------------------------------------
-- An organization's name request can ask for its short name to be cleared
--
-- WHAT IT ADDS. Nothing.
--
-- WHAT IT CHANGES. public.request_entity_name_change(...) accepts ... The function keeps its signature, security, search_path and grants.
--
-- WHAT IT LEAVES. Every table, policy, trigger and other function.
--------------------------------------------------------------------------------

--------------------------------------------------------------------------------
-- request_entity_name_change: ...
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.request_entity_name_change (
```
For 00029, CHANGES is `public.bulk_import(jsonb)`: copy the full function body from the edited `501-bulk-operations.sql` (lines 207-366 after the edit) so `yarn check:schema-equivalence` holds. Re-grant only if the body re-states grants; `CREATE OR REPLACE` keeps the existing grants (`501` lines 489-490). 00025 re-states REVOKE/GRANT at its end. Either is acceptable, but state which one in the header.

### `apps/supabase/supabase/migrations.manifest.json` (config)

Append after the `00027_question_drafts.sql` entry (and after 243's `00028`):
```json
    {
      "file": "00029_bulk_import_question_scope_links.sql",
      "sha256": "<sha256 of the file>"
    }
```

---

### `apps/supabase/supabase/tests/database/80-bulk-import-question-scope-links.test.sql` (pgTAP)

**Analog:** `tests/database/53-bulk-import-constituency-links.test.sql` (429 lines). Copy its whole skeleton.

- **Header** (lines 1-13): purpose paragraph, roles asserted, `Depends on:` list.
- **Preamble** (lines 14-27):
```sql
BEGIN;
SET search_path = public, extensions;
DROP TABLE IF EXISTS __tcache__;
SELECT plan (N);
SELECT create_test_data ();
```
- **Payload builder function** with a prefix argument and a `CASE WHEN p_with_links` merge (lines 29-81). Model a `bqs_payload(p_prefix, p_project_id, …)` that builds elections + constituencies + question_categories + questions with `elections`/`constituencies` link keys.
- **Import wrapper that turns a raise into a value** (lines 83-90):
```sql
CREATE FUNCTION bil_import (p_data jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
  RETURN public.bulk_import(p_data);
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('raised', SQLSTATE, 'message', SQLERRM);
END;
$$;
```
- **Grants to both roles** (lines 130-136) and **service role switch** (lines 138-143).
- **Count assertions with `is(… , '{…}'::jsonb, …)`** (lines 148-161). The scope keys must not change the created/updated counts.
- **"Link keys reach no extra column" comparison** via `to_jsonb(row) - 'id' - …` (lines 263-282). Use it to show an item imported with `elections: [ref]` equals one imported with the resolved `election_ids`.
- **Refusals with `throws_ok(format($$…$$, test_id(…)), 'P0001', '<exact message>', …)`** (lines 287-351). Include a cross-project uuid using `test_id('election_b')` / `test_id('constituency_b')` (fixtures at `00-helpers.test.sql:93,106`). Include the rollback check (lines 300-312).
- **Project admin section** (lines 356-416):
```sql
SELECT set_test_user ('authenticated', test_user_id ('admin_a'), test_user_grants ('admin_a'));
... SELECT reset_role ();
```
- **Footer** (lines 418-429): `reset_role(); SELECT * FROM finish (); ROLLBACK;`
- Use a distinct helper prefix (e.g. `bqs_`) so the file's own functions do not collide with `bil_*`.

Cases to pin (RESEARCH Pattern 3, rules 1-6): resolves into `election_ids`/`constituency_ids` on both collections; non-array (including JSON `null`) refused; unknown external id raises `External reference not found: …`; foreign-project uuid refused; both `elections` and `election_ids` together refused; `[]` writes `[]`; an absent key leaves the column unchanged on update; reference order is kept; service role and `admin_a` both work.

---

### `packages/dev-seed/src/template/permittedKeys.ts` (fifth permitted-key source)

**Analog:** `RELATIONSHIP_REFS` declaration (lines 442-464). It has a TSDoc that says "⚠ Not derived. Held to the SQL by the two-directional parity test", is declared `as const satisfies Partial<Record<CollectionKey, …>>`, and is exported for the test:
```ts
export const RELATIONSHIP_REFS = {
  factions: { organization: { fk: 'organization_id', table: 'organizations' } },
  ...
  questions: { category: { fk: 'category_id', table: 'question_categories' } },
  constituencies: { parent: { fk: 'parent_id', table: 'constituencies' } }
} as const satisfies Partial<Record<CollectionKey, Record<string, { fk: string; table: string }>>>;
```
New `IMPORT_LINK_KEYS = { elections: ['constituency_groups'], constituency_groups: ['constituencies'], question_categories: ['elections', 'constituencies'], questions: ['elections', 'constituencies'] } as const satisfies Partial<Record<CollectionKey, ReadonlyArray<string>>>`.

**Runtime admission** goes in `derivePermittedKeys` (lines 599-633). Add a `// (5)` block modelled on the `(4)` block (lines 622-630):
```ts
  const adjacent: ReadonlyArray<string> | undefined = (
    RPC_ADJACENT_REFS as Partial<Record<string, ReadonlyArray<string>>>
  )[collection];
  for (const key of adjacent ?? []) keys.add(key);
```
**Type admission** goes beside `RefKeysFor` (lines 746-751) and `FixedRow` (lines 776-780). Without it, `QuestionsFixedRow` rejects `elections` at compile time. Value type: `Array<ExternalRef>` or `Array<{ external_id: string }>`.

**Header update:** the file header (lines 11-17) enumerates four sources. Make it five and update `permittedKeys` TSDoc (line 645: "the union of the four sources").

**Naming collision:** `linkSentinels.ts:64` already exports `type ImportLinkKey = 'constituency_groups' | 'constituencies'`. Either derive `ImportLinkKey` from the new const or name the const so the two are not confused.

**Refusing `_elections` + `elections` on one row:** Pass 0 lives in `src/assertKnownRowProps.ts`. Add the check there or in `templateFromQuestionInterchange`. Prefer the guard, so hand-written templates are covered too.

### `packages/dev-seed/tests/template/permittedKeys.test.ts` (parity test)

**Analog:** its own SQL-reading helpers and parity test. Constants and readers (lines 32-62):
```ts
const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '../../../..');
const SCHEMA_SQL = resolve(REPO_ROOT, 'apps/supabase/supabase/schema/501-bulk-operations.sql');
```
Two-directional assertion (lines 290-305):
```ts
it('RELATIONSHIP_REFS equals the 501-bulk-operations.sql CASE block in BOTH directions', () => {
  const fromSql = parseRelationshipCase(readFileSync(SCHEMA_SQL, 'utf8'));
  const fromTs = JSON.parse(JSON.stringify(RELATIONSHIP_REFS)) as typeof fromSql;
  expect(Object.keys(fromSql).sort()).toEqual(Object.keys(fromTs).sort());
  ...
  expect(fromTs).toEqual(fromSql);
```
Array-literal regex to reuse for `scope_link_keys` / `scope_link_collections` (`tests/assertKnownRowProps.test.ts:343-346`):
```ts
const match = sql.match(/skip_columns\s+text\[\]\s*:=\s*ARRAY\[([\s\S]*?)\]/);
expect(match).not.toBeNull();
const fromSql = [...(match as RegExpMatchArray)[1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
```
The join keys come from the `link_key := CASE col_name WHEN 'elections' THEN 'constituency_groups' WHEN 'constituency_groups' THEN 'constituencies' END;` block (`501` lines 329-332). A `/WHEN\s+'([a-z_]+)'\s+THEN\s+'([a-z_]+)'/g` over that slice gives the join half. Do not assert a total count that grows with the code (checklist line 20). The existing line 304 `toBe(10)` is legacy. Also update the file header (lines 1-11), which names four sources.

---

### `packages/dev-seed/src/pipeline.ts` (`attachSentinels` suppression)

**Analog:** itself, lines 200-279. The derived key lists (lines 236-240):
```ts
const fanoutKeys = {
  elections: sentinelKeysFor('elections', '_constituencyGroups'),
  constituency_groups: sentinelKeysFor('constituency_groups', '_constituencies'),
  question_categories: sentinelKeysFor('question_categories', '_elections')
};
...
for (const qc of output.question_categories ?? []) {
  if (hasDeclaredScope(qc, fanoutKeys.question_categories)) continue;
  qc._elections = { externalId: allElectionExtIds };
}
```
Change `question_categories` to `[...sentinelKeysFor(...), ...IMPORT_LINK_KEYS.question_categories.filter(k => k === 'elections')]` or an equivalent derivation. Rewrite the comment at lines 228-234 that calls bare `elections` "the bare-`elections` phantom": it becomes untrue, and comment hygiene forbids historical narrative.

**Gotcha in `hasDeclaredScope`** (lines 266-279): an **empty array is "not declared"** (`if (Array.isArray(v)) return v.length > 0;`). A file category with `elections: []` ("all") therefore still gets the fan-out `_elections`, and `linkQuestionScopes` then overwrites `[]` with the explicit full list after `bulk_import`. Decide whether presence of the bare link key (even `[]`) suppresses. Recommended: presence suppresses, because the file's `[]` means "all, including future elections".

### `packages/dev-seed/tests/pipeline.test.ts`

**Analog:** lines 112-141 ("per-row constituency_groups declaration on a fixed[] election overrides full-fanout"):
```ts
const out = runPipeline({
  externalIdPrefix: '',
  elections: { count: 0, fixed: [ { external_id: 'el_a', constituency_groups: [{ external_id: 'cg_a' }] }, { external_id: 'el_b' } ] },
  constituency_groups: { count: 0, fixed: [{ external_id: 'cg_a' }, { external_id: 'cg_b' }] }
});
...
expect(elA._constituencyGroups).toBeUndefined();
expect(elA.constituency_groups).toEqual([{ external_id: 'cg_a' }]);
```
Write the same test for a `question_categories` fixed row carrying `elections: [{ external_id: 'el_a' }]` beside one without it.

---

### `packages/dev-seed/src/supabaseAdminClient.ts` (verify only)

`bulkImport` (lines 385-444) forwards any key that does not start with `_` and is not stripped. The strip set is `COLLECTION_NON_COLUMN_LIST` (`permittedKeys.ts:388-392`), which strips bare `constituencies` **only on `constituency_groups`**. Arrays pass through unchanged (lines 419-429 convert only top-level `{externalId}` objects). So `questions.elections: [{ external_id }]` reaches the RPC with no change. The planner must confirm that `FIELD_MAP` (`permittedKeys.ts:84`) has no `elections`/`constituencies` entry, because `resolveFieldName` would rename it.

---

### `packages/dev-seed/src/interchange/templateFromQuestionInterchange.ts` (doc → Template)

**Analog:** `packages/dev-seed/src/templates/load.ts`. It is a template with fixed question rows, zero synthetic counts and hand-prefixed category refs (lines 22-44, 69-109):
```ts
import type { QuestionsFixedRow } from '../template/permittedKeys';
import type { Template } from '../template/types';

const PREFIX = 'load_';
...
  category: { external_id: `${PREFIX}${OPINION_CATEGORY_ID}` },   // reference: prefixed by hand
...
export const loadTemplate: Template = {
  seed: 5000,
  externalIdPrefix: PREFIX,
  generateTranslationsForAllLocales: false,
  portraits: false,
  ...
  question_categories: { count: 0, fixed: [ { external_id: INFO_CATEGORY_ID, ... } ] },  // row id: unprefixed
  questions: { count: 0, fixed: [...infoQuestions, ...opinionQuestions] },
  app_settings: { count: 0 }
};
```
Row ids are unprefixed because the generator prefixes them (`QuestionsGenerator.ts:74-79`: `external_id: \`${externalIdPrefix}${fx.external_id}\``). Category references are prefixed by the converter. Election and constituency refs are never prefixed. Set `count: 0` on `elections`, `constituency_groups`, `constituencies`, `organizations`, `candidates`, `question_categories` and `questions`.

---

### `packages/dev-seed/src/cli/resolve-template.ts` (loader)

**Analog:** `loadJsonTemplate` (lines 77-89):
```ts
function loadJsonTemplate(absPath: string): Template {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(absPath, 'utf8'));
  } catch (err) {
    throw new Error(`Failed to parse JSON template at ${absPath}: ${(err as Error).message}`, { cause: err });
  }
  return validateTemplate(raw);
}
```
Branch after the parse: if `raw` carries the interchange `format` marker, call `parseQuestionInterchange`, turn the issues into one English `Error` (dev tool), and `return validateTemplate(templateFromQuestionInterchange(doc, { externalIdPrefix }))`. The signature `resolveTemplate(arg, builtIns)` (line 40) gains an options argument carrying the prefix. Update the module header (lines 1-24). Optional `.csv`: extend `isPath` (lines 66-75) and the `.json` dispatch (lines 43-46).

### `packages/dev-seed/src/cli/seed.ts`

**Analog:** itself, lines 79-98. Move or duplicate the `values['external-id-prefix']` read before line 82 and pass it into `resolveTemplate`. Keep the override at lines 95-98 idempotent (same value).

### `packages/dev-seed/tests/cli/resolve-template.test.ts`

**Analog:** its own tmp-file fixture pattern (lines 24-43):
```ts
const TMP_JSON = join(tmpdir(), 'resolve-template-test.json');
beforeAll(() => { writeFileSync(TMP_JSON, JSON.stringify({ seed: 99, externalIdPrefix: 'x_' })); });
afterAll(() => { try { unlinkSync(TMP_JSON); } catch { /* ignore */ } });
```
Add an interchange fixture file. Assert zero synthetic counts, unprefixed row ids, prefixed in-document category references and unprefixed scope references, and that a malformed interchange file rejects with a message listing the codes.

### `packages/dev-seed/tests/integration/interchange.integration.test.ts` (new)

**Analog:** `tests/integration/default-template.integration.test.ts`. Copy the gating and the guard-of-the-guard verbatim in shape (lines 39-63):
```ts
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ... runPipeline, SupabaseAdminClient, TEST_PROJECT_ID, Writer } from '../../src';

const hasSupabase = Boolean(process.env.SUPABASE_URL);
if (process.env.DEV_SEED_INTEGRATION_REQUIRED === '1' && !hasSupabase) {
  throw new Error('DEV_SEED_INTEGRATION_REQUIRED=1 but SUPABASE_URL is unset. ...');
}
```
Use `describe.skipIf(!hasSupabase)`, a read-only ad-hoc `createClient` for read-back, `bulkDelete`/teardown by prefix, and a hang-guard timeout. Do not add or alter the default template's operation budget (`ops.linkQuestionScopes` etc.). The fixture JSON (all 10 question types, 3 category types) can live in `tests/fixtures/`.

---

### Docs: `apps/docs/src/routes/(content)/developers-guide/backend/data-import-and-deletion/+page.md`

**Analog:** its "Constituency links" bullet (line 36). Add a sibling bullet "Question scope links" in the same voice. It should say: `elections` / `constituencies` on `question_categories` and `questions` records are arrays of references to records of the record's own project, resolved before the record is written into its election and constituency scope. `[]` means all, an absent key leaves the scope unchanged, and giving a key together with its id column fails the call.

## Shared Patterns

### Coded, English-free results from shared code
**Source:** RESEARCH.md Pattern 2. There is no in-repo analog: existing app-shared schemas use zod's English `message` (`nominationReview.schema.ts:164-166`).
**Apply to:** every app-shared interchange module and `csv.ts`. Only dev-seed's CLI and the frontend translation-review adapter turn codes into English.

### Strict zod objects at every level
**Source:** `nominationReview.schema.ts` header (lines 5-7) and `z.strictObject` throughout.
**Apply to:** every object in the interchange schema (document, category, question, choice, colour).

### TSDoc on every exported symbol, header doc on every file
**Source:** `nominationReview.schema.ts`, `customDataBounds.ts`, `csv.ts` (lines 1-3).
**Apply to:** all new TS files. Comment hygiene: no phase or plan references, no "previously…".

### SQL transcription held by a two-directional parity test
**Source:** `permittedKeys.ts` `RELATIONSHIP_REFS` TSDoc (lines 442-450) + `permittedKeys.test.ts:290-305` + the SQL comment that names the TS const (`501-bulk-operations.sql:112, 144`).
**Apply to:** the new SQL arrays and `IMPORT_LINK_KEYS`. Add a matching SQL comment in `bulk_import` naming `IMPORT_LINK_KEYS` in `packages/dev-seed/src/template/permittedKeys.ts` and its parity test, worded as lines 112 and 144 are. Change the SQL, the TS const and the test in the same commit.

### pgTAP refusal assertion
**Source:** `53-bulk-import-constituency-links.test.sql:287-298`:
```sql
SELECT throws_ok (format($$SELECT public.bulk_import(...)$$, test_id ('project_a')), 'P0001', '<exact message>', '<description>');
```
**Apply to:** every new `bulk_import` refusal.

### Schema change bookkeeping
**Source:** standing rule (RESEARCH § Standing rules). Edit `schema/501-bulk-operations.sql`, add migration `00029`, append to `migrations.manifest.json`, then run `yarn db:types` (expect no diff), `yarn db:lint:sql`, `yarn check:schema-equivalence` and a full `supabase test db`. Tag the commit `[db]`.

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `packages/app-shared/src/data/interchange/questionInterchangeTable.ts` | utility | transform | No tabular flatten/unflatten of domain objects exists. Use RESEARCH.md Pattern 6 |
| zod-issue → interchange-code mapper (in `questionInterchangeErrors.ts`) | utility | transform | No code maps zod issues to codes; every schema consumer reads `error.issues` raw. Use RESEARCH.md Pattern 2 |

## Metadata

**Analog search scope:** `packages/app-shared/src/**`, `packages/data/src/objects/questions/**`, `packages/dev-seed/src/**` and `tests/**`, `apps/supabase/supabase/{schema,migrations,tests/database}`, `apps/frontend/scripts/translation-review/`, `apps/docs/.../data-import-and-deletion/`
**Files scanned:** ~30 read or grepped
**Pattern extraction date:** 2026-12-13 (tree at `e5a7119ae`)
