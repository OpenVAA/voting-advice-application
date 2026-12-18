# Phase 246: Question Editor - Pattern Map

**Mapped:** 2026-12-14 (tree at `ffb13348d`)
**Files analyzed:** 46 new or modified
**Analogs found:** 43 / 46

All frontend paths are relative to `apps/frontend/src/`. `R/` = `routes/admin/(protected)/`. Line numbers are as read on this tree.

## File Classification

### Ordering directive (D-01 … D-13): the early plan

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `packages/app-shared/src/utils/orderKeys.ts` (new) | utility (pure) | transform | `packages/app-shared/src/utils/bySortOrderThenId.ts` | role-match |
| `packages/app-shared/src/utils/orderKeys.test.ts` (new) | test | transform | `packages/app-shared/src/utils/bySortOrderThenId.test.ts` | exact |
| `packages/app-shared/src/index.ts` (mod: barrel line) | config | — | line 24 `export * from './utils/bySortOrderThenId';` | exact |
| `apps/supabase/supabase/migrations/00037_question_order_keys.sql` (new) | migration | CRUD (batch write) | `migrations/00036_admin_reorder_questions.sql` | exact |
| `apps/supabase/supabase/migrations.manifest.json` (mod) | config | — | entry for 00036 (l.148-151) | exact |
| `apps/supabase/supabase/schema/103-questions.sql` (mod: `sort_order` l.19, l.136) | schema | — | itself | exact |
| `apps/supabase/supabase/schema/505-question-rpcs.sql` (mod: `get_questions` l.57, RPC l.132-269) | schema / RPC | CRUD | 00036 body (same text) | exact |
| `apps/supabase/supabase/tests/database/83-admin-reorder-questions.test.sql` (rewrite) | test (pgTAP) | CRUD | itself (854 lines, `plan (25)`) | exact |
| `lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts` (mod: `reorderQuestions` l.1226, `createQuestionCategory` l.1138) | service (adapter) | request-response | same file `reorderQuestions` / `createQuestionCategory` | exact |
| `lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts` (mod) | test | request-response | `describe('reorderQuestions')` l.1320-1357, `describe('createQuestionCategory')` l.1522 | exact |
| `packages/app-shared/src/data/schemas/questionAdmin.schema.ts` (mod l.47) + `.test.ts` (l.68 asserts 1.5 refused: invert) | model (zod) | validation | itself | exact |
| `packages/app-shared/src/data/interchange/questionInterchange.schema.ts` (mod l.107/129/149) + `.test.ts` (l.269-273 invert) | model (zod) | validation | itself | exact |
| `packages/app-shared/src/data/interchange/questionInterchangeTable.ts` (mod l.66, 82, 117, 190-200) + `.test.ts` (l.147-151, 231-232) | utility (codec) | transform | `integer` codec in the same file | exact |
| `packages/data/src/root/dataRoot.ts` (mod `get questions` l.210) + `dataRoot.test.ts` | model | transform | `apps/frontend/src/lib/utils/sorting.ts` `sortQuestions` l.29-35 | exact (comparator) |
| `packages/supabase-types/src/database.ts` (generated) | generated | — | `yarn db:types` | n/a |

### Editor (EDIT-01 … EDIT-06)

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `lib/admin/questions/questionForm.ts` (new) | utility (form parse / change set) | transform + validation | `lib/admin/questions/categoryForm.ts` | exact |
| `lib/admin/questions/questionForm.test.ts` (new) | test | transform | `lib/admin/questions/categoryForm.test.ts` | exact |
| `lib/admin/questions/semanticDiff.ts` (+ `.test.ts`) (new) | utility (pure diff) | transform | `categoryForm.ts` `changedCategoryFields` l.155-171 + `sameIdList` l.225-229 | role-match |
| `lib/admin/questions/choiceId.ts` (+ `.test.ts`) (new) | utility | transform | `lib/admin/questions/externalId.ts` (+ `externalId.test.ts`) | exact |
| `lib/admin/questions/externalId.ts` (mod: `generateQuestionExternalId`, `QUESTION_EXTERNAL_ID_PATTERN`) (+ test) | utility | transform | same file l.5-21 | exact |
| `lib/admin/questions/questionRefusals.ts` (+ `.test.ts`) (new) | utility (code → key map) | transform | `lib/api/adapters/supabase/utils/refusalCodes.ts` + `CategoryForm.svelte` `messageOf` l.160-175 | role-match |
| `lib/api/adapters/supabase/utils/refusalCodes.ts` (mod: add `answersInvalidated: 'OV012'`) | config | — | itself l.1-33 | exact |
| `lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts` (mod: `getQuestionForEditor`, `createQuestion`, `saveQuestion`, outcome types, `QUESTION_FIELD_KEYS`, `pickQuestionFields`) | service (adapter) | CRUD (version-guarded) | `getQuestion` l.1049, `createQuestionCategory` l.1138, `updateQuestionCategory` l.1175, `versionedWriteOutcome` l.1366, `pickCategoryFields` l.1389 | exact |
| `lib/api/adminWriter.ts` (mod: re-export new types) | config (barrel) | — | itself l.5-22 | exact |
| `packages/app-shared/src/data/schemas/questionAdmin.schema.ts` (mod: wide editor row schema + `custom_data`, `allow_open`, `required`) | model (zod) | validation | `AdminQuestionRowSchema` l.66-80 | exact |
| `lib/admin/questions/components/QuestionForm.svelte` (+ `.type.ts`, `.svelte.test.ts`) (new) | component | request-response (form) | `lib/admin/questions/components/CategoryForm.svelte` (+ `.type.ts`, `.svelte.test.ts`) | exact |
| `lib/admin/questions/components/ChoiceEditor.svelte` (+ `.type.ts`, `.svelte.test.ts`) (new) | component | event-driven (local state) | `CategoryForm.svelte` (field structure) + `ReorderControls.svelte` / list page `createLiveAnnouncer` l.468 | role-match |
| `lib/admin/questions/components/TypeSettings.svelte` (+ `.type.ts`, `.svelte.test.ts`) (new) | component | form fields | `CategoryForm.svelte` l.325-390 (section of `FormField`/`CheckboxGroup`) | role-match |
| `lib/admin/questions/components/SemanticChanges.svelte` (+ `.type.ts`, `.svelte.test.ts`) (new) | component (presentational) | — | `DeleteQuestionBody.svelte` (dialog body) | role-match |
| `lib/admin/questions/components/index.ts` (mod) | barrel | — | itself l.1-11 | exact |
| `lib/admin/questions/components/QuestionCategorySection.svelte` (+ `.type.ts`, test) (mod: `emptyAction` snippet) | component | — | `nameCell`/`headerActions` snippet props, `.type.ts` l.77-85; `EmptyState` l.273 | exact |
| `R/questions/new/+page.server.ts` (+ `page.server.test.ts`) (new) | route (load + action) | request-response | `R/questions/categories/new/+page.server.ts` | exact |
| `R/questions/new/+page.svelte` (+ `page.svelte.test.ts`) (new) | route page | — | `R/questions/categories/new/+page.svelte` | exact |
| `R/questions/[questionId=uuid]/+page.server.ts` (+ `page.server.test.ts`) (new) | route (load + action) | request-response (version-guarded) | `R/questions/categories/[categoryId=uuid]/+page.server.ts` | exact |
| `R/questions/[questionId=uuid]/+page.svelte` (+ `page.svelte.test.ts`) (new) | route page | — | `R/questions/categories/[categoryId=uuid]/+page.svelte` | exact |
| `R/questions/+page.svelte` (mod: `nameCell`, Add question in `headerActions`, `emptyAction`) | route page | — | its own `headerActions` snippet l.723-750 | exact |
| `lib/routes/route.ts` (mod: `AdminAppQuestionNew`, `AdminAppQuestion`) | config | — | l.192-197 | exact |
| `apps/frontend/messages/<7 locales>/adminApp.questions.json` (mod: `editor.*`) + `lib/types/generated/translationKey.ts` | config (i18n) | — | `category.*` subtree | exact |
| `tests/tests/fixtures/admin/adminQuestions.fixture.ts` (mod: editor page object, owned questions per type, `bumpQuestionVersion`, job-key write) | test fixture | CRUD (service role) | `createAdminQuestionCategoryPage` l.957, `bumpCategoryVersion` l.543, `baseAnsweredQuestion` l.474 | exact |
| `tests/tests/utils/adminQuestionsData.ts` (mod: `EDITOR_TEST_IDS`) | test data | — | `CATEGORY_PAGE_TEST_IDS` l.80-93 | exact |
| `tests/tests/specs/admin/admin-questions.spec.ts` (mod) | test (E2E) | — | `category:` tests l.692-933 | exact |
| `tests/tests/specs/admin/admin-a11y-scan.spec.ts` (mod: +1 entry, +2 tests; header says "Sixteen tests" l.23) | test (E2E) | — | `admin-questions-list` entry l.146-155 | exact |
| `scripts/assert-a11y-scan-wiring.mjs` (mod only if it pins 16; comment l.14) | gate | — | itself | exact |

## Pattern Assignments

### `packages/app-shared/src/utils/orderKeys.ts` (utility, pure transform)

**Analog:** `packages/app-shared/src/utils/bySortOrderThenId.ts` (whole file, 19 lines)

**Shape and doc style** (l.1-19): one import from `@openvaa/core`, a TSDoc block with `@param`/`@returns` per export, no `.js` extension, a row type `{ id: string; sort_order: number | null }`:
```typescript
import { compareIds } from '@openvaa/core';

/**
 * Order rows the way the database orders its lists, by `sort_order` with nulls last and then by id. Can be passed to `Array.prototype.sort()`.
 * @param a - The first row.
 * @param b - The second row.
 * @returns A negative number when `a` comes first, a positive one when `b` does, and 0 only for equal `sort_order` and id.
 */
export function bySortOrderThenId(
  a: { id: string; sort_order: number | null },
  b: { id: string; sort_order: number | null }
): number {
```
- Reuse that exact row shape for `KeyedRow`, so `orderKeys.test.ts` can sort its outputs with `bySortOrderThenId` (the D-06 success test). `bySortOrderThenId`'s types need no change: `number` already admits doubles.
- Signatures: RESEARCH Pattern 6 (`keyBetween`, `evenKeys`, `diffToMoves`). No Supabase, adapter or frontend import (D-06).

**Barrel** (`packages/app-shared/src/index.ts` l.24-27): add `export * from './utils/orderKeys';` in alphabetical position among the `./utils/*` lines.

### `packages/app-shared/src/utils/orderKeys.test.ts` (test)

**Analog:** `bySortOrderThenId.test.ts` (l.1-55). Copy: `import { describe, expect, it } from 'vitest'; import { ... } from './orderKeys';`, a local `type Row`, an `ids()` helper (l.6-8), one `it` per rule, and the non-mutation test (l.48-54):
```typescript
  it('does not mutate its inputs', () => {
    const a: Row = { id: 'b', sort_order: null };
    const b: Row = { id: 'a', sort_order: 2 };
    bySortOrderThenId(a, b);
    expect(a).toEqual({ id: 'b', sort_order: null });
```
Cases required by D-06: midpoint and edges (`first − 1`, `last + 1`, `0`), one-row move → one move, reversal, exhaustion → re-key, `[...applied].sort(bySortOrderThenId)` equals desired, ties and nulls, inputs unchanged.

---

### `apps/supabase/supabase/migrations/00037_question_order_keys.sql` (migration)

**Analog:** `migrations/00036_admin_reorder_questions.sql` (148 lines, read in full)

**Header pattern** (l.1-7): a `WHAT IT ADDS.` / `WHAT IT LEAVES.` block in one dashed box, then a per-function comment box (l.9-26) listing the payload shape, every refusal with its SQLSTATE, locking, and the invoker-rights rationale. Rewrite the "Positions" paragraph (l.14): the project-wide question invariant is dropped (D-11).

**Function skeleton to keep** (l.27-60): `LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = ''`, then the guards in this order:
```sql
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_questions'), false) THEN
    RAISE EXCEPTION 'admin_reorder_questions: not allowed' USING ERRCODE = '42501';
  END IF;

  IF p_order IS NULL OR jsonb_typeof(p_order) <> 'array' THEN
    RAISE EXCEPTION 'admin_reorder_questions: the order must be a JSON array' USING ERRCODE = '22023';
  END IF;
```
**uuid cast guard** (l.62-75): `BEGIN … EXCEPTION WHEN invalid_text_representation THEN RAISE … '22023'; END;` — reuse the same block for `p_keys` ids, and add `numeric_value_out_of_range` (22003) → 22023 for the double cast (RESEARCH Pattern 5).

**Locks** (l.77-78), unchanged:
```sql
  PERFORM 1 FROM public.question_categories WHERE project_id = p_project_id ORDER BY id FOR UPDATE;
  PERFORM 1 FROM public.questions WHERE project_id = p_project_id ORDER BY id FOR UPDATE;
```
**OV013 set check** (l.80-103): keep verbatim; add the resulting-order check after it (RESEARCH Pattern 5 SQL sketch, `row_number() OVER (… ORDER BY k NULLS LAST, id)`, `PARTITION BY category_id` for questions).

**Write + shortfall check** (l.105-120), replace the position expression with the key from `p_keys`:
```sql
  SELECT count(*) INTO v_expected
  FROM public.question_categories qc
  JOIN unnest(v_category_ids) WITH ORDINALITY AS n(id, position) ON n.id = qc.id
  WHERE qc.project_id = p_project_id
    AND qc.sort_order IS DISTINCT FROM (n.position - 1)::integer;

  UPDATE public.question_categories qc
  SET sort_order = (n.position - 1)::integer
  ...
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> v_expected THEN
    RAISE EXCEPTION 'admin_reorder_questions: not allowed' USING ERRCODE = '42501';
  END IF;
```
**Grants** (l.141-147) — repeat with the new signature, after `DROP FUNCTION public.admin_reorder_questions (uuid, jsonb);` (Pitfall 10):
```sql
REVOKE ALL ON FUNCTION public.admin_reorder_questions (uuid, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_reorder_questions (uuid, jsonb) TO authenticated;
```
**Also in this migration:** `ALTER TABLE public.question_categories ALTER COLUMN sort_order TYPE double precision;` and the same on `public.questions`; `CREATE OR REPLACE FUNCTION public.get_questions` with the category-first ORDER BY (below).

**Manifest** (`migrations.manifest.json` l.148-151): append `{ "file": "00037_….sql", "sha256": "…" }` after the 00036 object.

### `apps/supabase/supabase/schema/103-questions.sql` and `505-question-rpcs.sql` (schema)

- `103-questions.sql` l.18-19 and l.135-136: keep the `-- Ascending display order, nulls last.` comment and change `sort_order integer,` to `sort_order double precision,` in both tables. For questions, change the comment to say "within its category".
- `505-question-rpcs.sql` l.6 (index line), l.132-147 (comment box) and l.149-269 (body): replace them with the migration's function text, byte-identical, because `check:schema-equivalence` compares the built databases. The schema copy creates only the new signature.
- `get_questions` l.57 today:
```sql
        SELECT jsonb_agg(to_jsonb(q) ORDER BY q.sort_order NULLS LAST, q.id)
        FROM public.questions q
```
Change it to a join, or a correlated subselect, on `question_categories` that orders by `qc.sort_order NULLS LAST, q.category_id, q.sort_order NULLS LAST, q.id`. Copy the categories branch's ordering (l.34): `ORDER BY qc.sort_order NULLS LAST, qc.id`.

### `apps/supabase/supabase/tests/database/83-admin-reorder-questions.test.sql` (pgTAP, rewrite)

**Keep:** the header style (l.1-13: behaviour paragraph, `Depends on:` list), `plan (N)` (l.22-23, recount), the `pg_temp.n` fixture-name function (l.37-58), the fixtures (l.60-80+), `pg_temp.reorder_as`, `pg_temp.payload`, `pg_temp.voter_order`, `pg_temp.backdate_project_a` and `pg_temp.written_a`, plus the `REORDER: ` description prefix.
**Rewrite:** l.649-673 `'REORDER: question sort_order runs 0-based across the project in the new category order'`, now deprecated (RESEARCH State of the Art), and l.624-647 (category keys are no longer 0..n). Assert relative order instead.
**Extend:** Section 5 "only moved rows are written" (l.682-699, `backdate_project_a` + `written_a`). Add "moving one question writes one row" and "moving one category writes one row" (CONTEXT Specifics), 22023 cases for `p_keys` (shape, non-uuid, duplicate, id not in `p_order`, out-of-range number), and OV013 on a resulting-order mismatch. `pg_temp.payload` must also emit `p_keys`.

---

### `supabaseAdminWriter.ts` — `reorderQuestions` and `createQuestionCategory` (re-plumbed, D-08/D-13)

**Analog:** the same methods.

`reorderQuestions` today (l.1226-1243). Keep the try/catch-around-rpc and the outcome mapping, and add before the call a read of `{ id, category_id, sort_order }` (copy `readQuestionManagement`'s `fetchAllRows` + `scopedFrom` + `.order('sort_order', { nullsFirst: false }).order('id')` pattern, l.993-1012). Then run `diffToMoves` per sibling list and send `p_keys`. Retry once on `stale`:
```typescript
  async reorderQuestions(order: QuestionReorderPayload): Promise<AdminReorderOutcome> {
    let error: { code?: string } | null;
    try {
      ({ error } = await this.supabase.rpc('admin_reorder_questions', {
        p_project_id: this.projectId,
        p_order: order
      }));
    } catch {
      reportRpcFailure('admin_reorder_questions', 'threw');
      return { type: 'failure' };
    }
    if (!error) return { type: 'saved' };
    if (isRefusal(error, 'questionSetChanged')) return { type: 'stale' };
    if (isRefusal(error, 'forbidden')) return { type: 'forbidden' };
    if (isRefusal(error, 'invalid')) return { type: 'invalid' };
    reportRpcFailure('admin_reorder_questions', error.code);
    return { type: 'failure' };
  }
```
`createQuestionCategory` l.1139-1148: replace `max + 1` with `keyBetween(last[0]?.sort_order ?? undefined, undefined)` from `@openvaa/app-shared` (D-13). Keep the rest (insert loop l.1149-1165).

**Test analog** (`supabaseAdminWriter.test.ts` l.1320-1357). Keep the `it.each([['OV013','stale'],['42501','forbidden'],['22023','invalid']])` table and the `withCapturedLogs` failure test. The existing `"sends the whole order"` test (l.1323-1331) must now set `mockSupabase._mockResponses.questions` / `question_categories` for the key read (pattern l.1231-1232) and assert `p_keys` holds only the moved rows. Add: one-move → one key; `stale` → second call → `stale`.

### `packages/app-shared/src/data/schemas/questionAdmin.schema.ts` (loosen + widen)

- l.47 `sort_order: z.number().int().nullable(),` → `z.number().nullable()` (zod `number` already refuses NaN and ±Infinity). The test at l.68 refuses 1.5 today, so invert it.
- Editor row: add a schema that extends `AdminQuestionRowSchema` (l.66-71) with `custom_data` (JSON object, nullable), `allow_open` and `required` (boolean, nullable as the column allows). Derive the column list the same way as l.80:
```typescript
export const ADMIN_QUESTION_COLUMNS = Object.keys(AdminQuestionRowSchema.shape).join(',');
```
Keep `AdminChoiceSchema` (l.31-35, `looseObject`, `id: string | number`) unchanged. It is what preserves unknown choice keys and numeric ids (Pitfall 3).

### `questionInterchange.schema.ts` / `questionInterchangeTable.ts` (D-03, Pitfall 11)

- `questionInterchange.schema.ts` l.107 `OptionalIntegerSchema = z.number().int().optional()`; it is used for `sort_order` at l.129 and l.149. Add an `OptionalFiniteNumberSchema` and use it only at those two lines (keep the `/* @__PURE__ */` prefix style). Invert test l.269-273.
- `questionInterchangeTable.ts`: `type Codec = 'text' | 'boolean' | 'integer' | 'json'` (l.66) gains `'number'`. `sort_order: { codec: 'integer', kinds: BOTH }` (l.82) becomes `'number'`. `decodeCell` (l.193-208) gains a case modelled on:
```typescript
    case 'integer':
      return INTEGER_PATTERN.test(cell) ? { value: parseInt(cell, 10) } : { code: 'invalid_integer' };
```
Use a decimal/exponent pattern plus `Number.isFinite`. `encodeCell` (l.183-187) already does `String(value)`, which round-trips doubles. The issue code (reuse `invalid_integer` or add `invalid_number`) needs coordination with 247. Tests: l.147-151 (`'007'` → 7 must still pass) and l.231-232.

### `packages/data/src/root/dataRoot.ts` `get questions` (D-11)

**Today** (l.210-212 → `getCollectionAsArray` l.223-228, flat `order`):
```typescript
  get questions(): Collection<AnyQuestionVariant> {
    return this.getCollectionAsArray('questions');
  }
```
**Comparator to copy** (`apps/frontend/src/lib/utils/sorting.ts` l.29-35):
```typescript
export function sortQuestions(questions: Array<AnyQuestionVariant>): Array<AnyQuestionVariant> {
  return questions.toSorted((a, b) => {
    const categoryOrder = order(a.category, b.category);
    if (categoryOrder !== 0) return categoryOrder;
    return order(a, b);
  });
}
```
`order` is `packages/data/src/utils/order.ts` (`(a.order ?? Infinity) - (b.order ?? Infinity) || compareIds(a.id, b.id)`). Extend `dataRoot.test.ts`.

---

### `lib/admin/questions/questionForm.ts` (pure form parse, change set, `custom_data` patch)

**Analog:** `lib/admin/questions/categoryForm.ts` (229 lines, read in full)

**Imports** (l.1-5):
```typescript
import { INTERCHANGE_CATEGORY_TYPES } from '@openvaa/app-shared';
import { mergeLocalizedField } from '#lib/admin/contestants/localizedField.ts';
import { sameLocalizedName } from '#lib/utils/localizedText.ts';
import type { AdminQuestionCategoryRow, LocalizedString } from '@openvaa/app-shared';
import type { QuestionCategoryFields } from '#lib/api/adminWriter.ts';
```
**Module doc + error codes, not text** (l.7-11, 31-38): `type …FormField`, `type …FormCode`, `type …FormError = { field; code }`, and a `…FormValues` echo type for refill after 422. Codes map to `editor.errors.*` in the component.

**Result union** (l.63-66):
```typescript
export type CategoryFormResult =
  | { type: 'ok'; fields: QuestionCategoryFields }
  | { type: 'invalid'; errors: Array<CategoryFormError>; values: CategoryFormValues };
```
**Parser** (l.76-123): build `values` from `FormData` with the private helpers `localizedInputs` (l.174-182, `<field>.<locale>` names, trimmed), `listInputs` (l.185-187), `textOf` (l.190-192) and `idsWithin` (l.205-212, `null` for nothing checked and `undefined` for an unknown id). Push one error per field, then return `invalid` or `ok`.

**Change set over the stored row** (l.155-171). This is the `changedQuestionFields` template; only differing columns are named:
```typescript
  for (const field of Object.keys(LOCALIZED_FIELDS) as Array<LocalizedFieldKey>) {
    const merged = mergeLocalizedField(stored[field], parsed[field] ?? {}, locales);
    if (!sameLocalizedName(merged, stored[field])) changes[field] = merged;
  }
  ...
  if (!sameIdList(parsed.election_ids, stored.election_ids)) changes.election_ids = parsed.election_ids;
  const entityTypes = withUnofferedTypes(parsed.entity_type, stored.entity_type);
```
**Shared helpers to lift into one module** (RESEARCH Don't Hand-Roll): `sameIdList` (l.225-229) and `withUnofferedTypes` (l.215-222). They are private today. Export them from a shared module (for example `lib/admin/questions/scopeFields.ts`) and import them in both `categoryForm.ts` and `questionForm.ts` (and in `semanticDiff.ts`).

**New-row fields** (l.131-141, `newCategoryFields` via `mergeLocalizedField(null, …)`): template for `newQuestionFields`.

Question-specific additions (no analog; RESEARCH Pitfalls 1, 3, 8, 9): choices carried as JSON in hidden `choices.order` with form-local keys; `custom_data` = `{ ...stored, ...set }` minus `remove`; `min < max` strictly; ordinal values not all equal; non-choice type → `choices: null`.

**Test analog:** `categoryForm.test.ts` (same directory).

### `lib/admin/questions/semanticDiff.ts` (pure diff)

**Analog:** `categoryForm.ts` `changedCategoryFields` (l.155-171) for the "compare stored vs parsed, emit only differences" loop, and `sameIdList` (l.225-229) for scope-as-set with `null ≡ []`:
```typescript
function sameIdList(a: ReadonlyArray<string> | null, b: ReadonlyArray<string> | null): boolean {
  const first = new Set(a ?? []);
  const second = new Set(b ?? []);
  return first.size === second.size && [...first].every((id) => second.has(id));
}
```
Output `Array<{ code, params }>`, codes in the UI-SPEC D1 order. Compare choices by id (never position). Category type compares `category_type` of the stored and target categories.

### `lib/admin/questions/choiceId.ts` and `externalId.ts` (id generators)

**Analog:** `externalId.ts` (l.1-21):
```typescript
export const CATEGORY_EXTERNAL_ID_PATTERN = /^category-[0-9a-z]{10}$/;
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
const RANDOM_LENGTH = 10;
export function generateCategoryExternalId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(RANDOM_LENGTH));
  return `category-${Array.from(bytes, (byte) => DIGITS[byte % DIGITS.length]).join('')}`;
}
```
- `generateQuestionExternalId` + `QUESTION_EXTERNAL_ID_PATTERN = /^question-[0-9a-z]{10}$/` go in the same file; refactor the body into a private `randomId(prefix, length)`.
- `choiceId.ts`: `choice-` + 6 characters, and a `newChoiceId(existing: ReadonlyArray<string | number>)` that redraws on a clash.
- **Tests** copy `externalId.test.ts` (l.1-21): a 1000-sample pattern match, "never looks like a uuid" (`INTERCHANGE_UUID_PATTERN`) and "is random".

### `lib/admin/questions/questionRefusals.ts` + `refusalCodes.ts`

**Analog:** `refusalCodes.ts` (l.1-43). Add `answersInvalidated: 'OV012'` to `REFUSAL_CODES` (l.18-33) **and** a doc bullet in the header list (l.2-17), in the style of:
```
 * - `questionSetChanged`: a new order of a project's categories and questions that does not name exactly the categories and questions stored, raised by `public.admin_reorder_questions` in `505-question-rpcs.sql`.
```
`questionRefusals.ts` maps a writer outcome to a `TranslationKey` (`editor.refused.answers | invalid | forbidden | deleted`, `errors.writeFailed`). It is an exhaustive `switch` like `CategoryForm.svelte` `messageOf` (l.160-175) and never takes `error.message`.

### `supabaseAdminWriter.ts` — `getQuestionForEditor`, `createQuestion`, `saveQuestion` (version-guarded CRUD)

**Read analog:** `getQuestion` (l.1049-1068). It uses `scopedFrom('questions').select(COLUMNS).eq('id', id).maybeSingle()`, `reportRpcFailure` on error, `not-found` on null and `safeParse` → `reportAnswerFailure`, then reads the category through `#readCategory` (l.1246-1261). Use the wide editor columns.

**Create analog:** `createQuestionCategory` (l.1138-1166, full excerpt in RESEARCH "Code Examples"). It reads the last key, then runs the two-attempt insert loop with `isRefusal(error, 'duplicate')` → `continue`. For a question, filter the key read by `.eq('category_id', …)` and use `keyBetween` (D-12).

**Update analog:** `updateQuestionCategory` (l.1175-1186):
```typescript
    const { data, error } = await this.scopedFrom('question_categories')
      .update({ ...pickCategoryFields(changes), updated_at: expectedVersion })
      .eq('id', id)
      .select('updated_at')
      .maybeSingle();
    return versionedWriteOutcome('question_categories.update', error, data);
```
`versionedWriteOutcome` (l.1366-1382) maps only `entityChanged`/`forbidden`/failure and treats `data == null` as failure. `saveQuestion` needs its own mapping: OV012 → `answers`, P0001/23514/22023 → `invalid`, and null → handled by the action's re-read (RESEARCH Pattern 2 example, Pitfall 5).

**Field whitelist analog:** `QUESTION_CATEGORY_FIELD_KEYS` (l.305-313, `as const satisfies ReadonlyArray<keyof …>`) + `pickCategoryFields` (l.1389-1395). Add `QUESTION_FIELD_KEYS` + `pickQuestionFields`.

**Outcome types:** add them beside l.268-302 (`QuestionReadOutcome`, `CreateCategoryOutcome`), each with a one-line TSDoc. Re-export them from `lib/api/adminWriter.ts` (l.5-22). Update the class doc bullet "Question management: …" (l.330). Never name a method `updateQuestion`: that name is the job merge at l.366.

**Test analog:** `supabaseAdminWriter.test.ts` `describe('question management')` fixtures `CATEGORY`/`QUESTION` with microsecond `VERSION` (l.1179-1218), `chainsOf(table)` (l.1225-1227), `describe('version-guarded writes')` (l.1423) and `describe('createQuestionCategory')` (l.1522-1596: collision retry, forbidden, failure).

---

### `lib/admin/questions/components/QuestionForm.svelte` (+ `.type.ts`, `.svelte.test.ts`)

**Analog:** `CategoryForm.svelte` (414 lines, read in full)

**Component doc** (l.1-28): an `<!--@component` block with `# Title`, bullet behaviour, `### Properties` and `### Usage`.

**Imports** (l.30-51), reuse verbatim and extend:
```svelte
  import { untrack } from 'svelte';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { ErrorSummary } from '#lib/admin/components/errorSummary/index.ts';
  import { CheckboxGroup, FormField } from '#lib/admin/components/formField/index.ts';
  import { LocalizedField } from '#lib/admin/components/localizedField/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { displayName } from '#lib/admin/questions/labels.ts';
  import { projectLocaleNames, projectLocales } from '#lib/admin/questions/readinessMessages.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import { invalidateAll } from '$app/navigation';
```
**Context rule** (l.63-65): `const ctx = getAppContext(); const { t } = ctx;`. Read `ctx.locale`, never destructure it.

**Locales and ids** (l.67-87): `$props.id()` as `uid`, `LOCALES` from `projectLocales()` + `projectLocaleNames()`, and an `IDS` map of `${uid}-…`.

**Uncontrolled init read once** (l.89-103):
```svelte
  const initial = untrack(() => {
    const posted = form?.type === 'invalid' ? form.values : null;
    return {
      name: posted?.name ?? textsOf(category?.name),
      ...
```
**Conflict / version / errors** (l.110-117):
```svelte
  const conflict = $derived(
    form?.type === 'changed' && !!category && form.current.updated_at !== category.updated_at ? form.current : null
  );
  const expectedVersion = $derived(conflict?.updated_at ?? category?.updated_at ?? '');
  const errors = $derived<Array<CategoryFormError>>(form?.type === 'invalid' ? form.errors : []);
```
The editor's `changed` reply also carries `counts` (Pitfall 4), and the D1 baseline switches to `conflict`.

**Error summary items** (l.177-205): `errorOn(field)`, `controlOf(field)` → the control id, `FIELD_ORDER`, and `summaryItems` derived. Remount `ErrorSummary` once per answered save with `{#key answered}` (l.288-290).

**Submit with confirm gate** (l.207-246). This is the D1 template:
```svelte
  function submit({ cancel }: Parameters<SubmitFunction>[0]): ReturnType<SubmitFunction> {
    if (asksTypeChange && !typeChangeConfirmed) {
      cancel();
      typeChangeDialog?.openModal();
      return;
    }
    typeChangeConfirmed = false;
    saving = true;
    return async ({ update }) => {
      try {
        await update({ reset: false });
      } finally {
        saving = false;
        answered += 1;
      }
    };
  }

  function confirmTypeChange(): void {
    typeChangeConfirmed = true;
    formElement?.requestSubmit();
  }
```
Add a hidden `confirmed` input that the confirm sets for the server re-check (RESEARCH Pattern 4).

**Form shell, hidden version, banners** (l.253-286):
```svelte
<!-- bind: keep — formElement is a $state single ref; submitted again once a type change is confirmed -->
<form method="POST" action="?/save" novalidate use:enhance={submit} bind:this={formElement}
  {...concatClass(restProps, 'gap-lg flex flex-col')} data-testid="admin-question-category-form">
  {#if mode === 'edit'}
    <input type="hidden" name="expectedVersion" value={expectedVersion} />
  {/if}
  {#if conflict}
    <StatusBanner mode="alert" tone="warning" message={t('adminApp.questions.category.conflict')} data-testid="admin-question-category-conflict">
      <Button type="button" class="w-auto" text={t('adminApp.questions.category.reload')} onclick={() => invalidateAll()} data-testid="admin-question-category-reload" />
    </StatusBanner>
  {/if}
```
Replace every test id prefix `admin-question-category-` with `admin-question-editor-` and every key `category.*` with `editor.*`.

**Section + LocalizedField** (l.292-323): `<section class="gap-md flex flex-col" aria-labelledby="{uid}-names"><h2 id=…>`, then `LocalizedField id label name locales values required multiline hint error testIdPrefix`.

**Scope groups + hidden elections** (l.342-379, l.145-148): copy them as-is for S3, including the `{#each hiddenElections}` hidden inputs for a one-election project.

**Save button** (l.392-398): `variant="main"`, `loading={saving}`, and the label switches on `conflict`.

**ConfirmDialog** (l.401-414): `bind:this`, `tone="danger"`, `title`, `confirmLabel`, `onConfirm`, `confirmTestId`, with the body as children. Copy it for D1 (body = counts + `SemanticChanges`) and for D2.

**Live model (new, no analog):** one `oninput`/`onchange` on `<form>` reads `new FormData(formElement)` through `questionForm.ts` (RESEARCH Pattern 1).

**Type file analog:** `CategoryForm.type.ts` (l.1-70). It defines the election/constituency option types, an `…ActionResult` union mirroring every action reply (l.36-43, so add `confirm` and `changed` with `counts`), and `Props = Omit<SvelteHTMLElements['form'], 'children'> & {…}` with TSDoc on every prop.

**Unit test analog:** `CategoryForm.svelte.test.ts` (l.1-45+). The fake context `t` returns key + JSON params (l.13-21). It mocks `$app/navigation` and `$app/forms` (capturing `enhance`'s submit, l.23-38), mocks `@openvaa/app-shared` for the locales, uses `polyfillDialogs`, and runs `expectNoAxeViolations` per state.

### `ChoiceEditor.svelte`, `TypeSettings.svelte`, `SemanticChanges.svelte`

- Field markup: `CategoryForm.svelte` l.325-390 (`FormField kind=…`, `CheckboxGroup`, hints, `error`).
- Announcer: `createLiveAnnouncer` from `#lib/components/input/liveAnnouncer.svelte.ts` (export l.5), as the list page uses it (`+page.svelte` l.468 `const announcer = createLiveAnnouncer();`).
- Move up/down buttons with disabled-at-edge and a focus re-set: `ReorderControls.svelte` (same components dir), used at `QuestionCategorySection.svelte` l.188-197.
- `disabledReasonId` pattern: list page `headerActions` l.737-738:
```svelte
    disabled={notReady}
    disabledReasonId={notReady ? `${category.id}-readiness` : undefined}
```
- Warning line with icon: `QuestionCategorySection.svelte` l.251-254:
```svelte
          <p id="{id}-readiness" class="small-info gap-xs flex items-start">
            <Icon name="warning" size="sm" class="text-warning" aria-hidden="true" />
            {categoryReadinessLine}
          </p>
```
- Readiness reasons for the live line: `questionReadiness(question: Pick<AdminQuestionRow, 'name'|'short_name'|'info'|'type'|'choices'>, locales)` (`readiness.ts` l.45-58) + `readinessMessage(reasons, { t, locale, localeNames, questionName })` (usage `QuestionCategorySection.svelte` l.85-98).
- `SemanticChanges`: a dialog-body component like `DeleteQuestionBody.svelte` (same dir; `.type.ts` + test). It renders a `<ul>` of `t('adminApp.questions.editor.changes.<code>', params)`.

### `QuestionCategorySection.svelte` — `emptyAction` (mod)

Copy the snippet-prop pattern. `.type.ts` l.82-85:
```typescript
  /**
   * A question's name, in place of the plain name, such as a link to its editor.
   */
  nameCell?: Snippet<[AdminQuestionRow]>;
```
Add `emptyAction?: Snippet<[AdminQuestionCategoryRow]>`, destructure it at l.50-59, document it in the `### Properties` list (l.14-23), and pass it at l.273 `<EmptyState message={t('adminApp.questions.category.empty')} />` (check `EmptyState`'s `action` prop as used on the list page l.980-983: `action={clearFilters}`).

### `R/questions/+page.svelte` (list: three entry points)

**Header action analog** (l.723-731), copy for Add question as the first button:
```svelte
{#snippet headerActions(category: AdminQuestionCategoryRow)}
  {@const notReady = isCategoryNotReady(category)}
  <Button
    href={getRoute.current({ route: 'AdminAppQuestionCategory', categoryId: category.id })}
    class="w-auto"
    icon="create"
    text={t('adminApp.questions.category.edit')}
    aria-describedby="{category.id}-heading"
    data-testid="admin-questions-category-edit" />
```
Add the query `?category=<id>` on `AdminAppQuestionNew`. Pass `nameCell` and `emptyAction` at the non-reorder render (l.987-992). The reorder render (l.832) gets no `nameCell` (N1: plain text in reorder mode).

### `R/questions/[questionId=uuid]/+page.server.ts` (load + `save`)

**Analog:** `R/questions/categories/[categoryId=uuid]/+page.server.ts` (126 lines, read in full)

**Module doc listing every reply** (l.1-13). Copy it and add `confirm`, plus `changed` with `counts`.

**Imports** (l.15-27):
```typescript
import { log } from '@openvaa/app-shared';
import { error, fail } from '@sveltejs/kit';
import { changedCategoryFields, parseCategoryForm } from '#lib/admin/questions/categoryForm.ts';
import { projectLocales } from '#lib/admin/questions/readinessMessages.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { badInput, forbidden, internalError } from '#lib/server/admin/actionFailures.ts';
import { versionOf } from '#lib/server/admin/formFields.ts';
import { adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
import { readScopeChoices } from '../../scopeChoices.server';
```
(For `[questionId=uuid]` the relative path is `'../scopeChoices.server'`.)

**Load with admitted guard + parallel reads + 404/500** (l.38-64):
```typescript
export async function load({ fetch, locals, params, parent }) {
  const { admitted } = await parent();
  if (!admitted)
    return { category: null as AdminQuestionCategoryRow | null, answerTotal: null as number | null, ... };
  const writer = createAdminWriter({ fetch, locals });
  const [read, counts, choices] = await Promise.all([
    writer.getQuestionCategory(params.categoryId),
    writer.questionAnswerCounts(),
    readScopeChoices({ fetch, locals })
  ]);
  if (read.type === 'not-found') error(404, 'Not found');
  if (read.type !== 'success' || !choices) {
    log.error(`${LOG_PREFIX} The category could not be read.`, { category: read.type, choices: !!choices });
    error(500, 'Internal server error');
  }
```
The editor also loads the project's categories (`readQuestionManagement` l.989, or a lighter category read) for the Category select and the Q-14 placement.

**Save action: version → re-read → parse → 409 → changes → write** (l.66-92):
```typescript
  save: adminFormAction(async ({ fetch, locals, params }, form, writer) => {
    const id = params.categoryId;
    const expectedVersion = versionOf(form);
    if (!expectedVersion) return badInput();
    const [stored, choices] = await Promise.all([writer.getQuestionCategory(id), readScopeChoices({ fetch, locals })]);
    if (stored.type === 'not-found') return fail(404, { type: 'refused' as const, reason: 'not-found' as const });
    if (stored.type !== 'success') return internalError(LOG_PREFIX, 'save.read');
    ...
    if (parsed.type === 'invalid')
      return fail(422, { type: 'invalid' as const, errors: parsed.errors, values: parsed.values });
    if (stored.category.updated_at !== expectedVersion)
      return fail(409, { type: 'changed' as const, current: stored.category });
    const changes = changedCategoryFields(stored.category, parsed.fields, LOCALES);
    if (Object.keys(changes).length === 0) return { type: 'saved' as const, version: stored.category.updated_at };
    return writeAnswer(await writer.updateQuestionCategory(id, changes, expectedVersion), writer, id);
  })
} satisfies Actions;
```
Insert the server semantic re-check (`409 { type: 'confirm', changes, counts }` when there is no `confirmed` field) between the version check and the write, and the `keyBetween` placement when `category_id` changed (Q-14).

**Outcome switch with a fresh re-read on `changed`** (l.97-111, `writeAnswer`): extend it with `answers`/`invalid`/`not-found` arms that reply with codes for `questionRefusals.ts`.

**Answer total helper** (l.114-126 `answerTotalOf`): for one question, `counts.counts.get(id)`, where null means unknown.

**Test analog:** `categories/[categoryId=uuid]/page.server.test.ts` (l.1-60+): `@vitest-environment node`, `vi.hoisted` writer mocks, `vi.mock('#lib/api/adminWriter.ts')`, `vi.mock('#lib/server/admin/requireAdminIdentity.ts')`, the paraglide `getLocale` mock, `await import('./+page.server')`, and microsecond `VERSION`/`NEW_VERSION` constants.

### `R/questions/new/+page.server.ts` (load + `save` → redirect)

**Analog:** `R/questions/categories/new/+page.server.ts` (63 lines). Copy it as is:
```typescript
    const outcome = await writer.createQuestionCategory(newCategoryFields(parsed.fields, LOCALES));
    if (outcome.type === 'forbidden') return forbidden();
    if (outcome.type === 'failure') return internalError(LOG_PREFIX, 'save.create');
    const list = buildRoute({ route: 'AdminAppQuestions', locale: getLocale() });
    redirect(303, `${list}?created=${encodeURIComponent(outcome.id)}`);
```
Redirect to `AdminAppQuestion` with `questionId: outcome.id` and a `?created=` flag that the edit page reads for the `editor.created` banner. Read `url.searchParams.get('category')` in the load and check it against the project's categories (N2).

### `R/questions/[questionId=uuid]/+page.svelte` and `new/+page.svelte`

**Analog:** `categories/[categoryId=uuid]/+page.svelte` (58 lines, read in full):
```svelte
  let { data, form }: { data: PageData; form: ActionData } = $props();
  const ctx = getAdminContext();
  const { t, getRoute } = ctx;
  ...
<MainContent title={t('adminApp.questions.category.editTitle', { category: categoryName })}>
  <div class="gap-lg flex w-full flex-col">
    <Button href={getRoute.current('AdminAppQuestions')} icon="previous" iconPos="left" class="w-auto self-start"
      text={t('adminApp.questions.category.back')} data-testid="admin-question-category-back" />
    <StatusBanner mode="live" tone="success" message={form?.type === 'saved' ? t(...) : ''} data-testid="admin-question-category-status" />
    {#if data.category}
      {#key data.category.updated_at}
        <CategoryForm mode="edit" category={data.category} ... {form} />
      {/key}
    {/if}
```
`{#key …updated_at}` is the remount-on-version rule (Pattern 1).

**Leave guard (D2), from the list page** `R/questions/+page.svelte` l.451-455, 646-674, 1095-1107:
```svelte
  beforeNavigate((navigation) => {
    if (leaving || !changed || navigation.type === 'leave') return;
    navigation.cancel();
    if (!navigation.to) return;
    pendingLeave = navigation.to.url;
    leaveDialog?.openModal();
  });

  function handleLeaveClose(): void {
    const target = pendingLeave;
    pendingLeave = null;
    if (leaving && target) {
      if (target.origin === window.location.origin) goto(target);
      else window.location.assign(target);
      return;
    }
    leaving = false;
    document.getElementById(saveOrderId)?.focus();
  }

  $effect(() => {
    if (!changed) return;
    function holdUnload(event: BeforeUnloadEvent): void {
      event.preventDefault();
    }
    window.addEventListener('beforeunload', holdUnload);
    return () => window.removeEventListener('beforeunload', holdUnload);
  });
```
```svelte
  <!-- bind: keep — leaveDialog is a $state single ref; opened by the leave guard while the new order is unsaved -->
  <ConfirmDialog bind:this={leaveDialog} tone="danger" title={t('adminApp.questions.reorder.leaveTitle')}
    confirmLabel={t('adminApp.questions.reorder.leaveConfirm')} onConfirm={() => { leaving = true; }}
    onClose={handleLeaveClose} confirmTestId="admin-questions-reorder-leave-confirm">
```
Whether the guard sits in `QuestionForm.svelte` or the page is the planner's choice (dirty state lives in the form). Add a `saving`/`leaving` skip for the create redirect (Pitfall 7).

### `lib/routes/route.ts`

Copy l.194-197 (a TSDoc line per constant):
```typescript
  /** A new question category: its localized names and description, its type and its scope. */
  AdminAppQuestionCategoryNew: `${ADMIN_PROT}/questions/categories/new`,
  /** One question category: its localized names and description, its type and its scope. */
  AdminAppQuestionCategory: `${ADMIN_PROT}/questions/categories/[categoryId=uuid]`,
```
→ `AdminAppQuestionNew: \`${ADMIN_PROT}/questions/new\``, `AdminAppQuestion: \`${ADMIN_PROT}/questions/[questionId=uuid]\``.

---

### E2E: `adminQuestions.fixture.ts`, `adminQuestionsData.ts`, `admin-questions.spec.ts`, `admin-a11y-scan.spec.ts`

- **Fixture surface doc** (fixture l.1-40): every new step gets a bullet. Keep the Rigidity contract (l.39).
- **Version bump behind the page**: `bumpCategoryVersion` (l.543-550) writes a non-`updated_at` column and asserts the version moved. Copy it as `bumpQuestionVersion`. Add `writeJobKey(id)` through `merge_question_custom_data` (EDIT-04 survival).
- **Base answered question**: `baseAnsweredQuestion()` (l.474-501), used for D1 Cancel and the OV012 refusal (Pitfall 2, Open Question 2).
- **Page object**: `createAdminQuestionCategoryPage` (l.957-997+): `newPath`/`editPath` via `buildRoute`, `gotoNew`/`gotoEdit`, `expectLoaded` on the Save button with `TIMEOUTS.slowPage`, `input(field, code)` by `${prefix}-${code}` and `fillLocalized`. Copy it as `createAdminQuestionEditorPage` and register it in `test.extend` beside `adminQuestionCategoryPage` (l.145).
- **Test ids**: `CATEGORY_PAGE_TEST_IDS` (`adminQuestionsData.ts` l.80-93, `Object.freeze`). Copy it as `EDITOR_TEST_IDS` with the UI-SPEC Locator Contract ids.
- **Spec shape**: the conflict test l.799-833 (bump → fill → save → conflict banner `role=alert`, Reload, Save again, stored assertions) and the confirm-dialog test l.835-869 (open dialog, assert counts with `selectedMessageOf`, Cancel → focus on Save, `updated_at` unchanged). Light/dark scans use `declareLightAndDarkScans` (spec l.410, 894, 916).
- **a11y scan entry** (`admin-a11y-scan.spec.ts` l.146-155): copy the `admin-questions-list` block as `admin-question-editor`. Update the header count "Sixteen tests" (l.23) and, if pinned, `scripts/assert-a11y-scan-wiring.mjs` (comment l.14 says 16).

## Shared Patterns

### Admin gate on every action
**Source:** `lib/server/admin/requireAdminAction.ts` (`adminFormAction` l.59). Usage: `R/questions/categories/[categoryId=uuid]/+page.server.ts` l.67
**Apply to:** both `save` actions and the list's `reorder` action (unchanged)
```typescript
  save: adminFormAction(async ({ fetch, locals, params }, form, writer) => {
```
The gate runs before the form is read and supplies `writer`. Never build a service-role client.

### Fixed-text failures, never DB text
**Source:** `lib/server/admin/actionFailures.ts` (`badInput` l.5, `forbidden` l.10, `internalError(logPrefix, call)` l.19), `LOG_PREFIX` constant per route (`[categoryId]` l.30)
**Apply to:** all route actions. Writer side: `reportRpcFailure(call, error.code)` (`supabaseAdminWriter.ts` l.1355-1357) logs the code only.

### Version string discipline
**Source:** `supabaseAdminWriter.ts` doc l.986, 1045 ("exactly as PostgREST delivered it, never passed through `Date`"); test constants `VERSION = '…10:00:00.123456+00:00'` (test l.1180)
**Apply to:** `saveQuestion`, both route tests, the form's hidden `expectedVersion`.

### Refusal by SQLSTATE
**Source:** `refusalCodes.ts` `isRefusal(error, reason)` l.41-43
**Apply to:** every new writer method; add `answersInvalidated: 'OV012'` once.

### Project scoping
**Source:** `this.scopedFrom('<table>')` (every read/write in `supabaseAdminWriter.ts`, e.g. l.1050, 1109, 1139). RPCs pass `p_project_id: this.projectId` (l.1029, 1230).
**Apply to:** `getQuestionForEditor`, `createQuestion`, `saveQuestion` and the reorder key read. `assert:project-scoped-queries` checks it (`assert-project-scoped-queries.mjs:327` names `admin_reorder_questions`; the name is kept).

### Localized merge
**Source:** `lib/admin/contestants/localizedField.ts` `mergeLocalizedField(stored, submitted, locales)` l.18-29 (a cleared locale is removed, unshown locales are kept)
**Apply to:** name, short name, info and every choice label in `questionForm.ts`.

### Svelte context + bind comments
**Source:** `CategoryForm.svelte` l.63-65 (`const ctx = getAppContext(); const { t } = ctx;`, read `ctx.locale`), pages use `getAdminContext()` with `{ t, getRoute }` (`[categoryId]/+page.svelte` l.20-22). Every `bind:this` carries `<!-- bind: keep — … -->` (l.253, 401).
**Apply to:** all new `.svelte` files.

### Kit-only markup
**Source:** `scripts/assert-admin-kit-markup.mjs`. Only hidden `<input>` is raw (`CategoryForm.svelte` l.263, 354).
**Apply to:** `QuestionForm`, `ChoiceEditor`, `TypeSettings` and both pages. Choice-order JSON goes in a hidden input.

### Component file quartet
**Source:** `lib/admin/questions/components/` (`X.svelte`, `X.type.ts`, `X.svelte.test.ts`, barrel `index.ts` l.1-11 `export { default as X } from './X.svelte'; export * from './X.type';`)
**Apply to:** the four new components.

### Comment hygiene
No `D-NN`, plan or `.planning` references and no history in comments under `apps/ packages/ tests/`. The 00036 header (l.4) and the 505 comment (l.136) contain the project-wide invariant sentence, which must be rewritten as a present-tense description, not as "was changed".

## No Analog Found

| File / concern | Role | Data Flow | Reason |
|---|---|---|---|
| `orderKeys.ts` `diffToMoves` (LIS + even spacing + exhaustion re-key) | utility | transform | No fractional-key or LIS code exists in the tree. Use RESEARCH Pattern 6. Only the file shape comes from `bySortOrderThenId.ts` |
| Resulting-order OV013 check in the replacement RPC | RPC | CRUD | 00036 has only a set check. Use the RESEARCH Pattern 5 SQL sketch |
| Live form model (`oninput` on `<form>` → `FormData` → pure reader → `$state`) | component state | event-driven | `CategoryForm` uses `bind:selected` per group and has no whole-form live model. Use RESEARCH Pattern 1 |

## Metadata

**Analog search scope:** `apps/frontend/src/lib/admin/questions/**`, `apps/frontend/src/routes/admin/(protected)/questions/**`, `apps/frontend/src/lib/api/adapters/supabase/{adminWriter,utils}/**`, `apps/frontend/src/lib/routes/route.ts`, `apps/frontend/src/lib/utils/sorting.ts`, `packages/app-shared/src/{utils,data/schemas,data/interchange}/**`, `packages/data/src/{root,utils}/**`, `apps/supabase/supabase/{migrations,schema,tests/database}/**`, `tests/tests/{fixtures,specs,utils}/admin*`
**Files read or grepped:** 34
**Pattern extraction date:** 2026-12-14
