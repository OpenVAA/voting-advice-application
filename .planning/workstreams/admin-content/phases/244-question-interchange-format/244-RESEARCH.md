# Phase 244: Question Interchange Format - Research

**Researched:** 2026-12-13
**Domain:** Shared zod interchange schema (`@openvaa/app-shared`), `bulk_import` link keys (PL/pgSQL + migration + pgTAP), dev-seed permitted-key parity and file loading, CSV reading
**Confidence:** HIGH on repo facts (everything below was read on `feat/admin-content-editing` at `93c603b16`); MEDIUM on the recommended format shape (new design, nothing in the repo constrains it beyond the operator rulings)

<user_constraints>
## User Constraints

There is no `244-CONTEXT.md` (no discuss-phase was run). The binding constraints are the operator rulings and standing rules recorded in `REQUIREMENTS.md`, `ROADMAP.md` and `STATE.md`, copied here.

### Locked Decisions (operator rulings 2026-12-12, from REQUIREMENTS.md)
- **D1 drafts:** a `draft` flag on both `questions` and `question_categories`, default published. A question is public only when neither it nor its category is a draft. (Landed in Phase 242: `draft boolean NOT NULL DEFAULT false`, migration `00027`.) **The format must carry `draft`.**
- **D2 formats:** CSV and JSON; XLSX as a separable final plan (of Phase 247, not this phase).
- **D5 choices in CSV:** one JSON cell per row (the researched per-choice columns were not chosen). JSON stays the lossless format.
- **D6 import default:** new question rows are imported as drafts; updated rows keep their status; categories the file names but the project lacks are created as drafts. (Import policy of Phase 247; the format only has to be able to express `draft`.)
- **D7 dry run:** no rolled-back database dry run. The preview is built from client-side parsing and zod validation, re-validated on the server against the stored rows; the commit is one all-or-nothing `bulk_import` transaction whose refusal is reported to the admin in their language.
- Roadmap re-cut: Phase 244 carries **only** the format, `bulk_import` link keys and dev-seed loading; all import logic (merge, preview, draft categories, all-or-nothing commit) is Phase 247.

### Standing rules (ROADMAP.md, inherited by every phase)
- Cardinal E2E rule; targeted per-project runs within the phase; **one complete full-suite run at phase end**, judged against the last full run (`tests/e2e-runs/242-full`, 1028/1028 at `32d4a3a23`) with the summed deltas.
- A guard, test or check counts once it has been seen failing (negative control).
- Schema change = appended numbered migration + `migrations.manifest.json` entry + `yarn db:types` + `yarn db:lint:sql` + pgTAP for each new refusal. **At most one migration per phase, written late.** 243 and 244 take numbers at merge, 243 first: highest today is `00027_question_drafts.sql`, so 243 plans `00028` and **244 plans `00029`**.
- **A `bulk_import` change updates dev-seed's `permittedKeys` and its SQL-reading parity test in the same commit.**
- `@openvaa/app-shared` is ESM-only; follow the canonical package paradigm (`packages/README.md`).
- Comment hygiene and the Svelte 5 context destructuring rule apply to every touched file.

### Claude's Discretion
- The concrete shape of the format (keys, version marker, table column names, error-code vocabulary), the dev-seed entry point, and whether the CSV writer moves with the reader.

### Deferred Ideas (OUT OF SCOPE for 244)
- Merge-before-write, preview, field diffs, auto-created draft categories, formula-injection neutralisation on export, XLSX, the admin export/import routes (all Phase 247).
- Retiring dev-seed's `linkQuestionScopes` second pass (ARCHITECTURE calls it optional; see Pattern 4).
- Per-choice CSV columns (D5 alternative), translator export, audit trail.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| IO-01 | One interchange format, defined by a zod schema in `@openvaa/app-shared` and versioned, describes question categories and questions with every reference given by external id (a question's category, elections, constituencies); dev-seed can load a file in it. | Format shape and coded-error parse (Patterns 1-2, Code Examples), `bulk_import` scope link keys (Pattern 3), dev-seed parity + loader (Patterns 4-5), table flatten/unflatten (Pattern 6), CSV reader promotion (Pattern 7), test map (Validation Architecture) |

IO-02..IO-08 (Phase 247) consume this format; what they need from it is listed in § Downstream contract.
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **E2E Hard Rule:** no failing / did-not-run test may stand; no flaky exemptions; a void run (exit 8, `VOID-host-suspend.txt`) is not evidence. Targeted runs: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>` (one project per invocation; the wrapper keeps only the last `--project`). Full run at the phase's final plan.
- **Cloud env:** run `openvaa-stack-up` from the repo root before any `yarn db:*`, `yarn dev` or E2E run (Docker is not started at boot; it starts dockerd + Supabase, fills `.env`). `E2E_SLOW_HOST=1` is set (3 workers / 180 s on this branch; `tests/playwright.config.ts:1172` carries the slow-host rule, so the full suite can run here, ~42 min).
- **Comment hygiene** under `apps/`, `packages/`, `tests/`: no historical narrative, no planning references beyond `see phase N`, nothing addressed to the reviewer; TSDoc on exported symbols.
- **TypeScript strictly:** no `any`.
- **Localization:** no user-facing English strings in shared code paths; nothing hard-codes a default locale such as `'en'` (`.agents/code-review-checklist.md` line 19) — derive from `staticSettings.supportedLocales`.
- **Tests assert behaviour, not incidentals:** no exact counts that grow with the codebase (checklist line 20).
- **Docs:** affected Developers' Guide pages are updated in the same change (checklist line 21) — `developers-guide/backend/data-import-and-deletion/+page.md` describes `bulk_import`'s keys and must gain the new link keys.
- **Commits** containing migrations carry a `[db]` tag (checklist last Supabase line). `[package]` tag for package changes per `Skill("openvaa-pr")`.
- **Supabase:** SECURITY DEFINER functions set `search_path = ''` (bulk_import is SECURITY INVOKER with `search_path = ''`; keep it); pgTAP in BEGIN/ROLLBACK with `create_test_data()`; `throws_ok()` for refusals.
- **Canonical package paradigm:** no `.js` extensions on relative imports; flat barrel `src/index.ts`; app-shared unit tests live in `src/` beside the code.

## Summary

Phase 244 is three independent pieces of work joined by one contract. First, a pure-TypeScript interchange module in `@openvaa/app-shared`: a versioned zod schema for `question_categories` and `questions` keyed by external id, a parse function that returns **error codes, never English**, a lossless table flatten/unflatten (one row per item, one column per localized field and locale, choices and other structures as JSON cells), the CSV reader/writer promoted from `apps/frontend/scripts/translation-review/csv.ts`, and a mapper to `bulk_import` items. Second, one migration (`00029`) teaching `bulk_import` two new link keys, `elections` and `constituencies`, on `question_categories` and `questions` items, resolved by external id inside the item's own project into the existing `election_ids` / `constituency_ids` jsonb columns, with a pgTAP file and dev-seed's permitted-key transcription and SQL-reading parity test updated in the same commit. Third, a dev-seed loader so `yarn db:seed --template ./questions.json` (a file whose envelope names the format) seeds the file's categories and questions into a project.

No new dependency is needed or warranted: zod 4.6.7 is already installed and in app-shared's dependencies, and the repo already owns a tested RFC 4180 reader that handles BOM, CRLF and `,`/`;` detection. The hard parts are not libraries but contracts: what "lossless" means across the empty-cell-means-absent rule, how dev-seed's external-id prefix interacts with references, and keeping dev-seed's fan-out pass from silently overwriting a scope that `bulk_import` now writes.

**Primary recommendation:** Build the format as `packages/app-shared/src/data/interchange/` (schema + parse + table + bulk-import mapper + error codes) on zod 4 with a version-first two-step parse; extend `bulk_import`'s item loop (not `_bulk_upsert_record`'s relationship CASE) with a parseable `elections`/`constituencies` link-key block that writes the jsonb columns; add a fifth permitted-key source in dev-seed for those link keys with a two-directional SQL parity test; load files through the existing `resolveTemplate` `.json` branch by detecting the format envelope.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Format schema, version check, coded errors | Shared package (`@openvaa/app-shared`) | — | Must run identically in the browser (247 preview), the SvelteKit server action (247 re-validation) and dev-seed (Node). Pure, no I/O. |
| Per-type preflight rules (choices, bounds) | Shared package | Database (authoritative triggers) | Mirrors `validate_question_choices` for preview only; triggers stay the authority (`103-questions.sql`). |
| Table flatten/unflatten | Shared package | — | Pure transform; shared by 247 export/import and dev-seed CSV loading. |
| CSV bytes ↔ rows | Shared package (`src/utils/csv.ts`) | Frontend scripts (thin adapter) | `TextDecoder`/`TextEncoder` only, so it runs in browser, Node and Deno. |
| External id → UUID for elections/constituencies | Database (`bulk_import`) | — | Only the DB can resolve inside the item's project atomically and under RLS; keeps references portable across projects. |
| Project stamping | Caller of `bulk_import` (dev-seed generator / 247 server action) | — | The format carries no `project_id`; the mapper takes it as an argument. |
| Loading a file into a project for development | dev-seed (template resolver + Writer) | Database | Reuses the Writer's Pass 0 guard and `bulk_import` transaction. |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| zod | catalog `^4.6.6`, installed **4.6.7** | Interchange schema, `safeParse`, custom issues carrying `params.code` | Already a dependency of `@openvaa/app-shared` (`packages/app-shared/package.json`) and five other workspaces; `src/data/schemas/*.schema.ts` is the established home `[VERIFIED: node_modules/zod/package.json, .yarnrc.yml line 31]` |
| In-repo `csv.ts` (promoted) | — | RFC 4180 read/write, BOM, CRLF, `,`/`;` header detection, UTF-8 fatal decode | 109 lines, tested (`csv.test.ts`), runtime-agnostic `[VERIFIED: apps/frontend/scripts/translation-review/csv.ts]` |
| `@openvaa/data` constants | workspace | `QUESTION_TYPE`, `CHOICE_QUESTION_TYPE`, `QUESTION_CATEGORY_TYPE` for the enums | Already an app-shared dependency; values equal the DB enums `question_type` / `category_type` `[VERIFIED: packages/data/src/objects/questions/base/questionTypes.ts, 000-enums.sql]` |
| `@openvaa/supabase-types` | workspace | dev-seed's compile-time parity of the format's enums with `Enums<'question_type'>` etc. | dev-seed already depends on it; app-shared does not and should not gain it |

Verified zod 4.6.7 behaviour (run in this session): `z.json`, `z.toJSONSchema`, `z.strictObject` exist; a strict object reports `{"code":"unrecognized_keys","keys":["b"],"path":[]}`; `z.literal(1)` on `2` reports `{"code":"invalid_value","values":[1],"path":["v"]}`; a `superRefine` custom issue keeps `params: { code: … }` `[VERIFIED: node -e against installed zod]`.

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| vitest | catalog | app-shared and dev-seed unit tests | Every test below except pgTAP and E2E |
| pgTAP (via `supabase test db`) | local stack | `bulk_import` link-key behaviour and refusals | The migration plan |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Promoted in-repo `csv.ts` | `papaparse` 5.7.1 | Adds a dependency (and `@types/papaparse`) under the 7-day age gate for no gain at kilobyte question sets; its delimiter guessing is less predictable than the header-row rule `[CITED: research/STACK.md]` |
| zod | valibot | A second schema dialect beside six zod workspaces `[CITED: research/STACK.md]` |
| Resolving `elections` in `bulk_import`'s item loop | A new relationship entry in `_bulk_upsert_record`'s CASE | The CASE maps one key to one **uuid FK column**; scopes are **jsonb arrays**. Putting them in the CASE would also break the existing `RELATIONSHIP_REFS` parity test's shape |

**Installation:** none. No package is added by this phase.

## Package Legitimacy Audit

No external package is installed by this phase (zod is already present; the CSV module is in-repo). slopcheck was not run because there is nothing to check.

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| — | — | — | — | — | — | No new packages |

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
                      ┌────────────────────────── @openvaa/app-shared (pure) ──────────────────────────┐
 JSON file / object ─►│ parseQuestionInterchange(unknown)                                               │
                      │   1. envelope: format marker? version supported? ── no ──► {issues:[unsupported_*]}
                      │   2. strict zod parse + per-type preflight ─────── fail ─► {issues:[code,path,…]}│
                      │   3. cross-item checks (duplicate external ids, uuid-shaped refs)               │
                      │            │ ok                                                                 │
 CSV bytes ─► readCsv ─► rows ─► unflattenQuestionTable(rows) ─► (same parse as above, row/column in issues)
                      │            ▼                                                                    │
                      │   QuestionInterchange (canonical doc) ◄── flattenQuestionTable ◄── (247 export)  │
                      │            │ toBulkImportItems(doc)  (refs → {external_id}, scopes → link keys)  │
                      └────────────┼────────────────────────────────────────────────────────────────────┘
                 ┌─────────────────┴────────────────────┐
                 ▼                                      ▼
   dev-seed: templateFromQuestionInterchange      Phase 247: server action stamps project_id,
   → Template.fixed rows → runPipeline → Writer     merges with stored rows, calls bulk_import
   (Pass 0 permittedKeys guard) → bulkImport               │
                 │                                         │
                 └──────────────┬──────────────────────────┘
                                ▼
          Postgres bulk_import (one transaction, SECURITY INVOKER, RLS):
            question_categories items: elections/constituencies link keys
               → resolve_external_ref per ref + same-project check → election_ids / constituency_ids
            questions items: category {external_id} (existing CASE) + the same two link keys
            triggers: validate_question_choices, validate_entity_type_list, external-id immutability
```

### Recommended Project Structure
```
packages/app-shared/src/
├── data/interchange/
│   ├── questionInterchange.schema.ts      # zod schemas, QUESTION_INTERCHANGE_FORMAT, _VERSION, inferred types
│   ├── questionInterchangeErrors.ts       # INTERCHANGE_ERROR_CODES (as const), InterchangeIssue, zod-issue → code mapping
│   ├── parseQuestionInterchange.ts        # version-first parse, cross-item checks, canonicalisation
│   ├── questionInterchangeTable.ts        # flattenQuestionTable / unflattenQuestionTable
│   ├── toBulkImportItems.ts               # doc → bulk_import items (no project_id; caller stamps)
│   └── *.test.ts                          # beside each module (app-shared convention)
├── utils/csv.ts (+ csv.test.ts)           # promoted reader/writer returning codes
└── index.ts                               # one `export * from './…'` line per leaf (flat barrel)

apps/frontend/scripts/translation-review/csv.ts   # becomes a thin adapter: CannotDecideError + English messages for the CLI
packages/dev-seed/src/
├── interchange/templateFromQuestionInterchange.ts  # doc → Template (prefix-aware)
├── template/permittedKeys.ts             # + IMPORT_LINK_KEYS (fifth source), parity-tested
├── pipeline.ts                           # attachSentinels: bare `elections` suppresses the category fan-out
└── cli/resolve-template.ts               # `.json` branch detects the format envelope (and optionally `.csv`)
apps/supabase/supabase/
├── schema/501-bulk-operations.sql        # bulk_import item loop: scope link keys
├── migrations/00029_bulk_import_question_scope_links.sql  (+ manifest entry)
└── tests/database/79-bulk-import-question-scope-links.test.sql
```
The folder name `data/interchange/` vs placing the schema in `data/schemas/` is discretionary; `data/schemas/` today holds stored-shape and RPC-reply schemas, so a sibling folder keeps the interchange logic (table, mapper) together.

### Pattern 1: The document shape (format version 1)

**What:** a snake_case document whose item keys are the database column names `bulk_import` reads, minus every database-owned or uuid-bearing column, with references as plain external-id strings.

```jsonc
{
  "format": "openvaa-questions",          // marker; anything else → unsupported_format
  "version": 1,                            // number; not in SUPPORTED → unsupported_version
  "question_categories": [
    { "external_id": "cat-economy", "category_type": "opinion", "draft": false, "sort_order": 1,
      "name": { "fi": "Talous", "en": "Economy" }, "short_name": { "en": "Econ." }, "info": { "en": "…" },
      "color": { "normal": "#2546a8" }, "subtype": "economy", "custom_data": { "video": { … } },
      "elections": ["el-2027"], "constituencies": [], "election_rounds": [1], "entity_type": ["candidate"] }
  ],
  "questions": [
    { "external_id": "q-tax", "category": "cat-economy", "type": "singleChoiceOrdinal", "draft": false,
      "name": { "fi": "…", "en": "…" }, "info": { "en": "line 1\nline 2" },
      "choices": [ { "id": "1", "label": { "en": "Disagree" }, "normalizableValue": 1 }, … ],
      "custom_data": { "infoSections": [ { "title": { "en": "…" }, "content": { "en": "…" } } ], "allowOpen": true },
      "settings": {}, "allow_open": true, "required": true, "sort_order": 3,
      "elections": ["el-2027"], "constituencies": ["co-north"], "entity_type": ["candidate"] }
  ]
}
```

Field inventory, read from `103-questions.sql` `[VERIFIED]`:

| Column | Category | Question | Format |
|---|---|---|---|
| `external_id` | yes | yes | **required**, non-empty string, unique per collection in the document |
| `name`, `short_name`, `info` | yes | yes | localized string `Record<locale, string>` |
| `color` | yes | yes | `{ normal: string, dark?: string }` strict |
| `sort_order` | yes | yes | integer |
| `subtype` | yes | yes | string |
| `custom_data` | yes | yes | JSON object (`z.record(z.string(), z.json())`), carried whole: `infoSections`, `terms`, `video`, `arguments`, `hero`, `min`/`max`, `minSelections`/`maxSelections`, `allowOpen`, … |
| `category_type` | yes | — | `info` / `opinion` / `default` |
| `type` | — | yes | **required**, one of the 10 `question_type` values incl. `preferenceOrder` |
| `category_id` | — | yes | **not in the format**; replaced by `category` (external id, required) |
| `choices` | — | yes | array of `{ id: string \| number, label: LocalizedString \| string, normalizableValue?: number \| null }` strict |
| `settings` | — | yes | JSON object |
| `allow_open`, `required` | — | yes | boolean |
| `election_ids`, `constituency_ids` | yes | yes | **not in the format**; replaced by `elections` / `constituencies` (arrays of external ids) |
| `election_rounds` | yes | yes | array of integers |
| `entity_type` | yes | yes | array of `candidate`/`organization`/`faction`/`alliance` |
| `draft` | yes | yes | boolean (absent = database default, published) |
| `id`, `project_id`, `created_at`, `updated_at` | | | **refused** with `forbidden_key` |
| `image` | yes | yes | refused in v1 (`forbidden_key`; Open Question 1, resolved) |

Choice `id` accepts string **or** number: `is_valid_choice_id` admits both and `validate_question_choices` compares ids as JSON values (`count(DISTINCT c -> 'id')`) `[VERIFIED: 103-questions.sql]`, so restricting to strings would make some stored projects unexportable. A ranking (`preferenceOrder`) choice id must be a non-blank string.

### Pattern 2: Version-first, coded parse

**What:** parse the envelope before the body, so a version-2 file yields one `unsupported_version` issue rather than a wall of unrelated shape errors; then strict-parse; then cross-item checks; return `{ success, data } | { success: false, issues }`.
**Error object (no English):**
```ts
export type InterchangeIssue = {
  code: InterchangeErrorCode;           // e.g. 'unsupported_version', 'uuid_reference', 'unknown_key'
  path: ReadonlyArray<string | number>; // JSON path, e.g. ['questions', 3, 'choices', 1, 'id']
  row?: number;                         // table form only: 1-based data row
  column?: string;                      // table form only: header text
  params?: Record<string, string | number>; // e.g. { key: 'project_id' }, { version: 2 }
};
```
**zod issue mapping:** custom issues carry `params.code` (verified kept by zod 4.6.7); built-ins map `invalid_type → invalid_type`, `unrecognized_keys → unknown_key` (one issue per key, `params.key`), `invalid_value → invalid_value`, `too_small`/`too_big → out_of_range`, `invalid_format → invalid_format`, `invalid_union → invalid_value`. Map exhaustively over zod's issue-code union with a `never` default so a zod upgrade adding a code fails to compile.

**Recommended code vocabulary** (export as `INTERCHANGE_ERROR_CODES = [...] as const` so 247 can key Paraglide messages off it and a test can assert every code has a message later):
- envelope: `not_an_object`, `unsupported_format`, `unsupported_version`
- shape: `invalid_type`, `invalid_value`, `out_of_range`, `invalid_format`, `unknown_key`, `forbidden_key`, `invalid_locale`, `empty_external_id`
- references: `uuid_reference` (a reference string matching the canonical uuid pattern), `duplicate_external_id`, `duplicate_reference`
- per type: `choices_required`, `choices_not_allowed`, `too_few_choices`, `duplicate_choice_id`, `blank_choice_id`, `invalid_selection_bounds`, `missing_normalizable_value` (Open Question 3, resolved: required)
- table: `missing_column`, `unknown_column`, `duplicate_column`, `ragged_row`, `unknown_kind`, `cell_not_allowed_for_kind`, `invalid_json_cell`, `invalid_boolean`, `invalid_integer`, `missing_version`, `mixed_versions`
- CSV: `not_utf8`, `unclosed_quote`

### Pattern 3: `bulk_import` scope link keys (`elections`, `constituencies`)

**What:** in `public.bulk_import`'s per-item loop, for `question_categories` and `questions` items, take `elections` / `constituencies` off the item, resolve each reference with `public.resolve_external_ref(ref, 'elections' | 'constituencies', item_project_id)`, refuse a reference that is not a row of the item's own project, and put the resolved ids back as `election_ids` / `constituency_ids` (a jsonb array of `id::text`, which is what `get_questions` compares with `@> to_jsonb(p_election_id::text)` `[VERIFIED: 505-question-rpcs.sql:40,63]`).
**Why there:** the existing join link keys (`constituency_groups` on elections, `constituencies` on constituency groups) are handled in that loop and documented in the function header `[VERIFIED: 501-bulk-operations.sql]`; but unlike them, these keys must be resolved **before** the upsert (they become columns of the row itself), not deferred. `elections` and `constituencies` precede `question_categories` in `processing_order`, so references to rows of the same payload resolve.
**Rules to implement and pin by pgTAP:**
1. Value must be a JSON array, else `Collection "<c>" item <id>: <key> must be a JSON array of references` (same wording family as the join keys).
2. Each reference must name a row of the item's project; a bare uuid of another project's row is refused (`resolve_external_ref` casts a bare uuid string without any project check `[VERIFIED: 501-bulk-operations.sql]` — the existing join-key code adds the same `EXISTS … project_id = link_project_id` check).
3. An item carrying both `elections` and `election_ids` (or both constituency forms) is refused as ambiguous.
4. `[]` writes `[]` (= all); the key absent leaves the column untouched (upsert writes only present keys).
5. Order of the resolved array follows the references.
6. Works as service role and as a project admin under RLS (model: `53-bulk-import-constituency-links.test.sql`).
**Parseability for the parity test:** declare the keys and collections as array literals the dev-seed test can regex, as `skip_columns` is (`skip_columns text[] := ARRAY[…]` is parsed by `tests/assertKnownRowProps.test.ts:344`), e.g. `scope_link_keys text[] := ARRAY['elections', 'constituencies'];` and `scope_link_collections text[] := ARRAY['question_categories', 'questions'];`, with the key → column map in one `CASE`.

### Pattern 4: dev-seed permitted keys — a fifth source, parity-tested

Today a `questions`/`question_categories` fixed row carrying `elections` is refused by Pass 0 (`assertKnownRowProps`): the four sources are columns, `LINK_SENTINELS` (`_elections`, `_constituencies` only on these collections), non-column fields, and `RELATIONSHIP_REFS` (`questions.category` only) `[VERIFIED: permittedKeys.ts, linkSentinels.ts]`. The pipeline comment even calls a bare `elections` key on a category "the bare-`elections` phantom" no resolver reads `[VERIFIED: pipeline.ts ~line 228]`.

**Do:**
- Add `IMPORT_LINK_KEYS` (e.g. `{ elections: ['constituency_groups'], constituency_groups: ['constituencies'], question_categories: ['elections', 'constituencies'], questions: ['elections', 'constituencies'] }`) to `permittedKeys.ts` as source (5), admitted by `permittedKeys(collection)`, transcribed from the SQL and **parity-tested in both directions** in `tests/template/permittedKeys.test.ts` by reading `501-bulk-operations.sql` (the join keys currently have no SQL parity; including them closes that gap at no extra cost).
- `bulkImport` already forwards non-`_` keys through `resolveFieldName` unchanged (`FIELD_MAP` has no `elections`/`constituencies` entry `[VERIFIED]`), so no stripping change is needed. Emit references as `[{ external_id }]`: `bulkImport` converts only top-level `{externalId}` objects, not objects inside arrays `[VERIFIED: supabaseAdminClient.ts bulkImport]`.
- `attachSentinels` must treat a bare `elections` key on a category as declared scope, or a template that also has elections gets a full fan-out `_elections` that `linkQuestionScopes` writes **after** `bulk_import`, silently overwriting the file's scope. Derive the suppression keys from `IMPORT_LINK_KEYS` plus `sentinelKeysFor(...)`, not by hand.
- Refuse a row carrying both `_elections` and `elections` (or both constituency forms): two writers for one column, last one wins.
- Keep `linkQuestionScopes` and the `_elections` path unchanged in this phase. Retiring it changes every template's write path and the exact operation budget asserted in `tests/integration/default-template.integration.test.ts` (`ops.linkQuestionScopes`, `ops.updateJsonbRefs`, `ops.resolveExternalId` `toBe(...)`) `[VERIFIED]`; it is optional per ARCHITECTURE and out of 244's scope.

### Pattern 5: dev-seed loading a file

**Entry point:** `resolveTemplate` already treats any argument ending in `.json` as a path and JSON-parses it, then `validateTemplate`s it `[VERIFIED: cli/resolve-template.ts]`. Add: when the parsed JSON carries the format marker, run `parseQuestionInterchange`, format any issues into one developer-facing English message in dev-seed (a dev tool, not a user surface), and return `templateFromQuestionInterchange(doc, { externalIdPrefix })`. Optionally accept `.csv` the same way (`readCsv` → `unflattenQuestionTable`), which proves the table form is shared too.

**The template it builds:**
- Every generator whose default `count` is non-zero set to `count: 0` — `elections` 1, `constituency_groups` 1, `constituencies` 2, `organizations` 4, `candidates` 8, `question_categories` 2, `questions` 4 `[VERIFIED: generators/*.ts defaults]` — so only the file's rows are written; no `app_settings` row (default count 0), `portraits` irrelevant with no candidates, `generateTranslationsForAllLocales: false`.
- `question_categories.fixed` / `questions.fixed` from `toBulkImportItems(doc)` with **unprefixed** row ids (the generators prefix `fx.external_id` themselves `[VERIFIED: QuestionsGenerator.ts]`) and **prefixed** `category` references when, and only when, the referenced category is in the same document (generators do not prefix references; `load.ts` writes them prefixed by hand `[VERIFIED]`). Election and constituency references are never prefixed: they name project structure the file does not own.
- **Prefix timing:** `cli/seed.ts` applies `--external-id-prefix` **after** `resolveTemplate` returns (`seed.ts:95-97`) `[VERIFIED]`, so a converter that bakes `seed_` into references and then sees the prefix overridden breaks every category reference. Pass the effective prefix into `resolveTemplate` (an options argument) and set `template.externalIdPrefix` to the same value, so the later override is idempotent.
- Teardown: `yarn db:seed:teardown --prefix <prefix>` covers `questions` and `question_categories` `[VERIFIED: cli/teardown.ts:104-105]`.
- `draft` is written as the file states it; absent means published (D6's draft default is Phase 247's import policy, not dev-seed's).

### Pattern 6: Table form (CSV now, XLSX in 247 with the same layout)

- **One table, one row per item, a `kind` column** (`category` | `question`): one CSV file can hold both collections, which a single export/upload needs. Category rows precede question rows on flatten.
- **Columns** (fixed order on flatten): `format_version, kind, external_id, category, type, category_type, draft, sort_order`, then for each localized field `name`, `short_name`, `info` one column per locale `name.<locale>`, then `choices, custom_data, settings, color, elections, constituencies, election_rounds, entity_type, allow_open, required, subtype`.
- **Locales** come from a `locales` option (247 passes the project's locales) or, by default, the union of locales present in the document ordered by `staticSettings.supportedLocales` then alphabetically — never a hard-coded list (Pitfall 9 of research; checklist line 19).
- **Cells:** empty cell = key absent (IO-04's "empty cells leave stored values unchanged"); every non-scalar value (`choices`, `custom_data`, `settings`, `color`, `elections`, `constituencies`, `election_rounds`, `entity_type`) is a JSON cell (D5 extended to one rule: unambiguous, and `;`-safe because quoted); booleans `true`/`false` case-insensitive (Excel writes `TRUE`); integers `-?\d+` only (no decimal comma, no `1.0`); ids and external ids always as text.
- **Version:** the non-empty `format_version` cells must hold exactly one value (none → `missing_version`, several → `mixed_versions`), so hand-added rows may leave it blank.
- **Header:** unknown column → `unknown_column` (never passed through: `_bulk_upsert_record` would raise 42703 and abort the batch `[VERIFIED: 501 header comment]`); duplicate column → `duplicate_column`; a cell that does not apply to the row's kind (e.g. `type` on a category) → `cell_not_allowed_for_kind`; a row whose length differs from the header → `ragged_row`; an all-empty row is skipped.
- The unflattened object then goes through the **same** strict parse as JSON, with `row`/`column` added to each issue.

### Pattern 7: Promote `csv.ts` to app-shared returning codes

```ts
export type CsvReadResult =
  | { success: true; rows: Array<Array<string>>; delimiter: ',' | ';' }
  | { success: false; code: 'not_utf8' | 'unclosed_quote' };
export function readCsv(bytes: Uint8Array): CsvReadResult;
export function writeCsv(rows: ReadonlyArray<ReadonlyArray<string>>): Uint8Array; // BOM + CRLF + RFC 4180
```
`apps/frontend/scripts/translation-review/csv.ts` becomes an adapter: it keeps `CannotDecideError` and maps the two codes to its current English messages (`applyReviewSheets.test.ts:333` asserts `/CSV UTF-8/`) so the scripts' exit-code-2 behaviour and tests are unchanged, with no duplicated parser ("no code repeated", checklist). Move the reader's existing test cases to `packages/app-shared/src/utils/csv.test.ts`.

### Anti-Patterns to Avoid
- **Hard-coded locale column lists** (`name_en`, `name_fi`): breaks other deployments and the checklist's locale rule.
- **English strings from shared code**: the frontend must render issues in the admin's language (D7); only dev-seed's CLI may format codes into English.
- **Deriving choice ids from position** in any representation.
- **Accepting `project_id` / `id` / `category_id` / `election_ids` in a file**: makes a file non-portable and lets a crafted file write into another project (research PITFALLS 7). Refuse them with `forbidden_key`.
- **Putting the scope keys in `_bulk_upsert_record`'s relationship CASE**: wrong target shape (uuid FK vs jsonb array) and breaks `RELATIONSHIP_REFS` parity.
- **Building the dev-seed loader on `--template` override order**: see the prefix timing pitfall.
- **Interpreting `null` as "clear"** in v1 without a decision: absence means "leave unchanged" in an upsert; a clear token is a 247 design question (Open Question 2, resolved: v1 refuses `null` with `null_value`).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Schema + error paths | A hand-written validator | zod 4 `strictObject` / `discriminatedUnion` / `superRefine` | Paths, unknown-key detection and composition already exist; one dialect repo-wide |
| CSV parsing | A new `split(',')` parser or a dependency | The repo's RFC 4180 reader, promoted | Already handles BOM, CRLF, quoted multiline, `;` |
| External-id → uuid resolution | TypeScript lookups before calling the RPC | `bulk_import` + `resolve_external_ref` in SQL | Atomic, under RLS, same project; a TS pre-pass is two round trips and non-atomic |
| JSON Schema docs for operators | Hand-written JSON Schema | `z.toJSONSchema()` snapshot (optional, for CLOSE-03 docs) | Generated from the one schema `[VERIFIED: function exists in 4.6.7]` |
| Locale list | Constants | `staticSettings.supportedLocales` / the project's locales | Deployment-specific |

**Key insight:** every piece needed already exists in the repo except the schema itself and two SQL link keys; the risk is in contracts between them, not in missing tools.

## Runtime State Inventory

The phase moves one module (`csv.ts`) and changes one SQL function; it renames nothing persistent.

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | None: no existing row changes; `election_ids`/`constituency_ids` keep their stored form (uuid strings) | None |
| Live service config | None: no external service stores these names | None |
| OS-registered state | None | None |
| Secrets/env vars | None | None |
| Build artifacts | `packages/app-shared/dist/` must be rebuilt for consumers (frontend scripts run under `tsx` against the built package; dev-seed imports app-shared) | `yarn build --filter=@openvaa/app-shared` (turbo handles it in `yarn build`) |

A database built before `00029` keeps the old `bulk_import`: after the migration lands, `openvaa-stack-up` / `yarn db:reset` (or `supabase migration up`) is needed on the local stack before dev-seed loads a file with scope link keys.

## Common Pitfalls

### Pitfall 1: The dev-seed fan-out overwrites a file's scope
**What goes wrong:** `attachSentinels` adds `_elections = all elections` to every category with no declared scope; `linkQuestionScopes` writes it after `bulk_import`. A category carrying the new bare `elections` key is not recognised as scoped today, so its file-given scope is replaced by "every election of the template".
**Why:** the suppression keys come from `LINK_SENTINELS`, which does not know the new link key.
**Avoid:** derive suppression from `IMPORT_LINK_KEYS` too; unit-test a template with elections plus a scoped interchange category (negative control: remove the suppression, test fails).
**Warning signs:** a category's `election_ids` equals the whole election list after seeding.

### Pitfall 2: Prefix applied after conversion
**What goes wrong:** `--external-id-prefix` is applied in `seed.ts` after `resolveTemplate`; category references baked with another prefix point at nothing and `bulk_import` raises `External reference not found`.
**Avoid:** pass the effective prefix into conversion and set `template.externalIdPrefix` to it.

### Pitfall 3: "Lossless" is undefined at the empty-cell boundary
**What goes wrong:** a document with `name: { sv: "" }` flattens to an empty cell, which unflattens to "absent"; the round-trip test fails, or worse, someone makes empty cells write `""`, which later wipes translations on import (research PITFALLS 4).
**Avoid:** define a canonical form in the parser — drop empty-string locale entries and empty localized objects — and state the round-trip property as `unflatten(flatten(canonical(d))) deepEquals canonical(d)`. JSON remains the only fully lossless form (D5).

### Pitfall 4: UUID detection is a pattern, not a type
**What goes wrong:** with references as plain strings, a uuid and an external id are both strings. The success criterion demands that a file naming a UUID reference is refused.
**Avoid:** refuse any reference string (`category`, `elections[]`, `constituencies[]`) matching the canonical uuid pattern with `uuid_reference`; refuse `category_id` / `election_ids` / `constituency_ids` keys with `forbidden_key`. Document the consequence: a project whose external ids are themselves uuid-shaped cannot use those ids as references in the format `[ASSUMED: acceptable]`.

### Pitfall 5: Choice-id type narrowing makes legacy data unexportable
**What goes wrong:** a `z.string()` choice id rejects numeric ids the database admits (`is_valid_choice_id`: "string or number").
**Avoid:** `z.union([z.string(), z.number()])` for non-ranking types; ranking ids non-blank strings (trigger rule). Duplicate detection compares JSON values (`1` and `"1"` are two ids, `1` and `1.0` one — JSON parsing already makes them one number).

### Pitfall 6: Two parallel phases edit the same files
**What goes wrong:** Phase 243 (same wave) appends a migration and touches question SQL; if it adds a `version` column or extends `skip_columns`, it edits `permittedKeys.ts` / `501-bulk-operations.sql` / dev-seed `TABLE_COLUMNS` too.
**Avoid:** write the 244 migration late, take `00029` after 243's `00028`, rebase onto 243 before the migration plan executes, and re-read `skip_columns` / `TABLE_COLUMNS`. A concurrency token such as `version` (or `updated_at`) is **not** content and must not enter the format (refuse it with `forbidden_key` if 243 adds the column).

### Pitfall 7: Excel coercion of text ids
**What goes wrong:** `007` → `7`, long digit ids → `1.23E+15`. A CSV keeps text, so the reader must never `Number()` an id column; Excel's damage on save is a 247 fixture concern (fi-FI BOM `;` file), but the unflattener must not add its own.
**Avoid:** all id and external-id cells are strings; only `sort_order` is parsed as an integer, and only `-?\d+`.

### Pitfall 8: Voter bundle growth through the barrel
**What goes wrong:** app-shared ships as one ESM bundle without `sideEffects: false`; top-level zod schema construction may not be tree-shaken, so the voter app could carry the interchange schemas.
**Avoid:** after the build, re-run Phase 240's measurement script (`240-AUDIT.md` § Measurement; baseline voter JS closure 1,916,663 raw / 584,551 gzip at `8a68b5fa6`) and record the delta; if it is material, wrap schema construction in functions or annotate `/* @__PURE__ */`. `[ASSUMED: magnitude unknown until measured]`

### Pitfall 9: `null` scope link value
**What goes wrong:** `elections: null` could mean "all" or "unchanged".
**Avoid:** refuse a non-array (incl. null) in SQL, as the join keys do; the format uses `[]` for "all" and absence for "unchanged".

## Code Examples

### Version-first parse with coded issues
```ts
// Pattern for packages/app-shared/src/data/interchange/parseQuestionInterchange.ts (illustrative)
import { z } from 'zod';
import { QUESTION_INTERCHANGE_FORMAT, SUPPORTED_QUESTION_INTERCHANGE_VERSIONS, QuestionInterchangeV1Schema } from './questionInterchange.schema';
import { issuesFromZod, type InterchangeIssue } from './questionInterchangeErrors';

const EnvelopeSchema = z.object({ format: z.unknown(), version: z.unknown() });

export function parseQuestionInterchange(input: unknown):
  | { success: true; data: QuestionInterchange }
  | { success: false; issues: Array<InterchangeIssue> } {
  const envelope = EnvelopeSchema.safeParse(input);
  if (!envelope.success) return { success: false, issues: [{ code: 'not_an_object', path: [] }] };
  if (envelope.data.format !== QUESTION_INTERCHANGE_FORMAT)
    return { success: false, issues: [{ code: 'unsupported_format', path: ['format'] }] };
  const version = envelope.data.version;
  if (typeof version !== 'number' || !SUPPORTED_QUESTION_INTERCHANGE_VERSIONS.includes(version))
    return { success: false, issues: [{ code: 'unsupported_version', path: ['version'], params: { version: String(version) } }] };
  const parsed = QuestionInterchangeV1Schema.safeParse(input);
  if (!parsed.success) return { success: false, issues: issuesFromZod(parsed.error.issues) };
  const crossItem = checkCrossItem(parsed.data); // duplicate external ids, uuid-shaped references
  return crossItem.length ? { success: false, issues: crossItem } : { success: true, data: canonicalise(parsed.data) };
}
```

### Custom issue carrying a code (verified shape in zod 4.6.7)
```ts
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ReferenceSchema = z.string().min(1).superRefine((value, ctx) => {
  if (UUID.test(value)) ctx.addIssue({ code: 'custom', message: 'uuid_reference', params: { code: 'uuid_reference' } });
});
// safeParse('6f1c…') → issues: [{ code: 'custom', params: { code: 'uuid_reference' }, path: [] }]
```

### `bulk_import` scope link block (sketch; mirrors the existing join-key checks)
```sql
-- inside the FOR item loop of public.bulk_import, before _bulk_upsert_record
IF col_name = ANY (scope_link_collections) THEN
  FOREACH scope_key IN ARRAY scope_link_keys LOOP
    CONTINUE WHEN NOT item ? scope_key;
    scope_column := CASE scope_key WHEN 'elections' THEN 'election_ids' WHEN 'constituencies' THEN 'constituency_ids' END;
    IF item ? scope_column THEN
      RAISE EXCEPTION 'Collection "%" item %: % and % are given together', col_name, item ->> 'external_id', scope_key, scope_column;
    END IF;
    link_refs := item -> scope_key;
    IF jsonb_typeof(link_refs) IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Collection "%" item %: % must be a JSON array of references', col_name, item ->> 'external_id', scope_key;
    END IF;
    scope_ids := '[]'::jsonb;
    FOR link_ref IN SELECT * FROM jsonb_array_elements(link_refs) LOOP
      target_id := public.resolve_external_ref(link_ref, scope_key, item_project_id);
      IF target_id IS NULL OR NOT (
        (scope_key = 'elections' AND EXISTS (SELECT 1 FROM public.elections e WHERE e.id = target_id AND e.project_id = item_project_id))
        OR (scope_key = 'constituencies' AND EXISTS (SELECT 1 FROM public.constituencies c WHERE c.id = target_id AND c.project_id = item_project_id))
      ) THEN
        RAISE EXCEPTION 'Collection "%" item %: % names a row that is not a % row of the item''s project', col_name, item ->> 'external_id', scope_key, scope_key;
      END IF;
      scope_ids := scope_ids || to_jsonb(target_id::text);
    END LOOP;
    item := (item - scope_key) || jsonb_build_object(scope_column, scope_ids);
  END LOOP;
END IF;
```
`item_project_id` must be read before this block (it is, a few lines above the join-key block). The created/updated counts are unaffected.

### Round-trip test skeleton (per type)
```ts
// packages/app-shared/src/data/interchange/questionInterchangeTable.test.ts (illustrative)
for (const type of Object.values(QUESTION_TYPE)) {
  it(`round-trips a ${type} question with info sections and custom_data`, () => {
    const doc = fixtureDocWith(type); // category + question, 2+ locales, multiline info, infoSections, terms, elections
    const canonical = expectSuccess(parseQuestionInterchange(doc));
    const rows = flattenQuestionTable(canonical);
    const bytes = writeCsv(rows);
    const read = readCsv(bytes);           // through bytes, so BOM/CRLF/quoting are in the loop
    expect(expectSuccess(unflattenQuestionTable(expectRows(read)))).toEqual(canonical);
  });
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Scopes written by dev-seed's second pass (`linkQuestionScopes`, separate request) | `bulk_import` resolves `elections`/`constituencies` link keys in the import transaction | This phase | Atomic and portable for 247; dev-seed's `_elections` path stays for existing templates |
| Join links via a post-import pass | `bulk_import` link keys `constituency_groups` / `constituencies` | Earlier (documented in database skill § Service Patterns 2) | The pattern this phase extends |
| zod 3 `z.record(valueSchema)` | zod 4 two-argument `z.record(key, value)` | zod 4 | Use the two-argument form (`storedAnswers.schema.ts` notes it) |

**Deprecated/outdated:** npm `xlsx` (SheetJS 0.18.5, CVEs) — irrelevant here, banned for 247 (REQUIREMENTS Out of Scope).

## Downstream contract (what Phase 247 needs from 244)

- `parseQuestionInterchange` / `unflattenQuestionTable` usable in the browser (preview) and the server action (re-validation) with identical results.
- `INTERCHANGE_ERROR_CODES` stable and exported, so 247 adds one Paraglide message per code in `adminApp.import.json` (7 locales).
- `toBulkImportItems(doc)` without `project_id`; 247 stamps it server-side and merges with stored rows before calling `bulk_import` (IO-04, IO-07).
- `flattenQuestionTable(doc, { locales })` for CSV export; formula-injection neutralisation (IO-03) is 247's and must be invertible so the round trip still holds — put it in the CSV write/read layer of app-shared when 247 adds it.
- A doc → table → doc identity on canonical docs; a JSON export of stored rows (IO-02) needs a stored-row → doc mapper (uuid → external id lookups). It is cheap and testable without a database, and is built here (Open Question 4, resolved).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | References as plain external-id strings (not `{external_id}` objects) in the document | Pattern 1 | Low: only the mapper changes |
| A2 | A uuid-shaped reference string is refused even if it is an actual external id | Pitfall 4 | A project using uuids as external ids cannot use the format for references |
| A3 | `image` is excluded from format v1 (stored paths embed project and row uuids) | Pattern 1, Open Q1 | IO-02 "lossless" export would drop question/category images |
| A4 | Non-choice question types refuse a `choices` key | Pattern 2 | An export of a legacy row carrying stray choices would fail |
| A5 | One table with a `kind` column rather than two files | Pattern 6 | 247's CSV UX; XLSX could still use one sheet |
| A6 | Format marker/version keys named `format` / `version`, table column `format_version` | Patterns 1, 6 | Cosmetic; fixing later needs a version bump |
| A7 | The interchange schemas do not materially grow the voter bundle | Pitfall 8 | Needs measurement; mitigations exist |
| A8 | dev-seed loads via the `.json` template path with envelope detection (no new CLI flag) | Pattern 5 | Low; a `--questions` flag is an alternative |

## Open Questions (RESOLVED)

All five are decided in 244-01's objective ("Decisions recorded here"), at this research's recommendation; the operator can overrule each.

1. **`image` on questions and categories.** RESOLVED: refused in v1 with `forbidden_key` (it is in `INTERCHANGE_FORBIDDEN_KEYS`).
   - Known: stored as `StoredImage` with storage paths `<project uuid>/<table>/<row uuid>/<uuid>.<ext>` `[VERIFIED: 400-storage.sql:633]`, so a path is neither portable nor uuid-free.
   - Decision: `questionInterchangeFromStoredRows` omits a stored image and returns an `image_omitted` notice for that row, so Phase 247's JSON export can say so; the docs state the omission (244-01 Task 1 and Task 3).
2. **How a file clears a value.** RESOLVED: v1 refuses JSON `null` as the value of any item, choice or colour key with the code `null_value`; nested values inside `custom_data` and `settings` are content and carried as they are. Absent means "leave unchanged" (IO-04); a clearing form is Phase 247's merge design, which v1 leaves unambiguous (244-01 Task 1).
3. **Require `normalizableValue` on `singleChoiceOrdinal` choices?** RESOLVED: required (finite number) on `singleChoiceOrdinal` choices, code `missing_normalizable_value`; optional (finite number) on the other choice types. `SingleChoiceOrdinalQuestion` in `@openvaa/data` types it as required and matching reads it (244-01 Task 1).
4. **`fromStoredRows` (DB row → doc) in 244 or 247.** RESOLVED: in 244, as `questionInterchangeFromStoredRows` with a re-parse round-trip test (244-01 Task 3); its stored-row types are held to the generated `Tables<'questions'>` / `Tables<'question_categories'>` at compile time in dev-seed (244-04 Task 2).
5. **Phase 243's version column.** RESOLVED: 243 adds no version column; its concurrency guard is a trigger on `updated_at` reusing `OV007` (243-01-PLAN, "The version guard is a trigger on `updated_at`"). `updated_at` is a forbidden key of the format. 244-01 re-reads the question columns on the branch head before writing the forbidden list, and 244-05 Task 2 re-checks the list against the columns 243 committed; a database-owned or concurrency column found then is added as `forbidden_key` in a fix commit.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | build, vitest, dev-seed CLI | ✓ | v24.21.0 | — |
| Docker | Supabase stack | ✓ (daemon up at research time) | — | `openvaa-stack-up` starts it |
| Supabase CLI | `supabase test db`, `db reset`, `db:lint:sql`, schema equivalence | ✓ | `/usr/local/bin/supabase` | — |
| `openvaa-stack-up` | stack + `.env` before db/E2E commands | ✓ | `/usr/local/bin/openvaa-stack-up` | — |
| zod | schema | ✓ | 4.6.7 | — |

**Missing dependencies:** none.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | vitest (catalog) for app-shared, dev-seed and frontend scripts; pgTAP via `supabase test db`; Playwright via `tests/scripts/e2e-run.sh` |
| Config file | `packages/app-shared/vitest.config.ts`, `packages/dev-seed/vitest.config.ts` (empty project configs under the root `vitest.config.ts`) |
| Quick run command | `yarn workspace @openvaa/app-shared test:unit` and `yarn workspace @openvaa/dev-seed test:unit` |
| Full suite command | `yarn test:unit`; `cd apps/supabase && supabase test db` (after `openvaa-stack-up`); `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/244-full --no-db-reset --no-watch` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| IO-01 (SC1) | Valid v1 doc for every question type and category type parses; unknown version → `unsupported_version`; wrong marker → `unsupported_format`; uuid reference → `uuid_reference`; `project_id`/`id`/`category_id`/`election_ids` → `forbidden_key`; unknown key → `unknown_key`; no issue carries an English message field | unit | `yarn workspace @openvaa/app-shared test:unit -- questionInterchange` | ❌ Wave 0 |
| IO-01 (SC1) | Per-type preflight: choices required/refused, ≥2, unique ids, ranking non-blank string ids, ranking and multiple-choice bounds | unit | same | ❌ Wave 0 |
| IO-01 (SC1) | Every zod issue code maps to an interchange code (exhaustive switch; type-level) | unit + typecheck | `yarn workspace @openvaa/app-shared typecheck` | ❌ Wave 0 |
| IO-01 (SC2) | `bulk_import` resolves `elections`/`constituencies` on both collections into `election_ids`/`constituency_ids`; refuses non-array, foreign-project uuid, unknown external id, both forms together; `[]` writes `[]`; absent leaves the column; works as service role and project admin | pgTAP | `supabase test db` (file `79-bulk-import-question-scope-links.test.sql`) | ❌ Wave 0 |
| IO-01 (SC2) | `IMPORT_LINK_KEYS` equals the SQL in both directions; `permittedKeys('questions')` admits `elections`/`constituencies`; row with both `_elections` and `elections` refused | unit (SQL-reading) | `yarn workspace @openvaa/dev-seed test:unit -- permittedKeys` | ✅ file exists, cases ❌ |
| IO-01 (SC2) | Fan-out does not overwrite a bare `elections` scope | unit | `yarn workspace @openvaa/dev-seed test:unit -- pipeline` | ✅ file exists, case ❌ |
| IO-01 (SC3) | Round trip doc → table → CSV bytes → table → doc per question type (10) and category type (3), with `infoSections`, `terms`, multiline `info`, 2+ locales, numeric and string choice ids | unit | `yarn workspace @openvaa/app-shared test:unit -- questionInterchangeTable` | ❌ Wave 0 |
| IO-01 (SC3) | Table refusals: missing/unknown/duplicate column, ragged row, unknown kind, cell not allowed for kind, invalid JSON cell, invalid boolean/integer, missing/mixed versions; issues carry `row`/`column` | unit | same | ❌ Wave 0 |
| IO-01 (SC4) | CSV reader: BOM stripped, CRLF/LF/CR, `,` and `;`, quoted multiline, `not_utf8`, `unclosed_quote` codes | unit | `yarn workspace @openvaa/app-shared test:unit -- csv` | ❌ Wave 0 (move from `apps/frontend/scripts/translation-review/csv.test.ts`) |
| IO-01 (SC4) | Translation-review scripts unchanged in behaviour after the move | unit | `yarn workspace @openvaa/frontend test:unit -- translation-review` | ✅ |
| IO-01 (SC4) | `resolveTemplate('./x.json')` on an interchange file returns a template with zero synthetic counts, prefixed rows and doc-internal category refs, unprefixed scope refs; prefix override idempotent | unit | `yarn workspace @openvaa/dev-seed test:unit -- resolve-template` | ✅ file exists, cases ❌ |
| IO-01 (SC4) | dev-seed loads a fixture file into a live project; rows, `draft`, `custom_data`, resolved `election_ids` read back; teardown by prefix | integration (live DB, `describe.skipIf(!SUPABASE_URL)`, required in the `dev-seed-integration` CI job) | `SUPABASE_URL=… yarn workspace @openvaa/dev-seed test:unit -- interchange.integration` | ❌ Wave 0 |
| IO-01 (SC4) | No regression across the suite | E2E | targeted: `--project voter-journey`, `--project perm-2e-asymmetric`, `--project perm-not-located-2e2cg` (question scoping consumers); final: full run | ✅ |

Negative controls (standing rule: a guard counts once seen failing): run the new pgTAP file against the pre-`00029` database (red), the parity test with one key removed from the TS const (red), the fan-out test with suppression removed (red), the round-trip test with the empty-locale canonicalisation removed (red).

### Sampling Rate
- **Per task commit:** the quick unit commands of the touched package(s).
- **Per plan:** `yarn test:unit`, `yarn typecheck`, `yarn lint:check` (includes `assert:migrations-frozen`); for the migration plan `supabase test db` (full, not a subset: a subset run fails 07's witness census, per 242-VERIFICATION), `yarn db:lint:sql`, `yarn db:types` (expect no diff: the signature is unchanged), `yarn check:schema-equivalence`; plus the targeted E2E projects above after the plan's last code commit.
- **Phase gate:** one complete full E2E run (`tests/e2e-runs/244-full`) judged against `242-full` (1028/1028) with summed deltas (expected 0: no E2E spec is added) — or against 243's full run if 243 closes first.

### Wave 0 Gaps
- [ ] `packages/app-shared/src/data/interchange/*.test.ts` — schema, parse, table, mapper
- [ ] `packages/app-shared/src/utils/csv.test.ts` — moved reader/writer cases plus code results
- [ ] `apps/supabase/supabase/tests/database/79-bulk-import-question-scope-links.test.sql`
- [ ] new cases in `packages/dev-seed/tests/template/permittedKeys.test.ts`, `tests/pipeline.test.ts`, `tests/cli/resolve-template.test.ts`
- [ ] `packages/dev-seed/tests/integration/interchange.integration.test.ts` + a fixture JSON covering all 10 types
- Framework install: none

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | — |
| V3 Session Management | no | — |
| V4 Access Control | yes | `bulk_import` stays SECURITY INVOKER: RLS (`project.edit_questions`) decides; scope references checked against the item's project |
| V5 Input Validation | yes | zod strict schema with forbidden keys; SQL re-checks every reference; triggers remain authoritative |
| V6 Cryptography | no | — |
| V12 Files/Resources | yes | CSV decoded with fatal UTF-8; no server-side spreadsheet parsing; size limits are 247's (upload) |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Cross-project reference via a bare uuid in a scope link | Tampering / Elevation | Same-project `EXISTS` check in `bulk_import`; format refuses uuid references |
| File carrying `project_id` to write into another project | Tampering | `forbidden_key`; caller stamps the project (247) |
| Unknown key reaching dynamic SQL | Tampering | Keys are quoted identifiers in `_bulk_upsert_record` (42703, `51-bulk-import-key-quoting.test.sql`); format refuses unknown keys first |
| CSV formula injection on export | Tampering (client) | Out of scope here; 247 (IO-03), invertible encoding |
| Oversized file / pathological CSV | DoS | Linear parser; 247 caps upload size |

## Sources

### Primary (HIGH confidence)
- Repo, read 2026-12-13: `apps/supabase/supabase/schema/103-questions.sql`, `501-bulk-operations.sql`, `505-question-rpcs.sql`, `000-enums.sql`, `400-storage.sql`; `migrations/00027_question_drafts.sql`, `migrations.manifest.json`; `tests/database/53-bulk-import-constituency-links.test.sql`
- `packages/app-shared/` (`package.json`, `src/index.ts`, `src/data/schemas/*`, `customData.type.ts`, `localized.type.ts`, `tsup.config.ts`), `packages/README.md`
- `packages/data/src/objects/questions/base/questionTypes.ts`, `choice.type.ts`, `category/questionCategoryTypes.ts`
- `packages/dev-seed/` (`src/template/permittedKeys.ts`, `linkSentinels.ts`, `types.ts`, `src/pipeline.ts`, `src/writer.ts`, `src/supabaseAdminClient.ts`, `src/cli/resolve-template.ts`, `src/cli/seed.ts`, `src/generators/*`, `tests/template/permittedKeys.test.ts`, `tests/assertKnownRowProps.test.ts`, `tests/integration/default-template.integration.test.ts`, README)
- `apps/frontend/scripts/translation-review/csv.ts` and its tests/callers
- `.planning/workstreams/admin-content/` REQUIREMENTS, ROADMAP, STATE, research/*, phases 240 (AUDIT measurement) and 242 (VERIFICATION)
- Installed zod 4.6.7 behaviour, exercised with `node` in this session

### Secondary (MEDIUM confidence)
- `research/STACK.md`, `ARCHITECTURE.md`, `PITFALLS.md` (2026-12-12) for Excel behaviour and the canonical-JSON proposal

### Tertiary (LOW confidence)
- None relied on.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new dependency; zod version and behaviour verified locally.
- Architecture: HIGH for integration points (read from code), MEDIUM for the format's concrete shape (design choices A1-A8).
- Pitfalls: HIGH — each traced to a cited line of the current tree.

**Research date:** 2026-12-13
**Valid until:** 2027-01-12, or earlier if Phase 243 lands changes to `501-bulk-operations.sql`, `permittedKeys.ts` or the question columns.
