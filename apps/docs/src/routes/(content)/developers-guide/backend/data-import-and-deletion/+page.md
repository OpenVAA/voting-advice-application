# Data import and deletion

The database has two functions for writing and removing many records at once: `bulk_import` and `bulk_delete`, defined in [`501-bulk-operations.sql`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/schema/501-bulk-operations.sql). Both match records by their `external_id`, an identifier you choose for each record, so the same import can be run again to update what it created.

## External ids

The content tables that take part in imports have a nullable `external_id` column. [`500-external-id.sql`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/schema/500-external-id.sql) makes it unique within a project, through a unique index on `(project_id, external_id)` per table, and immutable: once set, a trigger refuses to change it or set it back to null. Signed-in users cannot update it directly; it is not among the columns the `authenticated` role may update (see [Authentication and authorisation](/developers-guide/backend/authentication#row-level-security-and-column-grants)).

## `bulk_import`

`bulk_import(p_data jsonb)` takes an object keyed by collection name, each value an array of records:

```json
{
  "elections": [
    { "external_id": "election-2027", "project_id": "<project id>", "name": { "en": "Parliamentary election" } }
  ],
  "nominations": [
    {
      "external_id": "nom-001",
      "project_id": "<project id>",
      "candidate": { "external_id": "cand-001" },
      "election": { "external_id": "election-2027" },
      "constituency": { "external_id": "const-001" }
    }
  ]
}
```

- **Collections.** `elections`, `constituency_groups`, `constituencies`, `organizations`, `alliances`, `factions`, `candidates`, `question_categories`, `questions`, `nominations` and `app_settings`. They are processed in that order, so a record can refer to records of an earlier collection in the same call. Any other key is an error.
- **Each record** must carry its `external_id` and the `project_id` it belongs to. Its other keys are column names or relationships.
- **Keys the import leaves out.** `id`, `created_at` and `updated_at` are managed by the database and are skipped when a record states them. `entity_type` is skipped on `nominations`, where the column is generated from the entity the nomination names.
- **`entity_type` on questions.** On `questions` and `question_categories` the key is carried: it is the list of entity types whose entities are asked the question, always written as an array, such as `["organization"]`. Null and an empty array address every entity type. The trigger function `validate_entity_type_list()` refuses any other value, naming the table, the row and the member that is not an entity type.
- **An entity's `color`** is checked on `organizations`, `candidates`, `factions` and `alliances` by `validate_entity_color()`: null, or an object of `normal` and `dark`, each a hex colour such as `#2546a8`. An import that carries any other value fails as a whole.
- **Relationships**, such as a nomination's `candidate`, `election` and `constituency` or a question's `category`, are written as `{ "external_id": "…" }` objects. `resolve_external_ref` looks the referenced record up in the same project and fails the call when it does not exist. A plain uuid string is used as it is.
- **Constituency links.** An `elections` record may carry `constituency_groups` and a `constituency_groups` record `constituencies`, each an array of references in the same form as a relationship, every one naming a record of the record's own project. They are not columns: the import takes them off the record and writes the links between an election and its constituency groups and between a group and its constituencies after the `constituencies` collection and before `nominations`, so a nomination in the same call can stand in a constituency of its election. A nomination at a constituency its election is not linked to is refused, whoever writes it, and fails the call. A link that already exists is kept, no link is removed, and a value that is not an array fails the call.
- **Question scope keys.** A `question_categories` or `questions` record may carry `elections` and `constituencies`, each an array of references in the same form as a relationship, every one naming a record of the record's own project. The import resolves them into the record's election and constituency scope, its `election_ids` and `constituency_ids`, before the record is written, keeping the references' order. `[]` means all elections or all constituencies, an absent key leaves the stored scope unchanged, and a value that is not an array, a reference to a record of another project, or a key given together with its id column (`elections` with `election_ids`, `constituencies` with `constituency_ids`) fails the call. On a `constituency_groups` record `constituencies` stays a constituency link, as above.
- **`draft` on questions.** A `question_categories` or `questions` record may carry `draft`, a boolean. `false`, the column's default, is published; `true` hides the row, and on a category every question in it, from everyone without `project.edit_questions` on the project: anonymous readers, candidates and organization editors, and every caller of `get_questions`. The import writes the key as given and leaves the stored status unchanged when the key is absent; a new record without it is published. A new or changed answer to a draft question, or to a question of a draft category, is refused with `OV011`, and stored answers are kept while a question is a draft. See the draft rule in the [Admin App](/developers-guide/admin-app#questions).
- **Limits on answers.** A new or changed answer outside a limit of its question fails the call with `OV025`. See the limits in the [Admin App](/developers-guide/admin-app#questions).
- **Limits on an entity's row.** An import is held to the same size limits of an entity row as every other writer: a record of `organizations`, `candidates`, `factions` or `alliances` over one of them fails the call with `22001` and a message that starts with `entity_too_large:`. See [Row-level security and column grants](/developers-guide/backend/authentication#row-level-security-and-column-grants).
- **AI-written texts of a question.** A `questions` record whose `custom_data.arguments`, `custom_data.infoSections` or `custom_data.terms` holds an item marked as written by AI and not approved (an `ai` member whose `approved` is not `true`) fails the call with `22023`: the published row never holds a draft. Drafts are stored with `save_question_ai_drafts`; see [Review of generated text](/developers-guide/admin-app#review-of-generated-text).
- **Choice ids.** The `choices` of a `singleChoiceOrdinal`, `singleChoiceCategorical` or `multipleChoiceCategorical` question carry unique ids. Ids are compared as JSON values, the way an answer is matched to a choice, so the numbers `1` and `1.0` are the same id and refused together, while the strings `"1"` and `"1.0"` are two. The rule runs when a question is created and when its choices change.
- **Ranking questions.** A `questions` record of `type` `preferenceOrder` carries its `choices`, each `{ "id": "…", "label": { "en": "…" } }`, at least two. Optional `custom_data.minSelections` and `custom_data.maxSelections` set the fewest and the most choices an answer ranks; with neither, an answer must rank every choice. The database refuses a bound that is not a whole number of at least 1, a `minSelections` above the `maxSelections`, or a bound above the number of choices. An answer to the question is an array of its choice ids in rank order, best first, such as `["c", "a", "b"]`: each id once, each one of the question's choices, and as many as the bounds allow. The database refuses any other answer value, and refuses a change to the question's type, choices or bounds that would make a stored answer invalid. So once an answer is stored, a choice cannot be added to a ranking question with neither `minSelections` nor `maxSelections`, because the stored complete ranking would no longer rank every choice; set `custom_data.maxSelections` to the former number of choices in the same update, or delete the stored answers first. The refusal names the first entity whose answer would become invalid. An optional `custom_data.rangeLabels` labels the two ends of the ranked list: `{ "top": { "en": "Most important" }, "bottom": { "en": "Least important" } }`, each a localized string, either one optional. The database does not check it; the app shows a label only when it resolves to non-blank text, in both the Voter App and the Contestant App.
- **Upsert.** A record whose `external_id` already exists in the project is updated; otherwise it is inserted.
- **Result.** The function returns `{ "<collection>": { "created": n, "updated": m }, … }`.

## `bulk_delete`

`bulk_delete(p_data jsonb)` takes the project and one deletion rule per collection:

```json
{
  "project_id": "<project id>",
  "collections": {
    "elections": { "prefix": "import-2027-" },
    "candidates": { "ids": ["<candidate id>"] },
    "nominations": { "external_ids": ["nom-001"] }
  }
}
```

A rule deletes the collection's records in that project whose `external_id` starts with `prefix`, whose `id` is in `ids`, or whose `external_id` is in `external_ids`. Collections are processed in reverse dependency order, nominations first, and the function returns `{ "<collection>": { "deleted": n }, … }`.

## Who may call them

Each call runs in one transaction, so it writes every record or none.

Both functions are executable by the `authenticated` role, but they are `SECURITY INVOKER`: every insert, update and delete still passes the table's row-level security, which admits only callers whose grants carry the table's write permission on the project, such as a project admin. A service-role client bypasses row-level security and is meant for local tooling only.

## Who calls them

- `@openvaa/dev-seed` writes its templates with `bulk_import` and removes them with `bulk_delete`, through a service-role client (see [Seed data (dev-seed)](/developers-guide/development/seed-data)).
- The E2E test harness extends the same client to set up and tear down its data.

The frontend does not call either function directly: the Admin App's imports call `admin_import_questions` and `admin_import_structure`, which call `bulk_import`, and `admin_import_entities` and `admin_import_project`, all described below. The `arguments`, `infoSections` and `terms` of a question are keys of its `custom_data` stored for each locale, each an object of lists keyed by locale (`{ "fi": [...], "sv": [...] }`). The Admin App's question-info and argument-condensation features do not write them directly: a job stores what it generated as drafts with `save_question_ai_drafts`, in the language the job ran in, and the review of generated texts decides on each list of drafts with `resolve_question_ai_drafts`, which publishes an approved list into these keys and refuses with `OV007` when the drafts have changed since the review read them.

## Question import

`admin_import_questions(p_project_id uuid, p_data jsonb, p_versions jsonb)`, defined in [`00037_admin_import_questions.sql`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/migrations/00037_admin_import_questions.sql), writes the Admin App's [question import](/developers-guide/admin-app#import-and-export). It is `SECURITY INVOKER` and executable by the `authenticated` role only.

- **Input.** `p_data` holds `question_categories` and `questions` arrays of `bulk_import` records without a project: a question's `category` is `{ "external_id": "…" }`, and `elections` and `constituencies` are arrays of such references. A record for a row the project has carries only the keys it changes. `p_versions` lists, for every record, the `updated_at` the import read, or `null` for an external id it creates.
- **Refusals,** each before the first write: `42501` when the caller does not hold `project.edit_questions` on the project; `22023` for data of the wrong shape, a record naming `id`, `project_id`, `image`, `created_at`, `updated_at`, `category_id`, `election_ids` or `constituency_ids`, or a record without a version entry; and `OV007` when a row was written since the import read it, or an external id it creates has been taken. The rows are locked before the versions are compared.
- **One write.** Every record is written with the call's project through one `bulk_import` call in the same transaction, so the whole import lands or none of it. A change that would make a stored answer invalid is refused with `OV012` and aborts the call. So does a change of what stored answers mean, or a new wording of an answered question's name or background, without the header `x-openvaa-confirm: answers`, with `OV020`, and one that leaves a published question or category incomplete, with `OV021`. The result is `bulk_import`'s, `{ "question_categories": { "created", "updated" }, "questions": { "created", "updated" } }`.
- **The fits check.** `admin_question_answers_fit(p_project_id uuid, p_questions jsonb)` answers, without writing, whether every stored candidate and organization answer to each submitted question fits its new type, choices and settings, so the import can list an answer it would invalidate before the commit. It answers no row to a caller without `project.edit_questions`.

The file format the import reads is the [question interchange format](/developers-guide/backend/question-interchange-format).

## Structure import

`admin_import_structure(p_project_id uuid, p_data jsonb, p_versions jsonb)`, defined in [`514-structure-rpcs.sql`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/schema/514-structure-rpcs.sql), writes the Admin App's [import of the electoral structure](/developers-guide/admin-app#electoral-structure). It is `SECURITY INVOKER` and executable by the `authenticated` role only.

- **Input.** `p_data` holds `elections`, `constituency_groups` and `constituencies` arrays of `bulk_import` records without a project. The `constituency_groups` of an election and the `constituencies` of a group are the row's whole list: unlike in `bulk_import`, a link that a given list does not name is removed. The Admin App sends a list that still names every stored link, unless the admin chose to remove the ones the file leaves out. A constituency's `parent` may name one anywhere in the import. `p_versions` is as in the question import.
- **Refusals.** `42501` without `project.edit_structure` on the project; `22023` and `OV007` as in the question import; `OV014` when a constituency would become part of itself; and `OV015` when stored nominations contradict the change, with their number and up to 50 of their ids in the error's detail. Every refusal undoes the whole import.

## Entity and project import

`admin_import_entities(p_project_id uuid, p_data jsonb, p_versions jsonb)` and `admin_import_project`, which takes the same arguments, are defined in [`517-admin-entity-import-rpcs.sql`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/schema/517-admin-entity-import-rpcs.sql) and write the Admin App's [import of entities](/developers-guide/admin-app#importing-and-exporting-entities) and of a [project file](/developers-guide/admin-app#project-file). Both are `SECURITY INVOKER` and executable by the `authenticated` role only.

- **Input.** `p_data` holds `organizations`, `alliances`, `factions` and `candidates` arrays of records that may carry `nominations`, `answers` keyed by the questions' external ids, and an `invitation`. `p_versions` is as in the question import. `admin_import_project` also takes the collections of the structure and question imports and writes the three parts in that order.
- **Answer.** The numbers of entities created and updated, of nominations written and of addresses invited, and the registration codes, which are stored only as hashes. Nothing is mailed.
- **Refusals.** `42501` without `project.edit_entities` on the project, `22023` and `OV007` as in the question import, and whatever the functions for one entity, nomination or invitation refuse. Every refusal undoes the whole import. Both functions have a `statement_timeout` of 50 seconds of their own.

An entity created without an external id gets a generated one, so that every entity can be exported and imported.
