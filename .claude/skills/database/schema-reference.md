# Schema Reference

Column listing for the OpenVAA Supabase schema. The applied `public` schema holds 25 tables and the `private` schema 26 (measured 2026-12-29, `select table_schema, count(*) from information_schema.tables where table_schema in ('public','private') and table_type = 'BASE TABLE' group by 1`; the schema files hold 51 `CREATE TABLE` statements, 25 in `public` and 26 in `private`). 23 of the `public` tables are listed below, `admin_jobs` and `feedback` are not; twenty of the `private` ones, `account_limits`, `plans`, `project_entitlements`, `project_extras`, `project_usage`, `account_invitations`, `suspensions`, `user_removals`, `account_set_ups`, `mail_counts`, `program_access`, `program_access_projects`, `program_previews`, `deployment_settings`, `admin_contact_opt_ins`, `access_throttle`, `identity_registrations`, `identity_match_values`, `upload_slots` and `question_ai_drafts`, are listed, and the other six, `identity_identifiers`, `limit_notices`, `mailings`, `mailing_recipients`, `mail_allowance_takes` and `project_templates`, are described with the functions that use them. The test-only `private.invitation_link_witness`, which no schema file creates, is listed after them. Source: `apps/supabase/supabase/schema/` (73 SQL files, `ls apps/supabase/supabase/schema | wc -l`).

## Table Reference

### Multi-tenancy

**accounts** (100-tenancy.sql)

- id: uuid PK DEFAULT gen_random_uuid()
- name: text NOT NULL
- created_at: timestamptz NOT NULL DEFAULT now()
- updated_at: timestamptz NOT NULL DEFAULT now()

**projects** (100-tenancy.sql)

- id: uuid PK DEFAULT gen_random_uuid()
- account_id: uuid NOT NULL FK accounts(id) ON DELETE CASCADE
- name: text NOT NULL
- default_locale: text NOT NULL DEFAULT 'en'
- created_at: timestamptz NOT NULL DEFAULT now()
- updated_at: timestamptz NOT NULL DEFAULT now()
- status: public.project_status NOT NULL DEFAULT 'active' -- the lifecycle state, which an admin of the project's account or a global admin sets through `set_project_status`: `active`, `suspended` or `archived` (enum `project_status`, 000-enums.sql). Separate from `open_for_voters`. Outside both the UPDATE and the INSERT column grant of `authenticated`, so no table write by an API role sets it (09-column-restrictions.test.sql)
- locales: text[] NULL -- the locales the project offers, out of those the application supports; NULL stores no subset and every supported locale is offered. `projects_locales_check` asks `private.project_locales_valid(locales, default_locale)`: a stored list has at least one entry, no NULL entry and no repeat, every entry matches `^[a-z]{2,3}(-[A-Z]{2})?$`, and `default_locale` is one of them. Only the shape of a code is checked; whether the application supports it is decided outside the database. Outside both the UPDATE and the INSERT column grant of `authenticated` (09-column-restrictions.test.sql), so after a project's creation its only writer is `set_project_locales`, which writes it with `default_locale` and records a `project.locales` audit row (96-project-locales.test.sql)
- features: text[] NULL -- the project's enabled feature keywords; NULL follows `deployment_settings.default_features`. `projects_features_check` asks `features IS NULL OR private.feature_keywords_valid(features)`: no NULL entry, no repeat, every entry matches `^[a-z][a-z0-9_-]{0,31}$` (the empty list is valid); a malformed list is `23514`. Only the shape of a keyword is checked, so a new keyword needs no schema change. Outside both the UPDATE and the INSERT column grant of `authenticated`, whose INSERT on `projects` names `id`, `account_id`, `name`, `default_locale` and `open_for_voters` alone (93-project-features.test.sql)
- getting_started_done: text[] NOT NULL DEFAULT '{}' -- the steps of the Admin App's list of getting started that are marked as done rather than read off the project's rows: those an admin marks by hand, and the marks `languages` and `registration` that saving those steps makes (`MarkedStep`, `gettingStarted.ts`). `projects_getting_started_done_check` asks at most 32 entries and `private.feature_keywords_valid(getting_started_done)`. Outside the column grants of `authenticated`: written by `mark_getting_started_step` alone (99zq-project-step-marks.test.sql)

**project_domains** (306-project-domains.sql)

- host: text PK, CHECK (`project_domains_host_shape_check`): at most 253 characters, lower-case labels joined by dots, no port, no trailing dot
- project_id: uuid NOT NULL FK projects(id) ON DELETE CASCADE
- kind: public.project_domain_kind NOT NULL -- `subdomain` (one label under `deployment_settings.tenant_zone`) or `custom` (any other host)
- is_primary: boolean NOT NULL DEFAULT false -- a project that has any host has exactly one primary: at most one by the partial unique index `project_domains_one_primary_key (project_id) WHERE is_primary`, at least one by the triggers
- verified_at: timestamptz -- set to now() on insert for a subdomain host and to NULL for a custom host, whatever the statement said; in no column grant
- created_at, updated_at: timestamptz NOT NULL DEFAULT now()
- Index `idx_project_domains_project_id (project_id)`
- Trigger `validate_project_domain` (BEFORE INSERT OR UPDATE, `public.validate_project_domain()`, SECURITY DEFINER): for a subdomain host that is inserted or whose host or kind changes, `OV103` while `tenant_zone` is NULL, `OV101` when the host is not exactly one lower-case DNS label (at most 63 characters), a dot and the zone, `OV102` when the label is `www`, `admin`, `auth`, `api`, `origin` or `mail`, or one of `deployment_settings.reserved_subdomains`. A project's first host is forced primary; a host written as primary demotes the current primary first (told apart from a client's demotion by `pg_trigger_depth()`); a direct change of `is_primary` from true to false is `OV104`, and so is moving the primary host to another project while its project has other hosts
- Trigger `enforce_project_domain_primary` (BEFORE DELETE, `public.enforce_project_domain_primary()`, SECURITY DEFINER): `OV104` for the delete of a primary host while the project has another; passes when the project row is gone, so a project's or an account's cascade is never refused. Delete a project's other hosts before its primary
- RLS enabled, four policies, each `TO authenticated`, and **no anon policy**: `authenticated_select_project_domains` (`project.edit_project_settings` on the project), `admin_insert_project_domains` (`kind = 'subdomain'` and `account.manage_projects` on the project's account), `admin_update_project_domains`, `admin_delete_project_domains` (the same account term)
- Privileges: REVOKE ALL from public, anon, authenticated, service_role, then `authenticated` SELECT, DELETE, INSERT `(host, project_id, kind, is_primary)`, UPDATE `(is_primary)`; `service_role` SELECT only; `anon` nothing, so its read raises 42501. A custom host is written, and any host verified, by the owner alone
- Other codes: `23505` a host that is taken, `23514` the host shape, `42501` a refused insert
- No adapter reads the table yet; `scripts/assert-project-scoped-queries.mjs` needs a disposition for it when one does

### Elections

**elections** (101-elections.sql)

- id: uuid PK DEFAULT gen_random_uuid()
- project_id: uuid NOT NULL FK projects(id) ON DELETE CASCADE
- name: jsonb, short_name: jsonb, info: jsonb, color: jsonb, image: jsonb
- sort_order: integer, subtype: text, custom_data: jsonb
- created_at: timestamptz NOT NULL DEFAULT now(), updated_at: timestamptz NOT NULL DEFAULT now()
- election_date: date, election_start_date: date
- nomination_shape: public.nomination_shape NOT NULL DEFAULT 'organization_list_and_independents' — which entity types the election admits as nominees. Four members: organization_only / candidate_only / organization_list / organization_list_and_independents. `public.nomination_shape_rule` (011) is the one statement in SQL of what each admits, and the triggers `validate_nomination` and `nominations_parent_required` enforce it on every write of a nomination; changing an election's nomination shape re-checks nothing. The frontend adapter maps the column to `ElectionData.nominationShape`. A value that is not a member of the type is rejected by PostgreSQL. `subtype` on the same table is a DIFFERENT axis and is not this.
- multiple_rounds: boolean DEFAULT false, current_round: integer DEFAULT 1
- external_id: text (015)

**constituency_groups** (101-elections.sql)

- id: uuid PK DEFAULT gen_random_uuid()
- project_id: uuid NOT NULL FK projects(id) ON DELETE CASCADE
- name: jsonb, short_name: jsonb, info: jsonb, color: jsonb, image: jsonb
- sort_order: integer, subtype: text, custom_data: jsonb
- created_at: timestamptz NOT NULL DEFAULT now(), updated_at: timestamptz NOT NULL DEFAULT now()
- external_id: text (015)

**constituencies** (101-elections.sql)

- id: uuid PK DEFAULT gen_random_uuid()
- project_id: uuid NOT NULL FK projects(id) ON DELETE CASCADE
- name: jsonb, short_name: jsonb, info: jsonb, color: jsonb, image: jsonb
- sort_order: integer, subtype: text, custom_data: jsonb
- created_at: timestamptz NOT NULL DEFAULT now(), updated_at: timestamptz NOT NULL DEFAULT now()
- keywords: jsonb
- parent_id: uuid FK constituencies(id) ON DELETE SET NULL
- external_id: text (015)

**constituency_group_constituencies** (101-elections.sql) -- join table

- constituency_group_id: uuid NOT NULL FK constituency_groups(id) ON DELETE CASCADE
- constituency_id: uuid NOT NULL FK constituencies(id) ON DELETE CASCADE
- PRIMARY KEY (constituency_group_id, constituency_id)

**election_constituency_groups** (101-elections.sql) -- join table

- election_id: uuid NOT NULL FK elections(id) ON DELETE CASCADE
- constituency_group_id: uuid NOT NULL FK constituency_groups(id) ON DELETE CASCADE
- PRIMARY KEY (election_id, constituency_group_id)

### Entities

**organizations** (102-entities.sql)

- id: uuid PK DEFAULT gen_random_uuid()
- project_id: uuid NOT NULL FK projects(id) ON DELETE CASCADE
- name: jsonb, short_name: jsonb, info: jsonb, color: jsonb, image: jsonb
- sort_order: integer, subtype: text, custom_data: jsonb
- confirmed: boolean NOT NULL DEFAULT false
- **Frozen once confirmed, on all four entity tables:** the name columns and `short_name`. The trigger
- is_test: boolean NOT NULL DEFAULT false (00128): a test party made by `admin_add_test_contestants`. Set only there and never changed (`enforce_test_mark`, 42501). A test row is public nowhere: `private.entity_has_confirmed_nomination` skips test nominations
  `enforce_entity_immutability` is registered per table with the columns it protects: `name` and
  `short_name` here and on `factions` and `alliances`, and `first_name`, `last_name` and `short_name` on
  `candidates`. A change to one of them on a row that was already confirmed, by the `authenticated` role,
  needs `entity.edit_immutable` on the entity; a change to `confirmed` needs `entity.confirm`.
- **`color` is validated on all four entity tables** by the trigger `validate_entity_color`: SQL null, or a
  JSON object whose only members are `normal` and `dark`, each absent, a JSON null or `#` followed by
  exactly three or six hexadecimal digits. Every writer is bound, the service role and `bulk_import`
  included. The `color` columns of the other content tables are not validated.
- created_at: timestamptz NOT NULL DEFAULT now(), updated_at: timestamptz NOT NULL DEFAULT now()
- answers: jsonb DEFAULT '{}'::jsonb
- external_id: text NOT NULL, default `organization-` and 12 random characters (500)

**candidates** (102-entities.sql)

- id: uuid PK DEFAULT gen_random_uuid()
- project_id: uuid NOT NULL FK projects(id) ON DELETE CASCADE
- first_name: text NOT NULL, last_name: text NOT NULL
- short_name: jsonb, info: jsonb, color: jsonb, image: jsonb
- sort_order: integer, subtype: text, custom_data: jsonb
- confirmed: boolean NOT NULL DEFAULT false
- created_at: timestamptz NOT NULL DEFAULT now(), updated_at: timestamptz NOT NULL DEFAULT now()
- answers: jsonb DEFAULT '{}'::jsonb
- external_id: text NOT NULL, default `candidate-` and 12 random characters (500)
- No entity table carries a terms-of-use column. Acceptance is a row of `terms_of_use_acceptances` (see Auth), per user and project.
- is_test: boolean NOT NULL DEFAULT false (00128): a test candidate, as on organizations

**factions** (102-entities.sql)

- id: uuid PK DEFAULT gen_random_uuid()
- project_id: uuid NOT NULL FK projects(id) ON DELETE CASCADE
- organization_id: uuid NOT NULL FK organizations(id) ON DELETE CASCADE
- name: jsonb, short_name: jsonb, info: jsonb, color: jsonb, image: jsonb
- sort_order: integer, subtype: text, custom_data: jsonb
- confirmed: boolean NOT NULL DEFAULT false
- created_at: timestamptz NOT NULL DEFAULT now(), updated_at: timestamptz NOT NULL DEFAULT now()
- external_id: text NOT NULL, default `faction-` and 12 random characters (500)

**alliances** (102-entities.sql)

- id: uuid PK DEFAULT gen_random_uuid()
- project_id: uuid NOT NULL FK projects(id) ON DELETE CASCADE
- name: jsonb, short_name: jsonb, info: jsonb, color: jsonb, image: jsonb
- sort_order: integer, subtype: text, custom_data: jsonb
- confirmed: boolean NOT NULL DEFAULT false
- created_at: timestamptz NOT NULL DEFAULT now(), updated_at: timestamptz NOT NULL DEFAULT now()
- external_id: text NOT NULL, default `alliance-` and 12 random characters (500)

### Questions

**question_categories** (103-questions.sql)

- id: uuid PK DEFAULT gen_random_uuid()
- project_id: uuid NOT NULL FK projects(id) ON DELETE CASCADE
- name: jsonb, short_name: jsonb, info: jsonb, color: jsonb, image: jsonb
- sort_order: double precision, finite (CHECK question_categories_sort_order_finite) (00036), subtype: text, custom_data: jsonb
- created_at: timestamptz NOT NULL DEFAULT now(), updated_at: timestamptz NOT NULL DEFAULT now()
- category_type: category_type NOT NULL DEFAULT 'opinion' (`info` or `opinion`)
- election_ids: jsonb, election_rounds: jsonb, constituency_ids: jsonb, entity_type: jsonb
- external_id: text (015)
- draft: boolean NOT NULL DEFAULT false (00033) -- last column; a draft category, and every question in it, is hidden from everyone without `project.edit_questions`

**questions** (103-questions.sql)

- id: uuid PK DEFAULT gen_random_uuid()
- project_id: uuid NOT NULL FK projects(id) ON DELETE CASCADE
- name: jsonb, short_name: jsonb, info: jsonb, color: jsonb, image: jsonb
- sort_order: double precision (orders the question within its category), finite (CHECK questions_sort_order_finite) (00036), subtype: text, custom_data: jsonb
- created_at: timestamptz NOT NULL DEFAULT now(), updated_at: timestamptz NOT NULL DEFAULT now()
- type: question_type NOT NULL
- category_id: uuid NOT NULL FK question_categories(id)
- choices: jsonb, settings: jsonb
- election_ids: jsonb, election_rounds: jsonb, constituency_ids: jsonb, entity_type: jsonb
- allow_open: boolean DEFAULT true, required: boolean DEFAULT true
- external_id: text (015)
- draft: boolean NOT NULL DEFAULT false (00033) -- last column; a draft question is hidden from everyone without `project.edit_questions` and takes no answers (OV011); answers already stored stay on the entity rows, which voters read whole

`draft` is an editorial state, not a publication column: the anon read policies require it false (and, for
a question, its category's `draft` false, through `private.question_hidden_as_draft`); the authenticated
read policies require the same under the `project.read_structure` / open-project disjunction, or admit any
row to a holder of `project.edit_questions`. `get_questions` excludes draft categories, draft questions
and every question of a draft category for every caller, an administrator included. Every writer that
omits the key, `bulk_import` included, stores false.

A question's `category_id` must name a category of the same project, and a category that holds questions
cannot move to another project (`validate_question_category_project`, 23514, every writer, 00034). The
version of a row of these and of the seven other content tables an admin edits is its `updated_at`: an UPDATE that names it must name the stored
one (`enforce_row_version`, OV007; 22023 for NULL); a writer that does not name it is not checked. A
writer sends the exact string its read returned, never through a JavaScript `Date` (microseconds vs
milliseconds).

**Question order.** A category's `sort_order` orders it among the project's categories, and a
question's `sort_order` orders it within its category only; `get_questions` returns the questions in
their category's order first. Both order keys are `double precision` (00036), and every other table's
`sort_order` stays `integer`. A new key is the midpoint of its neighbours' keys, `first − 1` before the
first row, `last + 1` after the last, and `0` in an empty list; when a gap is exhausted, that one list
is re-keyed `0 … n − 1`. The writers compute keys with `@openvaa/app-shared`'s `orderKeys`
(`orderKeyBetween`, `orderKeyMoves`, `evenOrderKeys`); the database does no key arithmetic.
`admin_reorder_questions(p_project_id, p_order, p_order_keys, p_moved)` takes the whole arrangement, the new order keys
of the rows that move and the questions that change category, and writes only those rows; it never names `updated_at`, so the version guard
does not apply and a moved row gets a new version, while an edit page open on an unmoved question keeps
its version and saves without OV007.

`custom_data` keeps a number question's value range in `min` and `max`, and the bounds on how many
choices a multiple-choice or ranking (`preferenceOrder`) question selects or ranks in `minSelections` and
`maxSelections`. For a ranking question `validate_question_choices` refuses bounds that are not absent,
null or whole numbers with 1 <= minSelections <= maxSelections <= the number of choices, and choice ids
that are not unique non-blank strings. For a multiple-choice (`multipleChoiceCategorical`) question it
refuses a minSelections that is not a whole number of at least 0, a maxSelections that is not a whole
number of at least 1, or minSelections above maxSelections, with no ceiling at the number of choices;
checked on insert, on a change of type and on a change of either bound. A bound edit of either type that
would make a stored answer invalid is refused with OV012 (`validate_question_type_change`); a stored
multiple-choice answer counts only when it fitted the old bounds, since answers are not bound-checked at
write time.

`entity_type` on `question_categories` and `questions` is a filter list, validated by the trigger
`validate_entity_type_list`: SQL null or an empty JSON array addresses every entity type, and any other
value must be a JSON array whose every member is a string naming a value of the `entity_type` enum. A
bare string, a JSON null and an unknown member are refused for every writer. `bulk_import` carries the key
on these two tables.

### Nominations

**nominations** (104-nominations.sql)

- id: uuid PK DEFAULT gen_random_uuid()
- project_id: uuid NOT NULL FK projects(id) ON DELETE CASCADE
- name: jsonb, short_name: jsonb, info: jsonb, color: jsonb, image: jsonb
- sort_order: integer, subtype: text, custom_data: jsonb
- created_at: timestamptz NOT NULL DEFAULT now(), updated_at: timestamptz NOT NULL DEFAULT now()
- candidate_id: uuid FK candidates(id) ON DELETE CASCADE
- organization_id: uuid FK organizations(id) ON DELETE CASCADE
- faction_id: uuid FK factions(id) ON DELETE CASCADE
- alliance_id: uuid FK alliances(id) ON DELETE CASCADE
- entity_type: entity_type NOT NULL GENERATED ALWAYS AS (CASE WHEN candidate_id...) STORED -- `bulk_import` skips the key on this table
- election_id: uuid NOT NULL FK elections(id) ON DELETE CASCADE
- constituency_id: uuid NOT NULL FK constituencies(id) ON DELETE CASCADE
- election_round: integer DEFAULT 1, election_symbol: text
- parent_nomination_id: uuid FK nominations(id) ON DELETE NO ACTION -- a delete, or a move, of a nomination is refused (23503) while a nomination is listed under it; `set_entity_nominations` asks `private.nominations_listed_under` first and refuses with OV005, so the key fires only for another writer
- confirmed: boolean NOT NULL DEFAULT false
- created_by: uuid FK auth.users(id) ON DELETE SET NULL DEFAULT auth.uid() -- the user who created the row, which the cap on unconfirmed parent nominations counts
- custom_data key `requestedParentOrganization`: the typed name of a parent that is not in the system (a party for a candidate, an alliance for an organization); a row that carries it cannot be confirmed
- CHECK (num_nonnulls(candidate_id, organization_id, faction_id, alliance_id) = 1)
- CONSTRAINT nominations_entity_parent_contest_key UNIQUE NULLS NOT DISTINCT (the four entity FKs, parent_nomination_id, election_id, constituency_id, election_round)
- external_id: text (015)
- is_test: boolean NOT NULL DEFAULT false (00128): copied from the nominated candidate or organization by the trigger `set_nomination_test_mark`, which refuses (`OV029`) a parent nomination of the other mark. `get_nominations` returns test nominations only while the project is not open to everybody (`project_open_without_preview`); limits, answer counts and the official-list comparison leave them out

### Auth

**grants** (300-auth-tables.sql)

- id: uuid PK DEFAULT gen_random_uuid()
- user_id: uuid NOT NULL FK auth.users(id) ON DELETE CASCADE
- scope: grant_scope_type NOT NULL (values: 'global', 'account', 'project', 'entity')
- target_type: entity_type (NOT NULL exactly when scope = 'entity'; NULL otherwise)
- target_id: uuid (NULL exactly when scope = 'global')
- role: grant_role_type NOT NULL (values: 'admin', 'editor')
- created_at: timestamptz NOT NULL DEFAULT now()
- CONSTRAINT grants_user_scope_target_role_key
  **UNIQUE NULLS NOT DISTINCT** (user_id, scope, target_type, target_id, role)
  -- the NULLS clause is load-bearing and not decoration: three of the four scopes carry a NULL in the
  key, and a plain UNIQUE enforces NOTHING on them. Asserted by name and in both directions in
  `26-uniqueness-keys.test.sql`.
- CONSTRAINT grants_entity_scope_target_type_check
  CHECK ((target_type IS NOT NULL) = (scope = 'entity'))
- CONSTRAINT grants_target_id_scope_check
  CHECK ((target_id IS NULL) = (scope = 'global'))
- UNIQUE INDEX idx_grants_one_candidate_editor ON (target_id)
  WHERE scope = 'entity' AND target_type = 'candidate' AND role = 'editor'
  -- one editor per candidate, because a candidate-scope user IS the candidate. Organizations admit
  several editors, and an `admin`-role entity grant is outside the index. A second user's editor grant
  on a candidate is refused naming this index. An exact duplicate of a candidate's editor grant
  violates both this index and `grants_user_scope_target_role_key`, and PostgreSQL names whichever it
  probes first (index OID order, which a rebuild changes), so `claim_invitations` names the grant
  key as its `ON CONFLICT ... DO NOTHING` target and never reads the constraint name to tell a
  duplicate from a refusal; `identity_entity_find_or_create` inserts its grant on an entity it has
  just created, so no grant can already exist
  (`52-grant-conflict-index-order.test.sql` rebuilds the key to reverse the order).
- **The grant is the only link from an auth user to an entity.** No entity table carries an auth user
  id column; "which entities are mine" is answered from the caller's `(entity, <type>, <id>, editor)`
  rows here, through `private.caller_entity_ids` (see Utility Functions). One user may hold several in
  one project, and `get_user_entities` lists every one of them.

**terms_of_use_acceptances** (304-terms-of-use-acceptances.sql)

- user_id: uuid NOT NULL DEFAULT auth.uid() FK auth.users(id) ON DELETE CASCADE
- project_id: uuid NOT NULL FK projects(id) ON DELETE CASCADE
- accepted_at: timestamptz NOT NULL DEFAULT now()
- PRIMARY KEY (user_id, project_id)
- INDEX idx_terms_of_use_acceptances_project_id ON (project_id)
- One row says that one user has accepted the terms of use of one project. The row's presence is the
  acceptance: there is no boolean and no version, and an acceptance for one project is not an acceptance
  for another. The row goes with its user and with its project, by the two cascades.
- RLS enabled, two policies, both `TO authenticated` and keyed on `user_id = (SELECT auth.uid())`:
  `authenticated_select_terms_of_use_acceptances` and `authenticated_insert_terms_of_use_acceptances`. No
  UPDATE or DELETE policy.
- Privileges: REVOKE ALL from anon, authenticated, public; GRANT SELECT to authenticated; GRANT INSERT
  (project_id) to authenticated. `anon` holds nothing. A caller states the project only: the database
  supplies `user_id` and `accepted_at`, and an insert naming either is refused with `42501`. A write is
  an ignore-duplicates upsert (`ON CONFLICT DO NOTHING`); the `DO UPDATE` form needs the UPDATE
  privilege, which `authenticated` does not hold.
- **The one table outside the grant model.** Only `private.terms_of_use_accepted(p_project_id)` reads it, for the
  trigger `enforce_terms_of_use_accepted` (OV026) on the entity tables and nominations, for
  `request_entity_name_change` and for `storage_path_can`. See `rls-policy-map.md` § _The one table outside the
  grant model_ for the linter exemption and the pgTAP census of its readers.

**invitations** (305-invitations.sql)

One row promises ONE grant, in the four columns of `grants` and with their types, to whoever proves an
email address or a code. It is not a content table: no `name`, no `external_id`, no `updated_at`, no
`bulk_import` entry.

- id: uuid PK DEFAULT gen_random_uuid()
- project_id: uuid NOT NULL FK projects(id) ON DELETE CASCADE
- scope: grant_scope_type NOT NULL, target_type: entity_type, target_id: uuid (NO foreign key, as on
  `grants`), role: grant_role_type NOT NULL -- the promised grant
- email: text -- the invited address, trimmed and lower-cased by the insert trigger; NULL on a code row
- code_hash: text -- lower-case hex sha256 of the normalised code; NULL on an email row
- pending_email: text, pending_email_at: timestamptz -- on a code row, the address a link request bound
  to the code and when
- expires_at: timestamptz -- on a code row 30 days from its creation by default and at most 180; NULL, no expiry, only on an email row
- created_by: uuid DEFAULT auth.uid() FK auth.users(id) ON DELETE SET NULL
- created_at: timestamptz NOT NULL DEFAULT now()
- claimed_by: uuid FK auth.users(id) ON DELETE SET NULL
- claimed_at: timestamptz -- **"claimed" is `claimed_at IS NOT NULL`**, never `claimed_by`: both user
  columns go to NULL with their user, so deleting the claimant cannot reopen a claimed row
- Ten CHECK constraints:
  - `invitations_entity_scope_target_type_check` -- `(target_type IS NOT NULL) = (scope = 'entity')`
  - `invitations_target_id_scope_check` -- `(target_id IS NULL) = (scope = 'global')`
  - `invitations_scope_check` -- scope is `project` or `entity`; binds the service role too
  - `invitations_project_target_check` -- a project-scope promise names its own project
  - `invitations_role_confers_check` -- `grant_role_permissions(scope, role, target_type)` is not
    empty, so a shape that confers nothing (entity-scope admin) is refused for every role
  - `invitations_binding_check` -- exactly one of `email` and `code_hash`
  - `invitations_email_normalised_check` -- `email = lower(btrim(email))` and not empty
  - `invitations_code_hash_format_check` -- 64 lower-case hex characters
  - `invitations_pending_email_check` -- a pending address only on a code row, in the same normal form
  - `invitations_claimed_by_needs_claimed_at_check` -- `claimed_by` set implies `claimed_at` set
- Two UNIQUE indexes, which are the duplicate rule:
  - `invitations_email_target_key` ON (project_id, email, scope, target_type, target_id) **NULLS NOT
    DISTINCT** WHERE email IS NOT NULL AND claimed_at IS NULL -- one address is promised one target
    once while that promise is open, whatever the role; a claimed row (a deleted claimant's included)
    admits a new invitation for its address and target, so a project editor is promoted by a project
    admin invitation. NULLS NOT DISTINCT because `target_type` is NULL on a project-scope row
  - `invitations_code_hash_key` ON (project_id, code_hash) WHERE code_hash IS NOT NULL -- a code is
    looked up without a target, so within a project it names one row; it covers claimed rows too, so a
    used code is never issued again
- Triggers: `prepare_invitation` (BEFORE INSERT, SECURITY INVOKER) normalises `email` and, for a row
  with neither an address nor a hash, generates a code, stores its hash and puts the code into the
  transaction-local setting `openvaa.generated_invitation_code`; `cleanup_access_throttle`
  (AFTER DELETE) deletes the row's throttle keys. On the four entity tables,
  `cleanup_grants_on_delete` (AFTER DELETE, SECURITY DEFINER, `300-auth-tables.sql`) deletes the
  entity's grants and the invitations whose target is the deleted entity, claimed ones included.
- RLS enabled, three policies, each `TO authenticated`: `admin_select_invitations`,
  `admin_insert_invitations`, `admin_delete_invitations`. No UPDATE policy. See `rls-policy-map.md`
  § _Invitations: the authority map_.
- Column privileges of `authenticated`: SELECT on `id, project_id, scope, target_type, target_id,
  role, email, expires_at, created_by, created_at, claimed_by, claimed_at` (so `SELECT *` is refused:
  `code_hash`, `pending_email` and `pending_email_at` are not selectable); INSERT on `project_id,
  scope, target_type, target_id, role, email, expires_at`; DELETE; **no UPDATE**. `anon` holds
  nothing. `service_role` keeps its default table privileges and bypasses the policies; the CHECK
  constraints are what bind it.

### Settings

**app_settings** (106-app-settings.sql)

- id: uuid PK DEFAULT gen_random_uuid()
- project_id: uuid NOT NULL UNIQUE FK projects(id)
- settings: jsonb NOT NULL DEFAULT '{}'::jsonb
- created_at: timestamptz NOT NULL DEFAULT now()
- updated_at: timestamptz NOT NULL DEFAULT now()
- external_id: text (015)
- **Keys of `settings` the database reads:** `access.contestantEditing`, `access.contestantApp` and
  `contestantApp.servedEntityTypes`.
  - `access.contestantEditing` is `'open'` (the default), `'nominationsLocked'` or `'locked'`, read by
    `private.project_contestant_editing(project_id)`: the stored word when it is one of the three as a
    JSON string, `'open'` for no row, no key and any other value, `'locked'` for an id that names no
    project and for a project whose `status` is not `active`. The four `entity_*` nomination policies ask `= 'open'`, the four `entity_update_own_*`
    policies `<> 'locked'`; `set_entity_nominations` refuses a caller without `project.edit_nominations`
    on the project under anything but `'open'` (OV006 `... nominations are locked in this project` under
    `'nominationsLocked'`, OV002 `... editing is locked in this project` under `'locked'`),
    `upsert_answers` a caller without `project.edit_entities` under `'locked'` (OV002
    `upsert_answers: answers are locked in this project`), `storage_path_can`
    an entity-scope write under `'locked'` (reading the key through the invoker helper `private.contestant_editing_in`), and
    `private.registration_mode_allowed_in` allows no registration under `'locked'`. No project-scope
    policy reads it. `projects` carries no lock column.
  - `access.contestantApp`: the JSON boolean `false` closes the Contestant App
    (`private.project_contestant_app_closed`; a missing project and a project whose `status` is not
    `active` read closed), and then
    `private.invitation_mode_allowed` refuses every entity-scope invitation (a project-scope one is
    still allowed) and `identity_provider_entity_types`
    answers no type.
  - `contestantApp.servedEntityTypes` is the registration-mode matrix (`registration_mode_allowed_in`).
  The row is written under `project.edit_app_settings`, which project editors hold. Every other key is
  read by the frontend alone; `get_public_app_settings` answers eight settings values and the ten
  branding members of `customization` (`theme`, `font`, `favicon`, `publisherLogo`, `publisherName`, and
  the four poster images `poster`, `contestantPoster`, `adminPoster`, `shareImage`, and the
  `partnerLogos`) as stored, for the
  frontend's own reading and the analytics relay's. A branding member is answered as stored when it is an object (the
  partner logos when they are an array; those and the six images also when it is a JSON null) and as `"invalid"` otherwise, and no other member of either column is
  reachable (translation overrides and the FAQ stay private);
  `38-get-public-app-settings.test.sql` pins the key set.
  `customization.pages` holds the heroes of the voter app's content pages (stored shape
  `StoredContentPagesSchema` in `storedContentPages.schema.ts`; the database checks the shape on write, and the
  frontend also checks the rules that are code, such as a video's captions); it is not answered by
  `get_public_app_settings`.

### Infrastructure

**admin_audit_log** (110-admin-audit-log.sql)

- id: bigint GENERATED ALWAYS AS IDENTITY PK
- project_id: uuid FK -> projects ON DELETE CASCADE; NULL on an account's row and on a deployment row
- actor_id: uuid FK -> auth.users ON DELETE SET NULL (the user who acted; null when the service role or the owner wrote, and once the account is deleted, so the history stays)
- entity_type: entity_type; entity_id: uuid, no FK (the history outlives a detach and the entity). Both set on an entity row, both NULL on every other row
- action: text NOT NULL. Two CHECKs. `admin_audit_log_action_check` (`action IN (...) OR entity_id IS NULL`, a table constraint whose 24-name list `apps/frontend/src/lib/admin/contestants/labels.test.ts` reads and compares with `CONTESTANT_AUDIT_ACTIONS`) binds an entity row to the contestant actions: `entity.update`, `entity.confirm`, `entity.unconfirm`, `entity.image`, `address.change`, `link.send`, `link.copy`, `invitation.reissue`, `invitation.address`, `invitation.create`, `editor.detach`, `identifier.reveal`, `answers.write`, `profile.write` and `nominations.write`, which the contestant writers `upsert_answers`, `update_entity_properties` and `set_entity_nominations` record for a caller who is not the entity's own editor (an administrator acting as the contestant); and the nomination review actions `admin_nomination_actions` records: `nomination.confirm`, `nomination.unconfirm`, `nomination.symbol`, `nomination.parent`, `nomination.merge`, `nomination.delete`, `entity.create` and `name.reject`; `entity.delete` (see phase 283) and `mail.send` (see phase 290) <!-- skill-link-allow: nomination.merge -->. `admin_audit_log_scope_action_check` (`entity_id IS NOT NULL OR action IN (...)`) admits on a row without an entity only `grant.claim`, `grant.revoke`, `grant.assign`, `invitation.insert`, `invitation.delete`, `project.create`, `project.status`, `project.open`, `project.delete`, `domain.insert`, `domain.primary`, `domain.verify`, `domain.unverify`, `domain.delete`, `settings.write`, `customization.write` (see phase 266), `project.features` and `contact.opt_in` (see phase 267), `project.locales` (see phase 268), and `support.update` and `support.delete` (see phase 270.1; `details` `{ticket_id, status}` / `{ticket_id}`, `fields` the changed column names on an update, never the note or an address), `nominations.compare`, `account.create`, `account.rename` and `account.limits` (`fields` the changed limits), `suspension.add` and `suspension.lift` (`details` `{reason}`), `template.publish` and `template.withdraw`, `project.plan`, and `project.extras` (`details` `{from, to}` on the project's row; a second row, the account's, adds `project_id` and `key`)
- fields: text[] NOT NULL DEFAULT '{}' -- names, never values: the columns an entity action changed; on `settings.write` and `customization.write`, the changed top-level keys
- created_at: timestamptz NOT NULL DEFAULT now(); no retention
- account_id: uuid FK -> accounts ON DELETE CASCADE -- set on an account's row and on both `project.create` rows (the project's, and the account's own with `details` `{project_id}`, which outlives the project)
- subject_user_id: uuid FK -> auth.users ON DELETE SET NULL -- the user whose grant was claimed, revoked or assigned
- details: jsonb NOT NULL DEFAULT '{}' -- a JSON object built from named columns, never an address
- actor_scope: text, `deployment`, `account` or `project` -- for whom the actor acted when the row was written, set by the BEFORE INSERT trigger `record_actor_scope` (`524-account-rpcs.sql`), so an actor's address stays hidden from a project's admins once their grant ends; NULL without an actor or when it is not known
- program_client_id: uuid, program_name: text (115) -- the connected program that acted for the actor, by the defaults `private.current_program()` and `private.current_program_name()`; NULL for the user's own action
- CHECK `admin_audit_log_shape_check`: the entity pair is both set or both NULL, an entity row has a project, `details` is an object. A row with no project is an account's (`account_id` set) or the deployment's (neither)
- Indexes `idx_admin_audit_log_entity (project_id, entity_type, entity_id, created_at DESC)`, `idx_admin_audit_log_actor (actor_id)`, `idx_admin_audit_log_account (account_id)`, `idx_admin_audit_log_subject (subject_user_id)` and `idx_admin_audit_log_project_scope (project_id, created_at DESC) WHERE entity_id IS NULL`
- Privileges: `authenticated` and `service_role` hold SELECT only (the service role, which bypasses RLS, reads and never writes; INSERT, UPDATE, DELETE and TRUNCATE are revoked from it); `anon` holds nothing. Only the owner's functions write the table, and a cascade from `projects`, `accounts` or `auth.users` runs with the owner's rights
- RLS enabled, one policy, `admin_select_admin_audit_log` (SELECT TO authenticated, four arms: an entity row with `project.edit_entities` on its project, a project row without an entity with `project.manage_editors`, an account's row with `account.manage_admins` on the account, a row with neither by a global admin), in `302-rls.sql`. No INSERT, UPDATE or DELETE policy and no write grant: rows without an entity are written only by `private.audit_append` (`307-audit-triggers.sql`); entity rows only by `private.audit_record` (the caller as actor, from the admin RPCs of files 507 and 509 and the three contestant writers of file 503) and `private.audit_record_as` (a named actor, from the service-role functions of file 508 through `admin_audit_record`), each in the transaction of the write it records

**contestant_requests** (111-contestant-requests.sql)

- id: uuid PK; project_id: uuid NOT NULL FK -> projects ON DELETE CASCADE
- candidate_id / organization_id / faction_id / alliance_id: uuid FK ON DELETE CASCADE, exactly one set (`contestant_requests_one_entity_check`); entity_type: entity_type NOT NULL GENERATED from the one set
- nomination_id: uuid FK -> nominations ON DELETE CASCADE, set exactly on a `parent` row (`contestant_requests_nomination_check`)
- kind: text NOT NULL, `name` | `parent`; status: text NOT NULL, `pending` | `approved` | `rejected` | `removed`; only a `name` row is `pending`, only a `parent` row is `removed` (`contestant_requests_status_kind_check`); `decided_at IS NULL` exactly while `pending` (`contestant_requests_decided_check`)
- details: jsonb NOT NULL -- a candidate's name row `{ first_name, last_name }`, an organization's `{ name, short_name? }` (localized strings); a parent row `{ requested, outcome: linked | created | rejected | removed, parent_entity_type?, parent_entity_id? }`
- reason: text, at most 1000 characters -- the administrator's reason, shown to the contestant, never written to `admin_audit_log`
- batch_id: uuid -- the deciding `admin_nomination_actions` call, shared by its notices so one mail covers them
- created_by (DEFAULT auth.uid()), decided_by: uuid FK -> auth.users ON DELETE SET NULL; decided_at, dismissed_at, mailed_at, created_at, updated_at: timestamptz
- Indexes: unique partial `contestant_requests_one_pending_name` (one pending name request per entity), `idx_contestant_requests_project (project_id, kind, status)` and one B-tree per other FK
- RLS enabled, two SELECT policies in `302-rls.sql`: `admin_select_contestant_requests` (`user_can('project', project_id, 'project.edit_entities')`) and `entity_select_contestant_requests` (the entity id in `private.caller_entity_ids(project_id, entity_type)`). No INSERT, UPDATE or DELETE policy, no write grant and no `anon` policy: rows are written only by the definer functions of file 509 and the notice-dismissal triggers
- Triggers: `set_updated_at`, and `cleanup_contestant_parent_notice` / `cleanup_contestant_name_notice` (see Triggers), which set `dismissed_at` on a decided notice when the contestant changes the field it is about

**support_tickets** (113-support-tickets.sql)

- id: uuid PK DEFAULT gen_random_uuid(); project_id: uuid NOT NULL FK -> projects ON DELETE CASCADE (a project's tickets go with it)
- reference: text NOT NULL, CHECK `^[0-9A-HJKMNP-TV-Z]{8}$` (eight random Crockford base32 characters, the receipt the reporter is shown), UNIQUE (project_id, reference)
- client_token: uuid NOT NULL, UNIQUE (project_id, client_token) -- the token the form gives a request; a repeated filing with it answers the first ticket's reference and writes nothing
- created_at, updated_at: timestamptz NOT NULL DEFAULT now(). `updated_at` is the row version `admin_resolve_support_tickets` compares (as `to_jsonb(updated_at)`): the trigger `set_updated_at` (BEFORE UPDATE, `update_updated_at()`) carries a WHEN clause over `status`, `category`, `message`, `resolution_note`, `resolved_at`, `resolved_by` only, so the notification bookkeeping never moves it
- status: text NOT NULL DEFAULT 'open', `open` | `resolved` | `spam`
- category: text NOT NULL, `sign-in` | `registration` | `profile` | `nominations` | `results` | `technical-error` | `accessibility` | `other`
- message: text, 1..4000 characters; NULL only once purged (`support_tickets_message_present`: `message IS NOT NULL OR purged_at IS NOT NULL`)
- reply_email: text, at most 254; reply_verified: boolean NOT NULL DEFAULT false (true only when a signed-in caller typed their own confirmed address, decided by the filing function)
- reporter_user_id: uuid FK -> auth.users ON DELETE SET NULL (`auth.uid()` of the filer, NULL for anon)
- entity_type: entity_type; entity_id: uuid, no FK, both or neither (`support_tickets_entity_pair`); kept only when the filer edits that entity
- user_agent: text, at most 512
- context: jsonb NOT NULL DEFAULT '{}', an object of at most 4,096 bytes as `context::text`; keys only from the closed vocabulary `file_support_ticket` checks (`app`, `route_id`, `locale`, `build`, `app_version`, `viewport`, `client_time`, `election_ids`, `constituency_ids`, `error_status`, `failure`, `client_errors`, `signed_in`, `has_password`), restated from `@openvaa/app-shared`'s `SupportTicketContextSchema` and held equal by a parity unit test reading the `-- parity:` lines of 513
- notify_claimed_at: timestamptz, when the sender claimed the notification; notify_state: text, NULL (no attempt) | `sending` | `sent` | `no-recipient` | `deferred` | `failed`
- resolved_at: timestamptz; resolved_by: uuid FK -> auth.users ON DELETE SET NULL; resolution_note: text, at most 2000
- purged_at: timestamptz -- set by the retention purge, which empties `message`, `reply_email`, `user_agent`, `context`, `reporter_user_id`, the entity pair and `resolution_note` of a resolved or spam ticket 180 days after `resolved_at`; a note added to a purged ticket is erased by the next purge, which keeps the first `purged_at`
- Two CHECKs hold a state to its time: `support_tickets_resolved_check` (`resolved_at` is NULL exactly while `status` is `open`) and `support_tickets_notify_check` (`notify_claimed_at` is set exactly while `notify_state` is `sending` or `sent`)
- Indexes `idx_support_tickets_queue (project_id, status, created_at, id)`, `idx_support_tickets_reporter (reporter_user_id)`, `idx_support_tickets_resolved_by (resolved_by)`, partial `idx_support_tickets_purge (resolved_at) WHERE (purged_at IS NULL OR resolution_note IS NOT NULL) AND status <> 'open'`
- Privileges: REVOKE ALL from PUBLIC, anon, authenticated and service_role, then GRANT SELECT to service_role. RLS enabled with NO policy. Every write and every API read goes through the owner's SECURITY DEFINER functions of 513 (see Support ticket functions); the CHECKs repeat every cap, so the table refuses what the filing function would
- Triggers: `set_updated_at` (above) and `support_ticket_notify` (AFTER INSERT, queues the `support-notify` call)
- pgTAP: `98-support-tickets.test.sql`, `99-support-queue.test.sql` (queue, across, resolve, delete, purge, the claim, the two-project isolation, the leak scan)

**storage_config** (400-storage.sql)

- key: text PK
- value: text NOT NULL
- RLS enabled; REVOKE ALL from anon, authenticated, public; GRANT SELECT to service_role
- Read by `private.platform_request` (its `supabase_url` and `secret_key` rows), for the storage cleanup functions and `private.support_notify_enqueue`

**deployment_settings** (109-deployment-settings.sql)

- Schema `private` (not exposed via PostgREST); a single row
- singleton: boolean PK DEFAULT true CHECK (singleton)
- behind_cloudflare: boolean NOT NULL DEFAULT false -- whether `cf-connecting-ip` is trusted as the address a per-caller limit is keyed on; a missing row reads as false. Operator statement: `UPDATE private.deployment_settings SET behind_cloudflare = true;` (only when every request reaches the API through Cloudflare; hosted Supabase does). seed.sql sets it true for the local stack
- access_caller_max: integer NOT NULL DEFAULT 30 CHECK (access_caller_max > 0) -- the takes of `access_caller_take` one caller is admitted per project per ten minutes; the bootstrap script writes it from `BOOTSTRAP_ACCESS_CALLER_MAX` when that is set
- tenant_zone: text, NULL by default, CHECK lower-case host of at most 253 characters with no port and no trailing dot -- the host under which a project's subdomain is one label; NULL when the deployment has no tenant zone
- reserved_subdomains: text[] NOT NULL DEFAULT '{}' CHECK (private.dns_labels_valid(reserved_subdomains)) -- the labels under the tenant zone no project may take; every entry one lower-case DNS label. It must hold the label of every deployment host inside the tenant zone, the central host's first
- default_served_entity_types: jsonb NOT NULL DEFAULT '{"candidate": {"registrationModes": []}}' CHECK (a JSON object that `private.contestant_app_served_entity_types_valid` accepts as `contestantApp.servedEntityTypes`) -- what a new project's settings start with
- default_features: text[] NOT NULL DEFAULT '{llm,connected_programs}' CHECK (`private.feature_keywords_valid(default_features)`) -- the feature keywords of a project whose own `features` is NULL
- supported_locales: text[] CHECK (a list as `projects.locales` takes) -- the deployment's supported locales, outside which `enforce_supported_locales` (532) refuses a project's; NULL checks nothing. The bootstrap script writes it from `BOOTSTRAP_SUPPORTED_LOCALES`
- program_secret_hash: text CHECK (64 hex digits) -- the SHA-256 of the frontend server's `CONNECTED_PROGRAMS_SECRET`, which `private.admit_program_request` compares; NULL refuses every connected program. The bootstrap script writes it when that variable is set
- program_calls_per_minute: integer NOT NULL DEFAULT 120 CHECK (> 0), and program_change_max_bytes: integer NOT NULL DEFAULT 2000000 CHECK (> 0) -- the limits on a connected program (533)
- retention_feedback_days, retention_invitation_days, retention_unused_account_days, retention_audit_log_days, retention_mailing_days: integer, each NULL by default, CHECK (> 0; `retention_unused_account_days` >= 7) -- the periods of the daily clean-up `private.run_retention` (534): feedback, closed invitations, sign-in accounts with no access, audit log rows and ended mailings older than the period are deleted; NULL keeps them
- `private.dns_labels_valid(text[])` (109, IMMUTABLE, owner only): true when every entry is one lower-case DNS label
- RLS enabled; REVOKE ALL from public, anon, authenticated, service_role; only the owner reads it, so a test or a harness sets these values as the owner (psql), never with the service role

**account_limits** (308-account-limits.sql)

- Schema `private`; RLS enabled, REVOKE ALL from every API role. Written by `create_account`, `set_account_limits` and `set_up_account` alone
- account_id: uuid PK, FK -> accounts ON DELETE CASCADE. No row means no limits
- limits: jsonb NOT NULL DEFAULT '{}' (`private.limits_valid`: keys to whole numbers from 0 to 10^15) -- a key left out is no limit, and a further well-formed key is stored without effect. Read one with `private.account_limit(account_id, key)`. The four that hold:
  - `max_projects` -- how many projects that are not archived the account may hold
  - `max_archived_projects` -- how many archived projects it may hold beside those
  - `max_storage_bytes` -- how many bytes the files of all its projects may take, the archived ones' included; held by the restrictive policy `account_storage_limit` through `storage_has_room`, and counted by `private.account_stored_bytes`
  - `max_daily_mails` -- how many mails all its projects together may send to many within 24 hours; held by `mail_allowance_take`, and counted by `private.account_daily_mails`
- allowed_features: text[] NULL -- the feature keywords its projects may use; NULL for every one
- Enforced by `enforce_project_account_rules` on `public.projects` for every writer: `OV108` over `max_projects`, `OV111` over `max_archived_projects`, `OV109` for a feature outside `allowed_features`

**plans** (114-entitlements.sql)

- Schema `private`; RLS enabled, REVOKE ALL from every API role. Written by `save_plan` and `delete_plan` alone
- key: text PK, name: text, limits: jsonb (keyword to whole number, `private.limits_valid`), features: text[] NULL for every one, is_default: boolean, at most one true

**project_entitlements** (114-entitlements.sql)

- Schema `private`; RLS enabled, REVOKE ALL from every API role. Written by `set_project_plan`. No row means no limits and every feature
- project_id: uuid PK, FK -> projects ON DELETE CASCADE; plan_key, plan_name, limits, features: a copy of the plan as it was when given
- voters_close_at, contestants_close_at: when each app's time runs out, kept by `private.set_closing_times`
- Ask `private.project_limit(project, key)` and `private.feature_allowed(project, feature)`, never the table. What the plan and its extras give alone is `private.plan_features`; `project_allowed_features` narrows it to the account's `allowed_features`. A contestant over the limit is `OV112`, also when a settings row that is written or deleted makes the app serve an entity type anew (`enforce_served_contestant_limit`)

**project_extras** (114-entitlements.sql)

- Schema `private`; RLS enabled, REVOKE ALL from every API role. Written by `set_project_extras`, which replaces the row of its key alone
- project_id: uuid, FK -> private.project_entitlements ON DELETE CASCADE, so taking the plan away removes them; key: text of 1 to 200 characters, the caller's own (`staff` for the Admin App's form); limits: jsonb; features: text[]. PRIMARY KEY (project_id, key)
- `private.project_limit` adds the rows of every key to the plan's limits; an extra on a limit the plan does not name has no effect. Extras without a plan are `OV113`

**project_usage** (114-entitlements.sql)

- Schema `private`; RLS enabled, REVOKE ALL from every API role. One row per project and counted or timed key: used, since. Kept for every project, with or without a plan

**suspensions** (308-account-limits.sql)

- Schema `private`; RLS enabled, REVOKE ALL from every API role
- account_id or project_id (exactly one), reason (keyword, unique per target); `manual` is the reason a status change through `set_project_status` records, for a project only
- An account or project stays suspended while any reason is left

**account_invitations** (310-account-invitations.sql)

- `private` schema, no API role reaches it. One row per open promise of an `(account, admin)` grant: `id`, `account_id` (FK `accounts`, cascade), `email` (lower case, checked), `created_by`, `created_at`; unique on `(account_id, email)`.
- Written by `invite_account_admin` and deleted by `delete_account_invitation` or by the claim, `private.claim_open_invitations`, which writes the grant.
- The recovery and sign-in link requests count such a row as an invitation, and `private.remove_left_over_users` spares its address.

**user_removals** (309-user-removals.sql)

- Schema `private`; RLS enabled, REVOKE ALL from every API role
- user_id: uuid PK, FK -> auth.users ON DELETE CASCADE; noted_at: when the latest project the account had access to was deleted
- Written by the `note_users_on_delete` trigger on `public.projects`; read by the daily job's `private.remove_left_over_users`

**mail_counts** (525-mail-counts.sql)

- Schema `private`; RLS enabled, REVOKE ALL from every API role
- project_id: uuid FK -> projects ON DELETE CASCADE, NULL for a mail of the deployment; day: date, UTC; mail: the `mail` of the functions' log lines; sent, failed: integer
- UNIQUE NULLS NOT DISTINCT (project_id, day, mail)
- Written by `count_mail`; read by an operator only. `99q-mail-counts.test.sql`

**account_set_ups** (524-account-rpcs.sql)

- Schema `private`; the idempotency keys of `set_up_account`, with a hash of the request (no address is stored) and the ids each one created, without foreign keys so a key stays used after its account is deleted

**program_access, program_access_projects** (115-connected-programs.sql)

- Schema `private`. One row of `program_access` per user and program (`client_id` of `auth.oauth_clients`, no foreign key), with `name`, `can_change` and `allowed_with_second_factor` (the user allowed the program in a session at `aal2`; asked by `private.second_factor_owed`); one row of `program_access_projects` per chosen project
- RLS enabled with NO policy, REVOKE ALL from every API role; written and read by the owner's functions of 115 and 531 alone
- The role `connected_program` (NOLOGIN, granted to `authenticator`) holds no privilege on any table. `custom_access_token_hook` gives it, the audience `connected_program` and an empty `grants` to a token with a `client_id`
- `private.pre_request()` (531) is PostgREST's `pgrst.db_pre_request`: it runs before EVERY request, so every role a token can name must hold EXECUTE on it. A program's request goes on as `authenticated` once `private.admit_program_request()` admits it; `private.program_request_kind(method, path)` is the whole list of what may be asked
- `user_can`, `user_has_account_grant`, `private.caller_entity_ids`, `get_user_project_grants` and `get_user_projects` answer a program for the chosen projects that have the feature `connected_programs` on, through `private.within_program_reach` (115). `list_program_projects` (531) alone names the others. A new function that reads `public.grants` for the caller must ask it too
- The restrictive read policy `program_reach` on the eleven content tables that `private.program_request_kind` lists admits a program's token only to the projects of `private.program_project_ids()`, asked once for each query, so a program does not read the published rows of an open project outside its reach
- The trigger `enforce_program_invitation` on `public.invitations` refuses a program with 42501
- pgTAP: `99x-connected-programs.test.sql`, `99zd-program-second-factor.test.sql`

**program_previews** (533-program-changes.sql)

- Schema `private`. The latest change each program has previewed in each project: `id`, `change` (a function of `private.make_program_change`), `arguments` and `unanswered` (the questions of an import that had no stored answer; an answer to one since refuses the apply with OV007). One row per (user, client, project); it goes with the user's choice and when it is applied, and `private.purge_program_previews()` deletes it once it is an hour old, called by the hourly job `openvaa-purge-program-previews` (600) and whenever a program stores a preview
- RLS enabled with NO policy, REVOKE ALL from every API role
- A program writes content only by `save_program_preview` and `apply_program_preview`. The triggers `enforce_program_project_columns` (on `public.projects`) and `enforce_program_app_settings` (on `public.app_settings`) refuse a program every column but the languages, and every settings member outside a list (42501); `apps/frontend/src/lib/admin/settings/programSettings.ts` names the same
- A program's import (`admin_import_project` through a preview) does not publish a text in `arguments`, `infoSections` or `terms`: `private.make_program_change` takes every item the stored question does not hold out of the import and keeps it as a draft with `ai.added` true; the items the import keeps are not copied, and the approval of such a draft adds it after everything the list holds then, so a text removed since stays removed (`private.split_program_ai_drafts`, `private.save_program_ai_drafts`, 535). An import that adds nothing to a list leaves the drafts of it as they are. The trigger `enforce_program_ai_drafts` (AFTER INSERT OR UPDATE OF custom_data on `public.questions`, `private.program_rule_ai_drafts`) refuses a program with 42501 every other item it adds to those lists or rewords; it may remove items
- pgTAP: `99z-program-changes.test.sql`

**question_ai_drafts** (535-question-ai-drafts.sql)

- Schema `private`. The texts a language model wrote for a question, until an administrator approves them: `question_id` (PK, FK `questions` ON DELETE CASCADE), `project_id` (FK ON DELETE CASCADE, indexed), `drafts` (`{"<list>": {"<locale>": [item, …]}}` over `arguments`, `infoSections` and `terms`, each item with `ai.approved` false, and with `ai.added` true when a connected program's import added it) and `updated_at`, the version the review names
- RLS enabled with NO policy, REVOKE ALL from every API role
- The trigger `validate_question_ai_lists` (BEFORE INSERT OR UPDATE OF custom_data on `public.questions`) refuses EVERY writer with 22023 a list item whose `ai` is present, not null and not approved, so `questions` and `get_questions` hold approved texts only
- `save_question_ai_drafts(question, locale, {"<list>": [items]})` replaces the drafts of each list given in that locale, as a whole new set: it drops an `ai.added` an item states (SECURITY INVOKER over `private.store_question_ai_drafts(question, locale, drafts, added)`, the SECURITY DEFINER writer, which a program's import calls with `added` true and which the API does not reach); `list_question_ai_drafts(project)` answers `[{question_id, question_name, version, drafts}]`; `resolve_question_ai_drafts(question, locale, list, 'approve' | 'discard', version)` publishes the drafts, or removes them, and raises `OV007` on a stale version. Approved drafts without `ai.added` take the place of the list's earlier texts of a language model, beside a person's; drafts with it are added after every item the list holds, and are published without it (a list stored as a bare array is stored under the locale approved, its items kept by the same rule). The other two are SECURITY DEFINER; each is for `authenticated` alone, and asks `project.edit_questions`; a connected program resolves nothing
- pgTAP: `72-question-ai-drafts.test.sql`, `99z-program-changes.test.sql`

**upload_slots** (400-storage.sql)

- Schema `private`. One row for each path an entity's editor may upload to: `path` (PK), `user_id`, `project_id` (FK ON DELETE CASCADE, indexed), `entity_id`, `field` (`image` or an image question's id; indexed with the entity), `max_bytes`, `expires_at`. Written by `request_upload_slot` alone; `private.upload_slot_open` and the triggers `enforce_upload_limits` and `validate_upload_slot_field` read it; `private.run_retention` deletes an expired slot whose path no row names, with its object
- RLS enabled with NO policy, REVOKE ALL from every API role
- pgTAP: `68-upload-slots.test.sql`

**admin_contact_opt_ins** (112-admin-contact-opt-ins.sql)

- Schema `private`
- project_id: uuid NOT NULL FK projects ON DELETE CASCADE; user_id: uuid NOT NULL FK auth.users ON DELETE CASCADE; opted_in_at: timestamptz NOT NULL DEFAULT now() (a repeated opt-in keeps it)
- PRIMARY KEY (project_id, user_id); idx_admin_contact_opt_ins_user_id
- One row per project admin who asks to be notified of the project's support requests. Holds no address. Written only by `set_admin_contact_opt_in`, for the caller's own row
- RLS enabled with no policy; REVOKE ALL from public, anon, authenticated, service_role. `94-admin-contact.test.sql`

**access_throttle** (506-invitation-rpcs.sql)

- Schema `private`
- key: text PK -- one of seventeen forms: `invitation-mail:<invitation id>` (mails of one Admin App invitation, one a minute) and `invitation-mailer:<user id>` (such mails one caller asks for, a hundred a day) and `invitation-mail-account:<account id>` (such mails of one account, a hundred a day), all three taken by `admin_invitation_mail_request`, `program-call:<user id>:<program id>` (a connected program's calls for one user, `deployment_settings.program_calls_per_minute` a minute, taken by `count_program_call`), `link:<project id>:<sha256 hex of the address>` (sign-in and
  recovery mails to one address in one project, one a minute), `link-address:<sha256 hex of the
  address>` (the same mails to one address in every project, twenty a day), `code-bind:<invitation
  id>` (the addresses one open code row is bound to, five a day), `code:<project id>:<code hash>`
  (claimant look-ups of one used code by the code sign-in), `confirm:<user id>` (one account's address-confirmation requests, whatever project
  they name), `confirm-address:<sha256 hex of the address>` (address-confirmation mails to one
  address, whatever project) and `caller:<project id>:<address, or the /64 of an IPv6 address>`
  (the anonymous account-access operations from one caller in one project, `deployment_settings.access_caller_max`
  per ten minutes, taken by `access_caller_take` from the address the Edge Function passes),
  `caller:central:<address, or the /64>` (the same for a request that names no project, taken by
  `access_caller_take_central`), `link-central:<sha256 hex of the address>` (deployment-scope Admin
  App recovery mails to one address, one a minute, taken by `admin_recovery_link_request`) and
  `feedback:<client address>` (feedback inserts from one client, five per five minutes, taken by the
  trigger `check_feedback_rate_limit` from the address `private.feedback_client_ip` reads from the
  request headers), `support:<project id>:<client address>` (support tickets filed from one client in
  one project, three per ten minutes, taken by `file_support_ticket` with the feedback limit's address
  rule), `support-project:<project id>` (support tickets filed in one project, thirty per hour, also
  `file_support_ticket`) and `support-mail:<project id>` (support notifications claimed for one
  project, ten per hour, taken by `support_ticket_claim_notification` on its send path). No key holds
  an email address in clear (every email address enters through
  `private.email_hash`). Only `caller:`, `feedback:` and `support:` keys hold a network address, and only until
  the next take of the same form after their window has ended, because each such take deletes the
  ended rows of its form through `private.access_throttle_take_swept`; `cf-connecting-ip` is trusted for
  either only when `deployment_settings.behind_cloudflare` is true
- count: integer NOT NULL DEFAULT 1 -- takes in the current window
- window_start: timestamptz NOT NULL DEFAULT now()
- RLS enabled with no policy; REVOKE ALL from public, anon, authenticated, service_role. Only the
  SECURITY DEFINER functions of the file, `check_feedback_rate_limit` (107-feedback.sql),
  `file_support_ticket` / `support_ticket_claim_notification` (513), `admin_invitation_mail_request` (529) and
  `count_program_call` (533) read or write it, a limit that sweeps its key form through `private.access_throttle_take_swept`

**identity_registrations** (506-invitation-rpcs.sql)

- Schema `private`
- user_id: uuid NOT NULL FK auth.users ON DELETE CASCADE; project_id: uuid NOT NULL FK projects ON
  DELETE CASCADE; entity_type: entity_type NOT NULL, CHECK (`identity_registrations_entity_type_check`)
  candidate or organization; entity_id: uuid NOT NULL (no foreign key); created_at: timestamptz NOT
  NULL DEFAULT now()
- PRIMARY KEY (user_id, project_id, entity_type); idx_identity_registrations_project_id
- One row per user, project and entity type: the entity an identity provider's user registered there.
  Written by `identity_entity_find_or_create` alone, never rewritten; read by it,
  `email_confirmation_request` and `private.caller_registered_organization`. A row whose entity or
  grant is gone is how the find-or-create answers `gone`
- RLS enabled with no policy; REVOKE ALL from public, anon, authenticated, service_role

**identity_match_values** (506-invitation-rpcs.sql)

- Schema `private`
- user_id: uuid PK FK auth.users ON DELETE CASCADE; match_value: text NOT NULL
- idx_identity_match_values_match_value (match_value)
- One row per account whose `raw_app_meta_data` holds an `identity_match_value`: that value as text.
  Written only by the trigger `sync_identity_match_value` on `auth.users` (after insert, after an
  update of `raw_app_meta_data`; SECURITY DEFINER function `private.sync_identity_match_value`, which
  raises nothing and no API role may execute): upserted for a non-null value, deleted for none, a JSON
  null or non-object metadata. Read by `identity_account_find`'s match-value probe. The index lives
  here because the project adds no index to an `auth` table
- RLS enabled with no policy; REVOKE ALL from public, anon, authenticated, service_role

**invitation_link_witness** (`apps/supabase/supabase/tests/fixtures/invitation-link-witness.psql`, test only)

- Not in `schema/` or the migration: the fixture installs it, with its two functions, into a test
  database only (pgTAP `00z-invitation-link-witness.test.sql`, the E2E setup)
- Schema `private`
- id: uuid PK DEFAULT gen_random_uuid()
- opened_at: timestamptz NOT NULL DEFAULT now(), completed_at: timestamptz
- outcome: text, CHECK (`invitation_link_witness_outcome_check`): NULL, `sent` or `not-sent`
- RLS enabled with no policy; REVOKE ALL from public, anon, authenticated, service_role. A record is
  opened by `invitation_link_witness_open` and completed by an UPDATE in `invitation_link_witness`,
  never by an insert, so an id nobody opened writes nothing

## Triggers

| Trigger Name                                | Table(s)                                | Event                | Function                                   | Source |
| ------------------------------------------- | --------------------------------------- | -------------------- | ------------------------------------------ | ------ |
| set_updated_at                              | all content tables + accounts, projects | BEFORE UPDATE        | update_updated_at()                        | 001+   |
| validate_nomination_before_insert_or_update | nominations                             | BEFORE INSERT/UPDATE | validate_nomination()                      | 011, 104 |
| validate_nomination_parent_required (CONSTRAINT TRIGGER, DEFERRABLE INITIALLY DEFERRED) | nominations | AFTER INSERT/UPDATE, WHEN candidate_id IS NOT NULL AND parent_nomination_id IS NULL | validate_nomination_parent_required() | 011, 104 |
| enforce_nomination_columns_before_insert_or_update | nominations                      | BEFORE INSERT/UPDATE | enforce_nomination_entity_columns()        | 011, 104 |
| enforce_nomination_confirmation_before_insert_or_update | nominations                 | BEFORE INSERT/UPDATE | enforce_nomination_confirmation()          | 011, 104 |
| unconfirm_nominations_under()                                                | 011  | SECURITY DEFINER | Trigger: unconfirms the confirmed nominations directly under a nomination, or an entity's nominations, that stopped being confirmed, and audits each as `nomination.unconfirm` for a signed-in user |
| validate_answers_before_insert_or_update    | candidates, organizations               | BEFORE INSERT/UPDATE | validate_answers_jsonb()                   | 006    |
| cascade_question_delete_to_answers          | questions                               | AFTER DELETE         | cascade_question_delete_to_jsonb_answers() | 006    |
| validate_question_choices_before_insert_or_update | questions                     | BEFORE INSERT/UPDATE | validate_question_choices()                | 103    |
| enforce_question_within_category            | questions                               | AFTER INSERT/UPDATE OF category_id, election_ids, election_rounds, constituency_ids, entity_type | enforce_question_within_category() | 103, 00124, named in 00130 |
| enforce_questions_within_category           | question_categories                     | AFTER UPDATE OF election_ids, election_rounds, constituency_ids, entity_type | enforce_category_holds_questions() | 103, 00124, named in 00130 |
| validate_question_type_change_trigger       | questions                               | BEFORE UPDATE        | validate_question_type_change()            | 006    |
| validate_question_category_project          | questions                               | BEFORE INSERT/UPDATE OF category_id, project_id | validate_question_category_project() -- the category is of the question's project (23514) | 103, 00028 |
| validate_question_category_project          | question_categories                     | BEFORE UPDATE OF project_id | validate_question_category_project() -- a category holding questions does not move (23514) | 103, 00028 |
| validate_constituency_parent                | constituencies                          | AFTER, constraint, DEFERRED | validate_constituency_parent() -- no parent cycle (OV014), parent of the same project (23514); every writer | 514 |
| validate_election_link_removal, validate_constituency_link_removal, validate_constituency_group_removal | election_constituency_groups, constituency_group_constituencies, constituency_groups | AFTER, constraint, DEFERRED | validate_nominations_held() -- a stored nomination keeps its constituency in its election (OV015); a signed-in user's statement only | 514 |
| validate_election_shape_change              | elections                               | AFTER, constraint, DEFERRED | validate_election_shape_change() -- stored nominations fit the shape (OV015); a signed-in user's statement only | 514 |
| enforce_row_version                         | elections, constituency_groups, constituencies, organizations, candidates, factions, alliances, questions, question_categories | BEFORE UPDATE OF updated_at | enforce_row_version() -- a named `updated_at` must be the stored one (OV007; 22023 for NULL); sorts before set_updated_at | 101, 102, 103 |
| enforce_external_id_immutability            | all 11 content tables                   | BEFORE UPDATE        | enforce_external_id_immutability()         | 015    |
| enforce_entity_immutability                 | candidates, organizations, factions, alliances | BEFORE UPDATE OF the protected columns and confirmed | enforce_entity_immutability(protected columns) | 011, 102 |
| validate_entity_color                       | candidates, organizations, factions, alliances | BEFORE INSERT/UPDATE OF color | validate_entity_color()           | 011, 102 |
| validate_entity_type_list                   | question_categories, questions          | BEFORE INSERT/UPDATE OF entity_type | validate_entity_type_list()  | 011, 103 |
| cleanup_storage_on_delete                   | 10 entity tables                        | AFTER DELETE         | cleanup_entity_storage_files()             | 014    |
| cleanup_image_on_update                     | 10 entity tables                        | BEFORE UPDATE        | cleanup_old_image_file()                   | 014    |
| prepare_invitation                          | invitations                             | BEFORE INSERT        | prepare_invitation()                       | 305    |
| validate_project_domain                     | project_domains                         | BEFORE INSERT/UPDATE | validate_project_domain() -- label, zone and reserved-label rules (OV101, OV102, OV103), `verified_at` on insert, one primary per project (OV104) | 306 |
| enforce_project_domain_primary              | project_domains                         | BEFORE DELETE        | enforce_project_domain_primary() -- the primary host stays while the project has others (OV104) | 306 |
| cleanup_grants_on_delete                    | accounts, projects, candidates, organizations, factions, alliances | AFTER DELETE | cleanup_grants_on_delete(scope[, entity type]) -- on an entity also deletes its invitations | 300 |
| cleanup_access_throttle                     | invitations                             | AFTER DELETE         | cleanup_access_throttle_on_delete()        | 506    |
| check_feedback_rate_limit / enforce_feedback_project / enforce_feedback_shape | feedback | BEFORE INSERT | the `feedback:` take; the project required and not archived; `enforce_feedback_shape()` refuses a rating outside 1..5 (23514), a description over 4000, a `url` over 256 (it holds a route id) or a user agent over 512 characters (22023), and clamps a `date` more than a day from now() to now(); stored rows are not rewritten | 107 |
| set_updated_at                              | support_tickets                         | BEFORE UPDATE, WHEN an admin-facing column changed | update_updated_at()           | 113    |
| support_ticket_notify                       | support_tickets                         | AFTER INSERT         | support_ticket_notify() -> private.support_notify_enqueue(id): one pg_net POST of `{ticket_id}` to `support-notify`; a missing `storage_config` row or a pg_net error is a WARNING | 513 |
| cleanup_contestant_parent_notice            | nominations                             | AFTER UPDATE OF parent_nomination_id, custom_data, WHEN the parent or `requestedParentOrganization` changed | private.contestant_notice_field_changed() -- dismisses the nomination's undismissed decided parent notices | 111 |
| cleanup_contestant_name_notice              | candidates, organizations               | AFTER UPDATE OF first_name, last_name / name, short_name, WHEN a name changed | private.contestant_notice_field_changed() -- dismisses the entity's undismissed decided name notices | 111 |
| enforce_test_mark / set_nomination_test_mark  | candidates, organizations / nominations | BEFORE INSERT OR UPDATE | private.enforce_test_mark() / private.set_nomination_test_mark() -- the test mark is set by `admin_add_test_contestants` alone and never changed; a nomination takes its entity's mark | 536 |
| end_admin_contact_opt_in                    | grants                                  | AFTER DELETE OR UPDATE OF user_id, scope, role, target_id | end_admin_contact_opt_in() (SECURITY DEFINER, EXECUTE revoked from PUBLIC and the API roles) -- when the deleted or updated row was a `(project, admin)` grant and the user no longer holds one there, deletes their `private.admin_contact_opt_ins` row for that project; no audit row, no address | 512 |
| record_audit                                | projects                                | AFTER INSERT, AFTER DELETE, AFTER UPDATE OF status, open_for_voters, features, locales, default_locale | record_project_audit() -- two `project.create` rows: the project's (account_id set, details `{}`) and the account's (no project, details `{project_id}`, read by the account's admins and kept after the project is deleted); `project.delete` on a delete (the account's row, no project, details `{project_id}`; nothing when the account row is gone); `project.status` when the status changed (fields `{status}`, details `{from, to}`); `project.open` when `open_for_voters` changed (fields `{open_for_voters}`, details `{from, to}`); `project.features` when the feature list changed (fields `{features}`, details `{from, to}`, NULL for the deployment default); `project.locales` when `locales` or `default_locale` changed (fields the changed columns of the two, details `{from: {locales, default_locale}, to: {locales, default_locale}}`, NULL locales for every supported locale); an UPDATE changing several writes one row each | 307 |
| record_audit                                | project_domains                         | AFTER INSERT/UPDATE/DELETE | record_project_domain_audit() -- `domain.insert`, `domain.delete`; an UPDATE of `project_id`, `host` or `kind` as `domain.delete` on the old row's project plus `domain.insert` on the new one's; otherwise `domain.verify` (`verified_at` NULL to a time), `domain.unverify` (a time to NULL) and `domain.primary` (false to true only; the demotion of the old primary is no row); details `{host, kind, is_primary}`; nothing when the project row is gone | 307 |
| record_audit                                | invitations                             | AFTER INSERT/DELETE  | record_invitation_audit() -- `invitation.insert`, `invitation.delete`; details exactly `{invitation_id, scope, role, target_type, target_id}`, never the address or the code; nothing when the project row is gone | 307 |
| enforce_app_settings_shape                   | app_settings                            | BEFORE INSERT, BEFORE UPDATE OF settings, customization | private.enforce_app_settings_shape() -- SECURITY DEFINER; the top-level members a write adds or changes are held to `private.stored_settings_schema()` / `private.stored_customization_schema()` with `extensions.jsonb_matches_schema` (pg_jsonschema); 23514 naming the members, for every writer; unchanged members are not judged, and a changed one is refused only for errors it did not have before | 312 |
| record_audit                                | app_settings                            | AFTER INSERT, AFTER UPDATE OF settings, customization | record_app_settings_audit() -- `settings.write` / `customization.write` with fields = the sorted top-level keys that differ (a non-object counts as `{}`; no row when none differ); on INSERT one row per column that is neither NULL nor `{}`; details `{}`; nothing when the project row is gone | 307 |

The four `record_audit` triggers write through `private.audit_append`, SECURITY DEFINER functions in `public` with `search_path = ''` and EXECUTE revoked by name from PUBLIC, anon, authenticated and service_role (a trigger fires whatever EXECUTE its function carries). The actor is `(SELECT auth.uid())`: NULL for the service role and the owner (dev-seed, the E2E helpers, pgTAP fixtures, the bootstrap), and NULL too when the session names a user that does not exist. They fire for every writer, so no write path skips them.

Storage cleanup tables: candidates, organizations, factions, alliances, elections, constituencies, constituency_groups, nominations, question_categories, questions.

## Indexes

**project_id B-tree** (200-indexes.sql): idx\_{table}\_project_id on elections, constituency_groups, constituencies, organizations, candidates, factions, alliances, question_categories, questions, nominations, app_settings (11 tables).

**FK B-tree** (200-indexes.sql): idx*projects_account_id, idx_candidates_organization_id, idx_questions_category_id, idx_constituencies_parent_id, idx_nominations*{candidate_id, organization_id, faction_id, alliance_id, election_id, constituency_id, parent_nomination_id}.

**External ID composite unique partial** (500-external-id.sql): idx\_{table}\_external_id ON (project_id, external_id) WHERE external_id IS NOT NULL on all 11 content tables.

**grants** (300-auth-tables.sql): idx_grants_scope_target -- the reverse lookup "who holds a grant on this target", which the UNIQUE cannot serve because it leads with user_id. There is deliberately no index on user_id alone: the UNIQUE already leads with it. idx_grants_one_candidate_editor -- UNIQUE partial on (target_id) WHERE scope = 'entity' AND target_type = 'candidate' AND role = 'editor': at most one editor per candidate.

**terms_of_use_acceptances** (304-terms-of-use-acceptances.sql): idx_terms_of_use_acceptances_project_id -- the lookup "who has accepted in this project", which the primary key cannot serve because it leads with user_id. There is no index on user_id alone: the primary key leads with it.

**invitations** (305-invitations.sql): the two UNIQUE partial indexes above (`invitations_email_target_key`, `invitations_code_hash_key`), and seven plain ones: idx_invitations_project_id; idx_invitations_scope_target ON (scope, target_type, target_id) -- the lookup by target that `cleanup_grants_on_delete` uses; idx_invitations_created_by and idx_invitations_claimed_by -- the two user foreign keys; idx_invitations_pending_email ON (project_id, pending_email) WHERE pending_email IS NOT NULL -- the code rows an address is bound to, which the claim reads; and idx_invitations_email ON (email) WHERE email IS NOT NULL and idx_invitations_pending_email_any ON (pending_email) WHERE pending_email IS NOT NULL -- the lookup by address in any project that `private.admin_address_privileged` makes as a BitmapOr of the two.

## Utility Functions

| Function                                                                     | File | Security         | Purpose                                                                                                            |
| ---------------------------------------------------------------------------- | ---- | ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| update_updated_at()                                                          | 010  | -                | Trigger: sets updated_at to NOW()                                                                                  |
| get_localized(jsonb, text, text)                                             | 010  | IMMUTABLE        | 3-tier locale fallback (only the contestant list of 508, to sort organizations)                                                                        |
| validate_answer_value(jsonb, question_type, jsonb, jsonb)                    | 011  | -                | Validates answer value against question type, choices and custom_data (a ranking's length against its `minSelections`/`maxSelections`, one over the most refused with OV025)                                                                       |
| validate_nomination()                                                        | 011  | SECURITY DEFINER | Trigger: the nomination-shape rule (`Nomination shape refused: `, 23514), the constituency rule (`Nomination constituency <id> is no constituency of its election <id>`, 23514; judged on INSERT and on an UPDATE that changes the election or the constituency), the hierarchy rules and election/constituency/round consistency with the parent. Binds every writer |
| nomination_shape_rule(nomination_shape, entity_type) -> nomination_admission | 011  | IMMUTABLE        | The nomination shape x entity type matrix, encoded ONCE in SQL: a member of the enum `nomination_admission` (`admitted`, `parent_required` or `refused`), so a misspelt literal compared with it raises 22P02; NULL for a pair it does not name, which every caller treats as a refusal. Reads no table; EXECUTE is PUBLIC |
| validate_nomination_parent_required()                                        | 011  | SECURITY DEFINER | Function of the constraint trigger of the same name: at the end of the transaction, a candidate's nomination where the matrix answers `parent_required` must have a parent nomination or ask for one (`nomination_requests_parent`) (`Nomination parent required: `, 23514). Re-reads the row by id |
| nomination_requests_parent(jsonb) -> boolean                                 | 011  | IMMUTABLE        | Whether a nomination's custom data asks for a parent that is not in the system (`requestedParentOrganization`); false for NULL. Asked by `validate_nomination_parent_required` and rule 1 of `enforce_nomination_confirmation` |
| enforce_nomination_confirmation()                                            | 011  | SECURITY INVOKER | Trigger: a row carrying `requestedParentOrganization` cannot be confirmed; an edit by an `authenticated` caller without `nomination.confirm` turns `confirmed` off, and is refused (OV019) when confirmed nominations are under it; confirming under a parent that is not `private.nomination_ready` is refused (OV018), and a move there turns `confirmed` off; on INSERT repeats the cap of 10 with a message that begins `A caller may originate at most ` (OV004) |
| private.nomination_id_in_contest(entity_type, uuid, uuid, uuid, integer) -> uuid | 301 | SECURITY DEFINER | The id of an entity's nomination at an election, constituency and round: no parent first, then the oldest, then the lowest id; NULL for none. Asked by `private.parent_nomination_resolved`, for both nomination writers, for a parent's nomination the caller cannot read |
| private.nomination_list_checked(jsonb, text, text) -> void | 503 | SECURITY INVOKER, IMMUTABLE | `(p_list, p_prefix, p_label)`. A nominations argument is a JSON array of at most 1000 members, asked before any member is read: 22023 `<prefix>: <label> must be a JSON array` (SQL NULL included) or `<prefix>: <label> holds more than 1000 nominations`. The bound is stated here and nowhere else in SQL. Asked by `set_entity_nominations` and `create_invitations`. EXECUTE: `authenticated`, `service_role`; revoked from `PUBLIC` and `anon` |
| private.nomination_object_checked(jsonb, entity_type, text, text) -> jsonb | 503 | SECURITY INVOKER, STABLE | `(p_object, p_parent_type, p_prefix, p_label)`. The shape of one nomination object, in `set_entity_nominations`' order, 22023 `<prefix>: <label> <tail>` at the first fault: an object; `election_id` and `constituency_id` uuids; `id` absent or a uuid; `election_symbol` a string or null of at most 50 characters after the trim; `parent` of kind `none`, `entity` (of `p_parent_type`, a uuid id), `other` (a non-blank name of at most 100 characters) or `keep`. Holds the white-space class, the trim and the two caps. Answers `{"id","election_id","constituency_id","symbol","kind","parent_entity_id","name"}`. Row checks are the writer's. EXECUTE: `authenticated`, `service_role`; revoked from `PUBLIC` and `anon` |
| private.nomination_versions_checked(jsonb, text, text) -> void | 503 | SECURITY INVOKER, STABLE | `(p_versions, p_prefix, p_label)`. A version map is a JSON object of at most 1000 keys, each a nomination id mapped to a string that reads as a timestamptz: 22023 `<prefix>: <label> must be a JSON object that maps each nomination id to its updated_at` (SQL NULL and a malformed key or value included) or `<prefix>: <label> names more than 1000 nominations`, the count taken before any key is read. Asked by `set_entity_nominations` for `p_expected_versions`. EXECUTE: `authenticated`, `service_role`; revoked from `PUBLIC` and `anon` |
| private.nomination_change_raised(jsonb) -> void | 503 | SECURITY INVOKER, STABLE | `(p_read)`, nomination id -> the `updated_at` a writer read. Raises OV003 `set_entity_nominations: the nominations have changed since they were read` when the caller reads one of the rows with another `updated_at`; answers nothing otherwise (a row the policies hide, or one deleted, is not a change). Asked by `set_entity_nominations` after a DELETE or UPDATE that fell short, before its 42501. EXECUTE: `authenticated`, `service_role`; revoked from `PUBLIC` and `anon` |
| private.parent_nomination_resolved(uuid, entity_type, uuid, uuid, uuid, integer, text, text, OUT nomination_id uuid, OUT created boolean) | 503 | SECURITY INVOKER, VOLATILE | `(p_project_id, p_parent_type, p_parent_entity_id, p_election_id, p_constituency_id, p_election_round, p_prefix, p_label)`. First refuses, 22023 `<prefix>: <label> names a parent that is no entity of the nomination's project`, a parent whose `private.entity_project_id` is not the project (an id that names no entity included); then asks `private.nomination_id_in_contest` and, where it answers NULL, inserts the organization's or alliance's bare row (project, parent, election, constituency, round; so unconfirmed) as the caller and asks again. `nomination_id` NULL when still not found, and for any other parent type; the writer raises its own 42501. Two concurrent creations are decided by `nominations_entity_parent_contest_key`. EXECUTE: `authenticated`, `service_role`; revoked from `PUBLIC` and `anon` |
| private.caller_nominated_in_contest(uuid, uuid, integer, grant_permission, entity_type[]) -> boolean | 301 | SECURITY DEFINER | Guard 5 of `entity_insert_parent_nominations`: the caller holds the permission on an entity of one of the given types that is nominated at the contest |
| enforce_entity_immutability()                                                | 011  | SECURITY INVOKER | Trigger: the confirmation gate, and the freeze of a confirmed entity's protected columns (given in TG_ARGV), refused with OV001 |
| validate_entity_type_list()                                                  | 011  | SECURITY INVOKER | Trigger: `entity_type` of a question or category is null or a JSON array of entity types; `search_path = ''`       |
| validate_entity_color()                                                      | 011  | SECURITY INVOKER | Trigger: an entity's `color` is null or an object of hex colours under `normal` and `dark`; `search_path = ''`    |
| private.project_contestant_editing(uuid) -> text                             | 301  | SECURITY DEFINER | The app setting `access.contestantEditing` of the project: `open`, `nominationsLocked` or `locked`; `open` for no row, no key and any other value, `locked` for a missing project and for a project whose `status` is not `active`. The four `entity_update_own_*` policies ask `<> 'locked'`, the four `entity_*` nomination policies `= 'open'`; asked by `upsert_answers` and `set_entity_nominations` |
| private.project_contestant_app_closed(uuid) -> boolean                       | 301  | SECURITY DEFINER | Whether the project's `access.contestantApp` is the JSON boolean `false`; a missing project and a project whose `status` is not `active` are closed. Asked by `invitation_mode_allowed` and `identity_provider_entity_types`; executable by no API role |
| validate_answers_jsonb()                                                     | 105  | -                | Trigger: smart validation of JSONB answers; a new or changed answer to a draft question, or to a question of a draft category, is refused with OV011 `Question <id> is a draft and takes no answers` for every writer (`private.question_is_draft`, asked before its RLS-scoped lookup); an unchanged stored answer is kept; a new value outside a limit of its question is refused with OV025 (`private.answer_outside_limit`, or `validate_answer_value` for a ranking), DETAIL the JSON `{"questionId", "limit"}` |
| validate_question_choices()                                                  | 103  | -                | Trigger: choice-type questions have at least two object choices with ids, unique as JSON values (1 and 1.0 collide; checked on insert and on a change of choices, and on every write of a ranking); a ranking question's ids are strings that `private.blank_trimmed` does not trim to empty, and its minSelections/maxSelections whole numbers with 1 <= minSelections <= maxSelections <= n; a multiple-choice question's minSelections a whole number >= 0, maxSelections >= 1 and minSelections <= maxSelections; the values of a singleChoiceOrdinal question's choices all rise or all fall (OV027, on insert and on a change of type or choices) |
| private.list_outside(jsonb, jsonb) -> boolean                                | 103  | IMMUTABLE        | (00124) Whether the first list names something the second does not. A null or empty list names everything and is never outside, and nothing is outside a null or empty outer list |
| private.question_outside_category(questions, question_categories) -> boolean | 103  | IMMUTABLE        | (00130) Whether any of a question's four lists is outside the category's (`private.list_outside`): the one comparison both triggers below ask |
| enforce_question_within_category()                                           | 103  | SECURITY DEFINER | (00124) Trigger: refuses with `OV028` a question whose list of elections, election rounds, constituencies or entity types names something its category's list does not. Judged on insert and when the category or one of the four lists changes, so a question stored outside its category stays editable until then (99zf-question-within-category.test.sql) |
| enforce_category_holds_questions()                                           | 103  | SECURITY DEFINER | (00124) Trigger: refuses with `OV028` a change of a category's lists that would leave one of its questions outside them. Looks only at the questions that were inside the lists before the change |
| cascade_question_delete_to_jsonb_answers()                                   | 105  | -                | Trigger: removes orphaned answer keys on question delete                                                           |
| validate_question_type_change()                                              | 105  | -                | Trigger: prevents a change of type, choices or a ranking or multiple-choice question's custom_data minSelections/maxSelections that would invalidate stored answers; the multiple-choice arm refuses only an answer that fits the old effective bounds (or the old type was not multiple choice) and not the new ones (`private.multiple_choice_selection_fits`); empty selections and loosening pass. Every refusal OV012 |
| effective_selection_bounds(jsonb, jsonb, numeric, numeric) -> (min_selections, max_selections) | 011 | IMMUTABLE | `(choices, custom_data, default min, default max)`: the data model's `getEffectiveSelectionBounds`, each bound clamped to the choice count. Asked by `validate_answer_value`'s ranking branch and `private.multiple_choice_selection_fits` |
| private.multiple_choice_selection_fits(jsonb, jsonb, jsonb) -> boolean       | 011  | IMMUTABLE        | `(value, choices, custom_data)`: whether a multiple-choice answer's distinct selections lie in the effective bounds (`effective_selection_bounds` with defaults 1 and n, the least at least 1); false for null, non-array and empty values. Asked by `validate_question_type_change`; answers are not bound-checked at write time |
| validate_question_category_project()                                         | 103  | SECURITY DEFINER | Trigger: on questions, the category must be of the question's project; on question_categories, a category holding questions does not move project. 23514 for every writer. EXECUTE revoked from PUBLIC, anon, authenticated |
| enforce_row_version()                                                        | 010  | -                | Trigger (INVOKER) on the nine content tables an admin edits: an UPDATE naming `updated_at` must name the stored value (OV007 `<table>: the row has changed since it was read`; 22023 for NULL) |
| custom_access_token_hook(jsonb)                                              | 301  | STABLE           | Projects public.grants into the JWT `grants` claim, which the frontend's app-entry gates read; no RLS decision reads it |
| send_email_hook(jsonb)                                                       | 301  | IMMUTABLE        | The mail hook: takes every mail the auth service would send and sends none; executable by `supabase_auth_admin` alone |
| private.caller_password_set()                                                | 301  | SECURITY DEFINER, STABLE | Whether the caller's own account holds a password; NULL with no caller; executable by `authenticated` alone; read by `get_caller_account_state` |
| private.caller_pending_email_taken()                                         | 301  | SECURITY DEFINER, STABLE | Whether the address awaiting confirmation on the caller's own account (`auth.users.email_change`) is another account's address (`private.account_ids_with_email`); false with no caller or no pending address; executable by `authenticated` alone; read by `get_caller_account_state` |
| private.account_ids_with_email(text) -> SETOF uuid                           | 301  | SECURITY DEFINER, STABLE, ROWS 1 | The accounts whose address, lower-cased under the nil instance id, equals the argument trimmed and lower-cased (`users_instance_id_email_idx`); no row for NULL. The one lookup of an account by address: `caller_pending_email_taken`, `email_holds_grant_in_project`, `identity_account_find`, `admin_link_request` and `admin_address_change_check` ask it. Executable by no role, the service role included |
| private.nominations_listed_under(uuid[])                                     | 301  | SECURITY DEFINER, STABLE | Whether a nomination outside the given ids is listed under one of them; false for NULL or an empty array; executable by `authenticated` alone; asked by `set_entity_nominations` before its delete, which then refuses with OV005 |
| private.user_password_set(uuid)                                              | 301  | SECURITY DEFINER, STABLE | Whether an account holds a password; executable by no API role; called by `caller_password_set` |
| private.registration_mode_allowed_in(jsonb, text, text)                      | 301  | IMMUTABLE        | The registration-mode rule over stored settings, an entity type and a mode: true when `access.contestantEditing` is not `locked`, `contestantApp.servedEntityTypes` is valid and the type's `registrationModes` holds the mode; reads no table; executable by no API role |
| private.contestant_app_served_entity_types_valid(jsonb) -> boolean           | 106  | IMMUTABLE        | Whether the stored `contestantApp.servedEntityTypes` is absent, JSON null, or a map of at least one key from `candidate`, `organization`, each value `{ registrationModes }` with modes from `identity_provider`, `email`, `code`, and `contestantApp` holds no member beside `questions`, `nominations` and `servedEntityTypes`; asked by `get_public_app_settings` and `registration_mode_allowed_in` |
| private.stored_settings_schema(), private.stored_customization_schema() -> json | 311 | IMMUTABLE | The app's `StoredSettingsSchema` and `StoredCustomizationSchema` as JSON Schema. GENERATED: `yarn workspace @openvaa/app-shared generate:stored-shape` after changing either, then a migration that replaces the function; executable by no API role |
| private.contestant_editing_in(jsonb) -> text                                 | 106  | IMMUTABLE        | The stored `access.contestantEditing` when it is the JSON string `open`, `nominationsLocked` or `locked`, NULL for any other value; reads no table; the one parse of the key, asked by `project_contestant_editing`, `registration_mode_allowed_in`, `storage_path_can` and `get_public_app_settings`; executable by no API role |
| private.registration_mode_allowed(uuid, text, text)                          | 301  | SECURITY DEFINER, STABLE | The rule over one project's settings row; false for a project with no row; executable by no API role                |
| identity_provider_entity_types(uuid) -> text[]                               | 301  | SECURITY DEFINER, STABLE | `candidate`, `organization` (that order) where `registration_mode_allowed` holds with the mode `identity_provider`; empty while the Contestant App is closed, for no settings row, an unknown and a null project. Asked by `identity-callback` before any write. EXECUTE: `service_role` only |
| grant_role_permissions(grant_scope_type, grant_role_type, entity_type)       | 301  | IMMUTABLE        | The role x permission matrix, encoded ONCE                                                                         |
| user_can(grant_scope_type, uuid, grant_permission, entity_type DEFAULT NULL) | 301  | SECURITY DEFINER | THE authority question; reads the caller's rows of `public.grants` for `(SELECT auth.uid())`, never the token's claim, so a deleted grant is denied at once, and resolves them downward; the entity type is required at entity scope |
| user_has_account_grant(uuid)                                                 | 301  | SECURITY DEFINER | Grant EXISTENCE on an account or a project it owns, read from the caller's rows of `public.grants`, never the token's claim |
| private.is_child_nominee(entity_type, uuid, entity_type, uuid)               | 301  | SECURITY DEFINER | The one-hop parent -> child nomination reach, typed on both sides                                                  |
| project_open_for_voters(uuid)                                                | 301  | SECURITY DEFINER | The project-level anon visibility sub-rule: `open_for_voters AND status = 'active'`, false for a missing project |
| project_default_locale(uuid)                                                 | 301  | SECURITY DEFINER | The project's `default_locale` for anon and authenticated (NULL for a missing project); the frontend's one source of the project's default locale |
| project_locale_settings(uuid) -> jsonb                                       | 512  | SECURITY DEFINER, STABLE | `{defaultLocale, locales}` of a project for anon, authenticated and the service role: `locales` the stored subset in its stored order, a JSON null when the project stores none (every supported locale); SQL NULL for a missing project. `96-project-locales.test.sql` |
| project_for_host(text) -> uuid                                               | 306  | SECURITY DEFINER | The project a host serves, for anon and authenticated: the one host lookup. Normalises its argument (trim, lower-case, port and trailing dots stripped); NULL for an unknown host, an unverified host, a host of an archived project and a NULL or empty argument; a suspended project still resolves |
| project_primary_host(uuid) -> text | 306 | SECURITY INVOKER, STABLE | The host a project's own links use, for the Edge Functions' service-role clients in host mode: the primary host when it is verified and the project is not archived; NULL for an unverified primary, a project with no host, an archived project, an unknown project and a NULL argument; a suspended project's host is answered. EXECUTE is `service_role`'s alone (revoked from PUBLIC, anon, authenticated) |
| get_public_app_settings(uuid)                                                | 106  | SECURITY DEFINER | Eight stored settings of a project for a reader with no row access (`footer.showCredit`, `access.contestantApp`, `access.contestantEditing`, the served entity types with their registration modes, `analytics.trackEvents`, `analytics.enabled`, `analytics.consentMode`, `analytics.visitIdMode`) and the ten branding members of its `customization` (`theme`, `font`, `favicon`, `publisherLogo`, `publisherName`, `poster`, `contestantPoster`, `adminPoster`, `shareImage`, `partnerLogos`); a value is answered as stored when acceptable (a branding member: an object, an array for the partner logos, or a JSON null for those and the six images), else `"invalid"`; read by the closed project's entry screens and the analytics relay; no policy calls it |
| effective_contestant_editing(uuid) -> text                                   | 301  | SECURITY DEFINER, STABLE | `private.project_contestant_editing` for anon and authenticated: the contestant editing the database applies, `locked` for a project whose status is not `active` and for an unknown one. Read by the frontend with every settings read; no policy calls it. `87-project-status.test.sql` |
| private.entity_has_confirmed_nomination(entity_type, uuid, uuid)             | 301  | SECURITY DEFINER | The nomination-level anon visibility sub-rule: a confirmed nomination of the entity |
| private.nomination_ready(uuid) -> boolean                                    | 301  | SECURITY DEFINER, VOLATILE | Whether that nomination and its entity are both confirmed, so one under it may be; NULL for NULL and for an unknown id. Locks both rows FOR SHARE. Asked by `enforce_nomination_confirmation`, `unconfirm_nominations_under` and `create_invitations`; authenticated and service_role hold EXECUTE |
| private.nominations_confirmed_under(uuid) -> integer                         | 301  | SECURITY DEFINER, STABLE | How many confirmed nominations are under that one, at any depth, which lose their confirmation with it. Asked by `enforce_nomination_confirmation` (`OV019`) and the reads that answer `confirmed_under`; authenticated and service_role hold EXECUTE |
| private.question_category_is_draft(uuid)                                     | 301  | SECURITY DEFINER, STABLE | Whether a question category is a draft; true for an id no category holds. Asked by `private.question_hidden_as_draft`; anon, authenticated and service_role hold EXECUTE |
| private.question_hidden_as_draft(boolean, uuid)                              | 301  | STABLE | `(draft, category_id)`: the draft rule, a question's own flag or its category's (`private.question_category_is_draft`). Asked by the two question SELECT policies, `get_questions`, `private.question_is_draft` and `storage_path_is_public`; anon and authenticated hold EXECUTE |
| private.answer_outside_limit(jsonb, question_type, jsonb) -> text             | 011  | IMMUTABLE        | `(value, type, custom_data)`: the setting an answer's value is outside (`min`, `max`, `maxlength`, `maxItems`, `maxSelections`), or NULL |
| private.question_is_draft(uuid, uuid)                                        | 301  | SECURITY DEFINER, STABLE | `(p_question_id, p_project_id)`: whether that question of that project is a draft or in a draft category; false for an id the project does not hold. Asked by `validate_answers_jsonb`; anon, authenticated and service_role hold EXECUTE |
| private.question_change_rechecks_answers(question_type, jsonb, jsonb, question_type, jsonb, jsonb) -> boolean | 105 | IMMUTABLE | `(old type, old choices, old custom_data, new type, new choices, new custom_data)` (00037): whether a question change re-validates its stored answers -- the type or the choices change, or, for a `preferenceOrder` or `multipleChoiceCategorical` question after the change, `custom_data.minSelections` or `maxSelections`. Asked by `validate_question_type_change` and `admin_question_answers_fit`; anon, authenticated and service_role hold EXECUTE |
| private.question_stored_answers(uuid, uuid) -> TABLE (entity_type text, entity_id uuid, answer jsonb, is_test boolean) | 105 | STABLE | `(p_project_id, p_question_id)` (00037, `is_test` in 00130): every stored candidate and organization answer to one question, under the caller's row-level security, with whether the entity is a test contestant. Read whole by `validate_question_type_change` and `admin_question_answers_fit`, and without the test rows by the two content rules of `532-content-rules.sql`, so a test answer asks for no confirmation (`OV020`); anon, authenticated and service_role hold EXECUTE |
| private.answer_misfit_reason(jsonb, question_type, jsonb, jsonb, question_type, jsonb, jsonb) -> text | 105 | STABLE | `(answer, old type, old choices, old custom_data, new type, new choices, new custom_data)` (00037): NULL when one stored answer fits the new values (`validate_answer_value`, plus the multiple-choice bounds arm through `private.multiple_choice_selection_fits`), otherwise the reason as text; never raises. Reads no table. Asked by `validate_question_type_change` and `admin_question_answers_fit`, so the two agree; anon, authenticated and service_role hold EXECUTE |
| private.caller_entity_ids(uuid, entity_type)                                 | 301  | SECURITY DEFINER | The ids of the caller's own `(entity, <type>, <id>, editor)` grants whose entity lies in the given project          |
| private.second_factor_owed() -> boolean | 301 | SECURITY DEFINER, STABLE | Whether the caller must give a second factor and has not: `private.second_factor_required()`, and a token below `aal2` or, for a connected program, `program_access.allowed_with_second_factor` false. `private.session_gave_second_factor()` is the one test of the token's level. `user_can` and `user_has_account_grant` then count the caller's entity grants alone |
| private.caller_gave_second_factor() -> boolean | 301 | SECURITY DEFINER, STABLE | Whether the caller gave a second factor: a token at `aal2`, or for a connected program's token `program_access.allowed_with_second_factor`. |
| private.contestant_second_factor(uuid) -> text | 301 | SECURITY DEFINER, STABLE | What a project asks of its contestants at sign-in: `off`, `optional` or `required`, the stricter of the app setting `access.contestantSecondFactor` and `deployment_settings.contestant_second_factor`. |
| private.contestant_second_factor_owed(uuid) -> boolean | 301 | SECURITY DEFINER, STABLE | Whether the caller gave no second factor and the project asks one: always under `required`, with a verified factor under `optional`. `user_can` then counts no entity grant in the project and `private.caller_entity_ids` names none. |
| private.second_factor_required() -> boolean | 301 | SECURITY DEFINER, STABLE | Whether the caller is one who must give a second factor, given or not: a verified factor, or `private.deployment_requires_second_factor()` (a global grant, or `deployment_settings.admin_second_factor` = `all`). `get_caller_second_factor()` answers `{enrolled, owed, required}`, `required` being the latter, and with a project `contestant_owed` too |
| private.program_project_ids() -> uuid[] | 531 | SECURITY DEFINER, STABLE | The projects chosen for the calling program that have the feature `connected_programs` on; an empty array when there are none. Asked by the `program_reach` policies |
| storage_path_can(grant_scope_type, text, text, text, storage_verb)           | 400  | SECURITY DEFINER | The storage authority question, asked of a PATH. An entity-scope write is refused while the project's `access.contestantEditing` is `locked` (read through `private.contestant_editing_in`, so no definer call is nested) and while the project's `status` is not `active` (read inline); a read and a project-scope write are not. A read of a draft category's, a draft question's or a draft category's question's file asks `project.edit_questions` |
| storage_path_is_public(text, text, text)                                     | 400  | SECURITY DEFINER | The storage visibility question, asked of a PATH; a draft category's, a draft question's and a draft category's question's files are not public |
| private.platform_request() -> (base_url text, headers jsonb)                 | 400  | invoker, STABLE  | No API role: the platform's URL and the key header of a database-sent request, both NULL without a config row      |
| private.edge_function_request(text, jsonb, integer)                          | 400  | SECURITY DEFINER | `(p_function, p_body, p_timeout_ms)`. No API role: queues one `pg_net` POST to an Edge Function with the headers of `private.platform_request`; asked by `private.support_notify_enqueue` and `private.mailing_run` |
| private.delete_files_of_deleted_projects(uuid) | 400 | SECURITY DEFINER | Asks for the deletion of every object whose first path segment names a project that does not exist; run by the trigger of a deleted project and by the daily job of `600-scheduled-clean-up.sql` |
| private.remove_left_over_users() | 309 | SECURITY DEFINER | Deletes the sign-in users noted in `private.user_removals` at least 30 days ago that hold no grant and have no open invitation; run by the daily job of `600-scheduled-clean-up.sql` |
| count_mail(uuid, text, boolean) | 525 | SECURITY DEFINER | service_role only: adds one sent or failed mail to `private.mail_counts`; called by `sendLogged` of the Edge Functions |
| delete_storage_object(text, text)                                            | 400  | SECURITY DEFINER | Deletes storage file via pg_net HTTP                                                                               |
| request_upload_slot(entity_type, uuid, text, text) -> jsonb | 400 | SECURITY DEFINER | An entity's editor asks where to upload one image for a field (`image`, or an image question's id): returns `{path, maxBytes}`, 20 MiB or the question's lower `custom_data.maxUploadBytes` (a whole number from 1 to 20971520, which the trigger `validate_question_upload_limit` on `questions` holds an image question to, 22023); one open slot per entity and field, 10 minutes; an earlier slot's row is kept while the entity's row names its path |
| delete_own_account() -> void | 534 | SECURITY DEFINER | A user deletes their own sign-in account with its grants, identifiers and invitations; the entities stay. Refuses the last `admin` of the deployment, of an account, or of a project whose account has no admin, and a holder of a grant wider than one entity whose session owes a second factor, and a caller who owes the second factor of a project they hold an entity grant in (`private.contestant_second_factor_owed`) (42501) |
| run_retention() -> jsonb | 534 | SECURITY DEFINER, service role | The daily clean-up (`private.run_retention`, also the pg_cron job `openvaa-run-retention`): fixed periods for tickets, throttle rows and unused upload slots; the five `retention_*_days` periods of `private.deployment_settings`, unset by default, for feedback, closed invitations, accounts with no access, audit log rows and ended mailings; and `private.delete_contestant_data_due`, which deletes the contestants, their invitations and their left-over accounts of a project whose `privacy.deleteContestantDataOn` is reached. From that date `private.project_contestant_app_closed` is true for the project |
| private.upload_slot_open(text) | 400 | SECURITY DEFINER | The caller holds an unexpired slot for the path; a conjunct of the two entity-scope insert policies on storage.objects |
| private.enforce_upload_limits() | 400 | trigger on storage.objects | At a slot's path: refuses an object over the slot's size or of a type other than an image. Outside a slot, an administrator's upload: refuses a type that is not an image, a font, a PDF or a video, and one over its limit (an SVG image 1 MiB, a font 2 MiB, everything else 20 MiB). SQLSTATE 22023 |
| private.validate_upload_slot_field() | 400 | trigger on the four entity tables (insert, and update of `image` or `answers`) | A slot's path may be stored only in the field and entity it was issued for; the files a row names are walked by `public.referenced_storage_fields(jsonb)` |
| validate_entity_size() | 011 | trigger on the four entity tables | Byte limits on names (400), name/short_name/color/image/subtype (4 KiB), info and custom_data (64 KiB), one answer (64 KiB), all answers (1 MiB); judges only a changed column; SQLSTATE 22001 `entity_too_large:` |
| cleanup_entity_storage_files()                                               | 400  | SECURITY DEFINER | Trigger: deletes storage files on entity DELETE                                                                    |
| cleanup_old_image_file()                                                     | 400  | SECURITY DEFINER | Trigger: deletes old image file on UPDATE                                                                          |
| enforce_external_id_immutability()                                           | 500  | -                | Trigger: prevents external_id changes once set                                                                     |
| resolve_external_ref(jsonb, text, uuid)                                      | 501  | -                | Resolves external_id reference to UUID                                                                             |
| private.resolve_project_ref(jsonb, text, uuid) -> uuid                       | 501  | -                | `resolve_external_ref`, but NULL for a row outside the given project; asked by `bulk_import` for the two join link keys and the scope keys. authenticated and service_role hold EXECUTE |
| bulk_import(jsonb)                                                           | 501  | SECURITY INVOKER | Bulk upsert via external_id; skips `id`, `created_at`, `updated_at` and, on `nominations`, `entity_type`; writes the two constituency join tables from the link keys `constituency_groups` (elections) and `constituencies` (constituency groups) before nominations; resolves the scope keys `elections` and `constituencies` on question categories and questions in the item's project into `election_ids` / `constituency_ids` before the upsert (`[]` = all, absent = unchanged; a non-array, another project's row or the key beside its id column is refused) |
| bulk_delete(jsonb)                                                           | 501  | SECURITY INVOKER | Bulk delete by prefix/ids/external_ids                                                                             |
| account_access_mail_settings(uuid) -> jsonb                                  | 502  | invoker, STABLE, PL/pgSQL | `{defaultLocale, locales, overrides, branding, senderName, adminContact}` of a project for the account-access mails: `locales` the stored `projects.locales`, a JSON null for no subset (every supported locale); `overrides` only the `dynamic.appName` and `accountAccess.*` keys of `app_settings.customization.translationOverrides`, object values with string members only; `branding` is exactly `{lightTheme, lightLogoPath, lightLogoPathByLocale}`, the light theme inputs `customization.theme.light` when an object and the light logo's storage path `customization.publisherLogo.path` when a string, each JSON null otherwise, and the string `path` of each `customization.publisherLogo.byLocale` member by locale, `{}` for none (types checked only; the Edge Functions validate the values), and no other customisation member; `senderName` the stored `mail.senderName` when it is a string of 1 to 64 characters (`char_length`) with no control character, none of `<`, `>`, `"`, backslash, and not blank (the rule of `isMailSenderName`), else null; `adminContact` the answer of `project_admin_contact` (explicit `admin.email` or null, never an opted-in admin). NULL for an unknown project, empty `overrides` and null `branding` members with no settings row. PL/pgSQL so the call to `project_admin_contact` (512) resolves at run time. The mailing functions send as them: `mailIdentity` (`apps/supabase/supabase/functions/_shared/mailTransport.ts`) puts `senderName` on the From address and gives `adminContact`, else `MAIL_REPLY_TO`, as Reply-To; a support notice replaces that Reply-To with the reporter's verified address or none. EXECUTE: `service_role` only; outside the definer censuses of `07-rpc-security.test.sql`; pinned by `63-candidate-mail-locale.test.sql` and `78-account-mail-branding.test.sql`; two-project tests `95-per-project-settings.test.sql` and `96-project-locales.test.sql` (the subset) |
| get_nominations(uuid, uuid, uuid, boolean, integer)                          | 503  | SECURITY INVOKER | Nominations with entity data; `p_project_id` required                                                              |
| merge_question_custom_data_locale(uuid, text, jsonb, timestamptz DEFAULT NULL) -> jsonb | 504 | SECURITY INVOKER | `(p_question_id, p_locale, p_patch, p_expected_version)`. Writes one locale's entry of each locale-keyed `custom_data` key that `p_patch` names, keeps the other locales, and returns the new `custom_data`. With `p_expected_version`, the `updated_at` the caller read, a question changed since is OV007; without it no version is checked. 22023 for a blank locale or a patch that is no object. EXECUTE: not `anon` |
| get_questions(uuid, uuid, uuid, integer) -> jsonb                            | 505  | SECURITY INVOKER | `{ categories, questions }` of one project, filtered on election, constituency and round; draft categories, draft questions and every question of a draft category are excluded for every caller, so an administrator's voter app shows what anon sees |
| admin_question_answer_counts(uuid) -> TABLE (question_id, candidate_count, organization_count) | 505 | SECURITY INVOKER, STABLE | One row per question of the project, drafts included; `project.edit_questions` evaluated once, no row (never an error) otherwise; EXECUTE authenticated only. A count is the number of entities, test contestants left out, holding an answer entry for the question — the key is present, so an empty-array entry counts, unlike the data model's `isAnswered`; assumption A4 (whether that is the count an administrator expects) is open for the operator |
| admin_reorder_questions(uuid, jsonb, jsonb, jsonb) -> void | 505 | SECURITY INVOKER, VOLATILE | `(p_project_id, p_order, p_order_keys, p_moved DEFAULT '[]')` (00036, 00122). `p_moved` = `[{id, from}, ...]`: each question `p_order` lists under another category than its stored one, with that stored one; an unsaid or wrongly said move is OV013, a malformed one 22023, and a move of an answered question to a category of another type OV020 unless the request confirms it. `p_order` = `[{category_id, question_ids: [...]}, ...]`: every category of the project once and, in each, every question of that category once, in the new order. `p_order_keys` = `{categories: [{id, sort_order}], questions: [{id, sort_order}]}`, only the rows that move, both lists present. Refusals, all before any write: 42501 without `project.edit_questions`; 22023 for a `p_order` of another shape or an id that is not a uuid, and for a `p_order_keys` of another shape, an order key that is not a JSON number or is out of `double precision` range, an id named twice in one list, or an id `p_order` does not name in that role; OV013 (`question set changed`) when the set differs from the stored one (missing, extra, duplicated, another project's, or under another category), and OV013 when the order the order keys give (new key, else stored; `sort_order NULLS LAST, id`; questions within each category) is not `p_order`. Rows are locked FOR UPDATE before the comparisons; only rows whose order key changes are written, and a `ROW_COUNT` shortfall on either UPDATE (an RLS-hidden row) refuses the whole call with 42501. EXECUTE authenticated only |
| admin_save_questions(uuid, jsonb) -> jsonb | 505 | SECURITY INVOKER, VOLATILE | `(p_project_id, p_questions)` (00122). `p_questions` = `[{id, updated_at, <column>: ...}, ...]`, the columns those an editor sets. Changes every question over its version, all or none, and answers the new version of each by its id. 42501 without `project.edit_questions` or for a question outside the project; 22023 for another shape, a question named twice or another column; OV007 for a question changed since; else what the triggers of `questions` refuse. EXECUTE authenticated only |
| admin_question_answers_fit(uuid, jsonb) -> TABLE (external_id text, fits boolean) | 505 | SECURITY INVOKER, STABLE | `(p_project_id, p_questions)` (00037). `p_questions` = `[{external_id, type, choices, custom_data}, ...]`; a left-out key stands for the stored value, a JSON null for no value. One row per element naming a question of the project, drafts included, in submitted order; an unknown external id answers no row. `fits` is true when the change re-validates nothing or no stored candidate or organization answer gets a reason from `private.answer_misfit_reason`, so `true` is an update the answer guard accepts and `false` one it refuses with OV012. Writes nothing and locks nothing. No row (never an error) without `project.edit_questions`; 22023 for a `p_questions` that is not an array of objects with a text `external_id` and, when given, a known `type`. EXECUTE authenticated only |
| admin_import_questions(uuid, jsonb, jsonb) -> jsonb | 505 | SECURITY INVOKER, VOLATILE | `(p_project_id, p_data, p_versions)` (00037). `p_data` = `{question_categories: [...], questions: [...]}`, either optional: bulk_import items without a project, references by `{external_id}` (`category`) or arrays of them (`elections`, `constituencies`; a JSON null writes `[]`, all). `p_versions` = `[{kind: 'category' \| 'question', external_id, updated_at \| null}, ...]`, one entry for every item. Refusals, all before the first write: 42501 without `project.edit_questions`; 22023 for a malformed `p_data` or `p_versions`, an item naming `project_id`, `id`, `image`, `created_at`, `updated_at`, `category_id`, `election_ids` or `constituency_ids`, or an item with no version entry; OV007 (`<kind> <external_id> changed since the preview`) for a version that differs from the stored row, names a row the project lacks, or is null for a row that exists, compared after the project's categories and then questions are locked FOR UPDATE in id order. Stamps `p_project_id` on every item, completes an item for a stored question with the stored `type`, category, `choices` and `custom_data` it leaves out, and returns one `bulk_import` call's counts; a refusal from bulk_import or a trigger (OV012) aborts the whole call. EXECUTE authenticated only |
| private.publish_lacks(jsonb, text[]) -> jsonb | 532 | IMMUTABLE | `(p_row, p_locales)`: what a question or category lacks before it may be published, as an array of reasons |
| private.question_meaning_changed(questions, questions) -> boolean | 532 | SECURITY DEFINER, STABLE | Whether an update alters what the question's stored answers mean |
| private.question_reworded(questions, questions) -> boolean | 532 | SECURITY DEFINER, STABLE | Whether an update rewords, or clears in a locale, the question's name or background; adding a missing translation does not count |
| private.project_feature_enabled(uuid, text) -> boolean | 115 | SECURITY DEFINER, STABLE | Whether a project has a feature keyword on, read from `private.effective_project_features` (524), so what its plan or its account's limits leave out is off |
| private.project_offered_locales(uuid) -> text[] | 532 | SECURITY DEFINER, STABLE | The locales a project offers, its default first: its list, else `supported_locales`, else its default alone |
| private.project_locale_list(uuid) -> text[] | 521 | SECURITY DEFINER, STABLE | The project's stored locales, else `supported_locales`; NULL when neither is stored. Asked by `private.project_offered_locales`, `private.mailing_locale` and `admin_save_mailing` |
| private.require_known_scope(uuid, jsonb, jsonb, jsonb, jsonb) -> void | 532 | SECURITY DEFINER, STABLE | `(p_project_id, p_before_elections, p_elections, p_before_constituencies, p_constituencies)`: raises 23503 when a scope gains an id that is no election or constituency of the project; an unknown id already stored may stay |
| private.content_rule_question(), _category(), _job(), _locales() | 532 | SECURITY DEFINER | The AFTER triggers `enforce_content_rule`, `enforce_job_feature` and `enforce_supported_locales`, which raise OV020 to OV023; those of a question and of a category also raise 23503 for an unknown scope id |
| private.set_job_author() | 532 | SECURITY DEFINER | The BEFORE trigger `set_job_author` on `admin_jobs`: a signed-in user's job carries that user's address, whatever the insert says, and no update changes it |
| admin_save_structure_row(uuid, text, uuid, jsonb, timestamptz) -> jsonb | 514 | SECURITY INVOKER, VOLATILE | `(p_project_id, p_collection, p_id, p_values, p_expected_version)` (00058). Creates (`p_id` NULL) or saves one row of elections, constituency_groups or constituencies with its links: `constituency_group_ids` and `constituency_ids` in `p_values` are the row's whole set. Answers `{id, updated_at}`; saving links alone gives a new version. 42501 without `project.edit_structure`, 22023, P0002, OV007, 23514, OV014, OV015 |
| admin_move_constituencies(uuid, uuid, jsonb) -> void | 514 | SECURITY INVOKER, VOLATILE | `(p_project_id, p_parent_id, p_rows)` (00130). Gives every constituency of `p_rows` = `[{id, updated_at}]`, each over its version, the parent `p_parent_id`, all or none. 42501 without `project.edit_structure`, 22023 (another shape, or one named twice), 23514 (the parent is no constituency of the project), P0002, OV007, OV014 |
| admin_structure_deletion(uuid, text, uuid) -> jsonb | 514 | SECURITY INVOKER, STABLE | What a delete does: `{nominations, links, constituencies, scopes, stranded_nominations, sole_scopes}`; the last two stand in its way |
| admin_delete_structure_row(uuid, text, uuid, jsonb) -> void | 514 | SECURITY INVOKER, VOLATILE | Deletes the row when `admin_structure_deletion` still answers `p_expected` (OV007 otherwise; 23503 for a stranded nomination or a sole scope), and takes its id out of the scopes it shares |
| admin_save_entity(uuid, text, uuid, jsonb, timestamptz) -> jsonb | 515 | SECURITY DEFINER, VOLATILE | `(p_project_id, p_collection, p_id, p_values, p_expected_version)` (00059). Creates (`p_id` NULL) or saves an organization, candidate, faction or alliance; `answers` is merged by question id, a JSON null removing one. Answers `{id, updated_at}` and records the audit rows. 42501 without `project.edit_entities`, 22023, P0002, OV007, and the tables' own checks |
| admin_entity_deletion(uuid, text, uuid) -> jsonb | 515 | SECURITY DEFINER, STABLE | What a delete does: `{answers, nominations, factions, accounts, invitations, listed_nominations}`; the last stands in its way |
| admin_delete_entity(uuid, text, uuid, jsonb) -> void | 515 | SECURITY DEFINER, VOLATILE | Deletes the entity when `admin_entity_deletion` still answers `p_expected` (OV007 otherwise; 23503 while others' nominations are listed under one of its own) and records `entity.delete` |
| admin_save_nomination(uuid, entity_type, uuid, uuid, jsonb, timestamptz) -> jsonb | 516 | SECURITY INVOKER, VOLATILE | (00060) Adds (`p_id` NULL) or edits one nomination of an entity of any type; a parent without a nomination at the contest gets an unconfirmed one. Answers `{id, updated_at, parents_created}` and records `nominations.write`. 42501, 22023, P0002, 23505, 23514, OV005, OV007, OV008, OV016 |
| admin_delete_nomination | 516 | SECURITY INVOKER, VOLATILE | Removes one nomination; OV005 while others are listed under it, OV007 when it was written since |
| private.require_inviting(uuid, entity_type, text) -> void | 523 | SECURITY DEFINER | Refuses a caller who may not invite (42501), another entity type (22023) and a registration mode the project does not allow (OV017) |
| admin_create_codes(uuid, entity_type, uuid[], ...) -> jsonb | 523 | SECURITY DEFINER, VOLATILE | One registration code for each of 1 to 1000 candidates or organizations; `skip`, `replace` or `add` where one can be reached already. The code is in the answer alone. OV017 where the mode is off |
| admin_create_contestant(uuid, text, jsonb, jsonb, jsonb) -> jsonb | 523 | SECURITY INVOKER, VOLATILE | Creates a candidate or organization with its nomination and its invitation, all or nothing |
| admin_invitation_counts(uuid, entity_type, uuid[]) -> jsonb | 523 | SECURITY DEFINER, STABLE | Counts of the named contestants with an account, a code, an invitation by email, and the addresses an announcement goes to |
| admin_entity_reach(uuid) -> jsonb | 517 | SECURITY DEFINER, STABLE | (00061) The ways of inviting a project allows by type, and its candidates and organizations with an account or an open invitation, with the address. 42501 without `project.edit_entities` |
| admin_import_entities(uuid, jsonb, jsonb) -> jsonb | 517 | SECURITY INVOKER, VOLATILE, `statement_timeout` 50 s | (00061) Writes organizations, alliances, factions and candidates with answers, nominations and invitations in one version-checked call. Answers the counts and the codes made. 42501, 22023, OV007 and what the functions it calls refuse |
| admin_import_project(uuid, jsonb, jsonb) -> jsonb | 517 | SECURITY INVOKER, VOLATILE, `statement_timeout` 50 s | (00061) `admin_import_structure`, `admin_import_questions` and `admin_import_entities` in that order, each for the collections `p_data` holds |
| private.jsonb_with_member(jsonb, text[], jsonb) -> jsonb | 518 | invoker, IMMUTABLE | (00062) A JSON object with one member set or, for NULL, removed at a path, with the objects the removal empties |
| admin_save_app_settings(uuid, jsonb, jsonb) -> void | 518 | SECURITY INVOKER, VOLATILE | (00062) Sets and removes members of `app_settings.settings` by path and keeps every other member. 42501 without `project.edit_app_settings`, 22023, OV007 when an expected value changed, 23514 from `enforce_app_settings_shape` |
| admin_save_project_settings(uuid, jsonb, jsonb) -> void | 518 | SECURITY INVOKER, VOLATILE | (00062) Saves the project's `name`, `open_for_voters`, `locales` and `default_locale`, the last two through `set_project_locales`. 42501 without `project.edit_project_settings`, 22023, P0002, OV007 |
| admin_save_settings(uuid, jsonb, jsonb, jsonb, jsonb) -> void | 518 | SECURITY INVOKER, VOLATILE | (00125) Calls `admin_save_project_settings` and `admin_save_app_settings` with their own arguments in one transaction, so both saves are made or neither; a NULL pair of changes is left out. Not in `private.program_request_kind`: a program previews the two saves one by one. authenticated. |
| mark_getting_started_step(uuid, text, boolean) -> void | 512 | SECURITY DEFINER, VOLATILE | (00126, named in 00130) Adds the step to, or takes it from, the project's `getting_started_done`. 42501 without `project.edit_app_settings`, 22023 for a NULL argument or a step that `private.feature_keywords_valid` refuses |
| admin_save_text_overrides(uuid, jsonb, jsonb) -> void | 519 | SECURITY INVOKER, VOLATILE | (00063) Sets and removes texts of `app_settings.customization.translationOverrides` by key and locale and keeps every other member. A stored blank or non-text counts as none. 42501 without `project.edit_app_settings`, 22023, OV007 when an expected text changed, 23514 from `enforce_app_settings_shape` |
| private.contestant_question_counts(uuid, entity_type) -> table | 520 | SECURITY DEFINER, STABLE | (00064) Per entity of a type: the opinion questions asked, how many of them are unanswered and how many required info questions are unanswered, by the Contestant App's rule. EXECUTE for no API role; read by `private.admin_contestant_matches` |
| admin_create_mailing / admin_save_mailing / admin_delete_mailing / admin_list_mailings / admin_get_mailing / admin_stop_mailing / admin_continue_mailing | 521 | SECURITY DEFINER; authenticated only | (00065) A mass mail's draft, list, progress, stop and restart; each asks `project.edit_entities` first; OV007 for a mailing saved or started since |
| admin_mailing_audience / admin_mailing_start | 521 | SECURITY DEFINER; service_role only | Whom a draft goes to now, with a digest (`private.mailing_digest`); the start fixes the recipients and takes the daily limit, or answers `changed`, `empty`, `limit` or `inactive` (a project that is not active) |
| admin_announcement_start(p_actor, p_project_id, p_request_id, entity_type, p_ids uuid[], p_limit) -> jsonb | 521 | SECURITY DEFINER; service_role only | Makes and starts a mailing of the kind `announcement` to the open email invitations of the named contestants, under the request's id; a repeated id answers the first's recipients, a refusal leaves no mailing |
| mailing_claim / mailing_record | 521 | SECURITY DEFINER; service_role only | The next batch of recipients, none while the project is not active; what became of each, and the request for the next run |
| mail_allowance / mail_allowance_left / mail_allowance_take | 521 | SECURITY DEFINER; service_role only | The mails to many in the last 24 hours against the project's limit (the deployment's, or its plan's lower `daily_mails`) and `max_daily_mails` of its account, whichever leaves less; `mail_allowance` says which (`shared`) |
| identity_identifiers_store(p_user_id, p_match_value, p_identifiers jsonb) | 506 | SECURITY DEFINER; service_role only | (00066) Keeps an identity's birth date or other identifier; an identity code is accepted and not kept. Only for the account whose match value is given |
| private.identity_identifiers | 506 | table; RLS on, no policy, no API privileges | One readable value per user and `kind`, with the generated `match_key` = `private.identifier_key(value)`; deleted with the user |
| admin_official_list_data / admin_match_identifiers | 522 | SECURITY DEFINER; authenticated only | (00066) What an official nomination list is compared with; whom its identifiers name, never a stored value. Both ask `project.edit_entities`, `project.edit_nominations` and `nomination.confirm` |
| admin_apply_official_list(p_project_id, p_changes jsonb) -> jsonb | 522 | SECURITY INVOKER; authenticated only | 1 to 500 of confirm, correct, add, create and unconfirm, all or none; a refusal answers the change's place and SQLSTATE |
| admin_add_test_contestants(p_project_id, p_organizations jsonb, p_candidates jsonb) -> jsonb / admin_remove_test_contestants(p_project_id) -> integer | 536 | SECURITY DEFINER; authenticated only | (00128) Creates confirmed test parties and candidates with answers and confirmed nominations in the contests given, at most 300 in a project (`OV030`); needs `project.edit_entities` and `project.edit_nominations`, both asked through `private.require_project_permission`, and the plan feature `try_apps` (`OV109`). The second deletes every test candidate and party and answers how many. `private.entity_is_test(type, id)` tells the mark; `get_nomination_parent_options` offers a test entity only test parties and a real one only real ones |
| admin_create_preview_link(p_project_id, p_name, p_days) -> jsonb / admin_list_preview_links(p_project_id) -> jsonb / admin_remove_preview_link(p_project_id, p_link_id) -> boolean | 537 | SECURITY DEFINER; authenticated only | (00129) The preview links of a project, for `project.edit_entities`, asked through `private.require_project_permission`. Create needs the plan feature `try_apps` (`OV109`), 1, 7 or 30 days (22023), deletes the links that have run out and refuses an eleventh (`OV031`); it answers `{id, secret, expires_at}`, the only time the secret is told. List answers `[{id, name, expires_at, opened, created_at}]` |
| open_preview_link(p_project_id, p_secret) -> jsonb / preview_link_project() -> uuid / project_open_without_preview(p_project_id) -> boolean | 537, 301 | SECURITY DEFINER; anon, authenticated | (00129, 00130) Open counts one opening of a working link of the project (at most 100) and answers `{expires_at}`, or NULL and no count for any other secret, a link of another project included. The 100 bound how many visitors the link's address sets up, not their reading. `preview_link_project` answers the project the request's own link opens, and alone reads the setting `openvaa.preview_link_project`. `project_open_without_preview` is `project_open_for_voters` without the preview: a rule meant for everybody asks it |
| private.preview_links | 537 | table; RLS on, no policy, no API privileges | (00129) `project_id`, `name` (1 to 80), `secret_hash` (SHA-256, unique), `expires_at`, `opened`, `created_by`. Read and written only by the functions above and by `private.admit_preview_link(text)`, which `private.pre_request` calls for a request with the header `x-openvaa-preview` and which sets `openvaa.preview_link_project` for a link that has not run out, however often it was opened; `private.preview_link_admits(uuid)` compares `preview_link_project()` with a project |
| private.mailings / private.mailing_recipients / private.mail_allowance_takes | 521 | tables; RLS on, no policy, no API privileges | A mailing, its `kind` (`message`, or `announcement`, which holds no texts and is never a draft) and its texts; one row per address, hashed, with its status; the mails taken from the limit, each with its account, so that they count after the project is deleted |
| admin_import_structure(uuid, jsonb, jsonb) -> jsonb | 514 | SECURITY INVOKER, VOLATILE | The structure's import in one version-checked `bulk_import` call; a given link list is the whole set, and `parent` may name a row anywhere in the import |
| private.write_content_row(uuid, text, uuid, jsonb, timestamptz, text[]) -> jsonb | 514 | invoker, VOLATILE | Creates or saves one row of a content table over the version it was read with, for the structure's and the entities' save; 22023 for a column its caller does not allow, P0002, OV007 |
| private.require_structure_editing / private.require_entity_editing | 514 / 515 | invoker, STABLE | Refuse a caller without `project.edit_structure` or `project.edit_entities` (42501) and another collection (22023); the second answers the collection's entity type |
| private.import_versions_checked(uuid, jsonb, jsonb, jsonb) -> void | 514 | invoker, VOLATILE | Locks the rows of the given collections and refuses an import planned on other versions (OV007; 22023 for another shape); the check of `admin_import_questions`, `admin_import_structure` and `admin_import_entities` |
| get_entity_basic_data(entity_type, uuid)                                     | 503  | SECURITY DEFINER | Basic data of an entity the caller holds nomination.read on; probes only the named table                           |
| get_user_entities(uuid)                                                      | 503  | SECURITY INVOKER | One `jsonb` object whose `entities` array lists every candidate and organization the caller holds an editor grant on in the given project, and `organization`, only when the caller's identity registered one there, from `private.caller_registered_organization`; one row with an empty array for a caller with none |
| get_caller_account_state() -> jsonb                                          | 503  | SECURITY INVOKER | `{password_set, pending_email_taken}` of the caller's own account, from `private.caller_password_set()` and `private.caller_pending_email_taken()`. EXECUTE: `authenticated` only |
| private.caller_registered_organization(uuid) -> uuid                         | 503  | SECURITY DEFINER, STABLE | The organization id of the caller's row of `private.identity_registrations` in the project; NULL for none, a NULL project and no caller. EXECUTE: `authenticated` only |
| private.nomination_writable(nominations, elections, entity_type) -> boolean  | 503  | SECURITY INVOKER, STABLE | Whether `set_entity_nominations` may write the nomination: its election's current round (null read as 1) and a shape rule of `admitted` or `parent_required` for the type. Stated on each element of `get_entity_nominations` as `writable`. EXECUTE: `authenticated`, `service_role` |
| private.nomination_parent_target(text, uuid, jsonb, text, OUT parent_nomination_id uuid, OUT custom_data jsonb) | 503 | SECURITY INVOKER, IMMUTABLE | `(p_kind, p_stored_parent, p_stored_custom, p_requested_name)`. The parent and custom data a nomination is to hold for a parent of kind `keep`, `other` (sets `requestedParentOrganization`), `entity` or `none` (both remove it); asked by `set_entity_nominations` and `create_invitations`. EXECUTE: `authenticated`, `service_role` |
| get_entity_user_data(uuid, entity_type, uuid)                                | 503  | SECURITY INVOKER | `(p_project_id, p_entity_type, p_entity_id)`. The editable row, `confirmed` included, of one entity in the given project the caller holds an editor grant on or whose project the caller holds `project.edit_entities` on (an administrator acting as the contestant); no row, never a raise, for any other entity |
| get_entity_nominations(uuid, entity_type, uuid) -> jsonb                     | 503  | SECURITY DEFINER | `(p_project_id, p_entity_type, p_entity_id)`. The nominations, confirmed or not, of one candidate or organization in the given project the caller holds an editor grant on, or whose project the caller holds `project.edit_nominations` on, as a `jsonb` array ordered by `sort_order` (nulls last), then `id`. Keys of an element: `id`, `election_id`, `election_name`, `constituency_id`, `constituency_name`, `election_round`, `election_symbol`, `confirmed`, `custom_data`, `updated_at`, `writable` (`private.nomination_writable`), `parent` (JSON null, or `entity_type`, `entity_id`, `name`, `short_name` of the entity the parent nomination nominates). An empty array for an entity with no nomination; `NULL`, never a raise, for a NULL parameter, a faction or an alliance, and any entity the gate refuses. Gate, before any read: `private.caller_entity_ids`, or `project.edit_nominations` on `p_project_id` with `private.entity_project_id(type, id) = p_project_id`; the entity-scope `user_can` is not asked. EXECUTE: `authenticated` only |
| get_nomination_parent_options(uuid, entity_type, uuid, jsonb) -> jsonb       | 503  | SECURITY DEFINER | `(p_project_id, p_entity_type, p_entity_id, p_contests)`. The entities one candidate or organization the caller edits or administers may stand under: for a candidate every confirmed organization of the project, for an organization every alliance, confirmed or not, as a `jsonb` array ordered by `sort_order` (nulls last), then `id`. Keys of an element: `id`, `entity_type`, `name`, `short_name`, `color`, `image`, `nominated` (those of the asked contests at which the option holds a nomination at the election's current round). `p_contests` is a JSON array of `{election_id, constituency_id}`; its length is not bounded. `NULL`, never a raise, for a NULL parameter, a type that is not served, a caller the gate of `get_entity_nominations` refuses, and a malformed `p_contests`. Gate: that of `get_entity_nominations`; the entity-scope `user_can` is not asked, so the editor of a parent organization is refused. EXECUTE: `authenticated` only |
| set_entity_nominations(entity_type, uuid, jsonb, jsonb) -> jsonb             | 503  | SECURITY INVOKER | `(p_entity_type, p_entity_id, p_nominations, p_expected_versions)`. `p_expected_versions` maps the id of every writable nomination, as the caller read it from the elements of `get_entity_nominations` whose `writable` is true, to its `updated_at`; writable nominations that differ from it as stored refuse the call with OV003 before any object is checked (`50-nomination-write-guards.test.sql`); more than 1000 keys are refused with 22023 (`private.nomination_versions_checked`). Every DELETE and UPDATE of a stored row is conditional on the `updated_at` that read saw, and a shortfall on a row the caller reads with another `updated_at` is the same OV003 (`private.nomination_change_raised`; `61-nomination-write-integrity.test.sql`). While the set is validated, before any write, it refuses with 22023 an election that is not of the entity's project, a new or moved object whose `constituency_id` is not a constituency of its election in that project, and an `entity` parent of another project; the nomination trigger `validate_nomination` holds the constituency rule for every other writer (23514). Several nominations of one election are bounded only by `nominations_entity_parent_contest_key` (23505) and `validate_nomination`. Writes the whole set of nominations of one candidate or organization in one call: inserts, updates, deletes what the set leaves out, and creates the nomination of a named parent that has none at the contest. Keys of one object: `id` (optional), `election_id`, `constituency_id`, `election_symbol`, `parent` = `{"kind":"none"}` / `{"kind":"entity","entity_type","entity_id"}` / `{"kind":"other","name"}` / `{"kind":"keep"}`. Writable: the entity's nominations the caller can read for which `private.nomination_writable` holds. Answer: `{"inserted","updated","deleted","unchanged","parents_created"}`. Refusals of its own: 22023 for a malformed argument or object, 42501 for a caller that `user_can` does not answer for the member 'nomination.edit' on the entity, for a caller without `project.edit_nominations` on the project, 42501 `set_entity_nominations: nominations are locked in this project` under `nominationsLocked` and `... editing is locked in this project` under `locked` (asked right after the first, before the set is read), and 42501 for a row that could not be written; the policies', triggers' and foreign key's refusals pass through (23503, 23514, P0001). Forces `validate_nomination_parent_required` as its last statement and sets it back to deferred. `search_path = ''`. EXECUTE: granted to `authenticated` by name; the catalogue also lists `service_role` (Supabase's default privileges), never `anon`. Asks `private.nomination_list_checked` (at most 1000 objects, refused before any object is read), `private.nomination_object_checked` for each object's shape, `private.nomination_parent_target` for the parent and custom data, and `private.parent_nomination_resolved` for an `entity` parent, which asks the project again. A named parent is not held to the options of `get_nomination_parent_options`: an unconfirmed organization of the project is admitted. A call that inserted, updated or deleted a nomination, by a caller not in `private.caller_entity_ids` who holds `project.edit_nominations` and `project.edit_entities`, adds one `nominations.write` audit row naming those ids (both ids of a move, not a parent nomination it created) |
| upsert_answers(entity_type, uuid, jsonb, timestamptz, boolean DEFAULT false) -> jsonb | 503  | SECURITY INVOKER | Atomic answer write guarded by the row's version; the type selects the one table written (`candidate` or `organization`), any other type raises. `p_expected_version` is the `updated_at` the caller read; `p_overwrite` replaces rather than merges. Returns `{ answers, updated_at }`. Refusals in order: 22023 for a NULL version; while the project's `access.contestantEditing` is `locked`, a caller without `project.edit_entities` on the project with OV002 `upsert_answers: answers are locked in this project`; when no row was written, not found for a row the caller cannot read, OV007 `upsert_answers: the entity has changed since it was read` for a row holding another version, 42501 for a row its policies refused. A write that changed an answer, by a caller not in `private.caller_entity_ids` who holds `project.edit_entities`, adds one `answers.write` audit row naming the changed question ids. No other overload exists |
| update_entity_properties(entity_type, uuid, jsonb, timestamptz) -> jsonb | 503  | SECURITY INVOKER | The one writer of an entity's properties, for its editor, an administrator (support desk and act-as) and `admin_nomination_actions`' `approve-name`: a candidate `first_name`, `last_name` (not blank), `short_name`, `image`, `color`, `confirmed`; an organization `name`, `short_name`, `image`, `color`, `confirmed`; guarded by the row's version. Column grants and `enforce_entity_immutability` decide who sets which column. Returns the columns given, as stored, and `updated_at`. Refusals in order: 22023 (NULL version, a key or value the type does not take, a blank name, another entity type), OV002 `update_entity_properties: editing is locked in this project` for a caller without `project.edit_entities`, then as `upsert_answers` (not found, OV007, 42501); `enforce_entity_immutability` refuses a confirmed entity's changed name with OV001. A changing write by a caller not in `private.caller_entity_ids` who holds `project.edit_entities` is audited through `private.audit_acting_write`: `entity.update` (names), `entity.image`, `entity.confirm` / `entity.unconfirm`, `profile.write` (colour) |

### Invitation functions

Derived from `pg_proc` on the applied database on 2026-10-07, and every row read again from `506-invitation-rpcs.sql` on 2026-11-20 (the witness rows from `tests/fixtures/invitation-link-witness.psql`); the rows of `recovery_link_request`, `invitation_mode_allowed` and `email_holds_grant_in_project` are read from `506-invitation-rpcs.sql` on 2026-10-16, the row of `create_invitations` from the file and the catalogue on 2026-10-18, and `private.user_password_set` is now in `301-auth-functions.sql` (the table above) (signature, `prosecdef`, and
`has_function_privilege` for `anon`, `authenticated` and `service_role`). Every definer function pins
`search_path = ''`. File 305 is `305-invitations.sql`, 506 is `506-invitation-rpcs.sql`.

| Function | File | Security | EXECUTE | Purpose |
| --- | --- | --- | --- | --- |
| create_invitations(p_project_id uuid, p_invitations jsonb, p_confirm_entity boolean) -> jsonb | 506 | SECURITY INVOKER | authenticated, service_role | Seeds a batch in one transaction. Inserts as its caller, so the INSERT policy decides. `p_confirm_entity` is required, has no DEFAULT and refuses NULL: `true` confirms each named entity target as the caller, `false` none, and no call unconfirms. An entity-scope candidate or organization item may carry `nominations`, a JSON array of at most 1000 objects (`set_entity_nominations`' keys plus `confirmed`, required, an optional `id` of the entity's nomination to update, an optional `election_round` and the writable columns), checked by the same three private functions and created or updated as the caller, never deleted; a parent's nomination it creates is unconfirmed. Returns one object per item with the generated `code` (NULL on an email item), `entity_confirmed` (NULL on a project-scope item) and, when the item stated the key, `nominations` = `{inserted, updated, unchanged, parents_created}`. Sends nothing, creates no entity and no user |
| claim_admin_invitations() -> jsonb | 506 | SECURITY DEFINER | authenticated only | `claim_invitations` for a request that names no project (a sign-in on the central host): the caller's open project-scope invitations in every project not `archived`; an entity invitation stays open. Migration 00051; pinned by `99b-admin-flows-across-hosts.test.sql` |
| private.claim_open_invitations(p_project_id uuid, p_project_scope_only boolean) -> jsonb | 506 | invoker | no API role | The one body of the two claims. A null project with the flag true means every project not `archived`; without the flag it claims nothing |
| admin_project_host(p_project_id uuid) -> text | 510 | SECURITY DEFINER, STABLE | authenticated only | `project_primary_host`'s answer for a holder of `project.read_entities` on the project, NULL for anyone else. The Admin App builds its Contestant App links on it in host mode. Migration 00051 |
| claim_invitations(p_project_id uuid) -> jsonb | 506 | SECURITY DEFINER | authenticated only | Writes one `grants` row per open invitation addressed to the caller's own CONFIRMED address (and per code row bound to it). Reads no address, and so claims nothing, for an account whose `raw_app_meta_data ->> 'identity_provider'` is set. Returns `{claimed, skipped}`; skip reasons `candidate_has_editor` and `target_not_in_project`. Takes no address, user id or invitation id. Writes one `admin_audit_log` row per claimed invitation: `grant.claim`, actor and subject the claimer, details the promised grant's `scope`, `target_type`, `target_id`, `role` plus `invitation_id` and the new `grant_id`, and no address; an invitation whose grant the claimer already held is claimed with no grant and no row; a skipped row writes none |
| invitation_code_status(p_project_id uuid, p_code text) -> text | 506 | SECURITY DEFINER, STABLE | service_role only | `valid`, `used` or `unknown`; counts nothing |
| invitation_link_request(p_project_id uuid, p_email text DEFAULT NULL, p_code text DEFAULT NULL) -> text | 506 | SECURITY DEFINER | service_role only | The address a sign-in mail may go to, or NULL. A non-NULL answer has taken the address's 60-second slot and, for an open code, bound the address |
| email_confirmation_request(p_project_id uuid, p_user_id uuid, p_email text) -> boolean | 506 | SECURITY DEFINER | service_role only | False, writing nothing, unless `private.identity_registrations` holds a row of the user in `p_project_id`; then takes the account's slot (`confirm:<user id>`, 10 per 15 minutes) and the address's 60-second `confirm-address:` slot, neither of them per project and the latter not the link mails' `link:` slot; true when both were taken, false otherwise and for a NULL or blank argument. Called by `account-access`'s `confirm-address` |
| email_confirmation_release(p_email text) -> void | 506 | SECURITY DEFINER | service_role only | Deletes the address's `confirm-address:` slot after a confirmation that mailed nothing; the account's slot is never given back. Called by `account-access`'s `confirm-address` |
| invitation_link_release(p_project_id uuid, p_email text, p_code text DEFAULT NULL) -> void | 506 | SECURITY DEFINER | service_role only | Gives a slot back when no mail was handed to SMTP, and clears the binding time of an open code row bound to that address |
| recovery_link_request(p_project_id uuid, p_email text) -> jsonb | 506 | SECURITY DEFINER | service_role only | `{email, mail}` with `mail` `recovery` (the confirmed address of a holder of a grant that reaches the project: `private.email_holds_grant_in_project`) or `sign-in` (an address with an open, allowed invitation and no such user), or NULL. A non-NULL answer has taken the address's 60-second slot, the one `invitation_link_request` takes |
| admin_recovery_link_request(p_email text) -> jsonb | 506 | SECURITY DEFINER | service_role only | The deployment-scope Admin App recovery, asked on the central host with no project (`account-access` in host mode): `{email, mail: 'recovery'}` for a confirmed address holding an Admin App grant shape (any `global` or `account` admin grant, or a `project` admin or editor grant on a project not `archived`), `{email, mail: 'sign-in'}` for an address with none and an open project-scope invitation in a project not `archived`, else NULL. A non-NULL answer has taken `link-central:<email_hash>` (one per 60 s) and then the shared `link-address:` day slot; the minute slot is taken first. Migrations 00050 and 00051; pinned by `99a-central-admin-recovery.test.sql` and `99b-admin-flows-across-hosts.test.sql` |
| admin_recovery_link_release(p_email text) -> void | 506 | SECURITY DEFINER | service_role only | Deletes the address's `link-central:` slot when no mail was handed over; the `link-address:` day slot is not given back |
| identity_entity_find_or_create(p_user_id uuid, p_project_id uuid, p_entity_type entity_type, p_first_name text, p_last_name text, p_identity_metadata jsonb) -> jsonb | 506 | SECURITY DEFINER | service_role only | Every argument required, none defaulted. `{result, entity_id}` for the one user it is given. Takes `SELECT ... FOR UPDATE` on the user's `auth.users` row, refuses an account whose stored `identity_match_value` differs from the given one (42501, `the account is bound to another identity`), then reads the user's row of `private.identity_registrations` for the project and the type: `found` (the registered id) when the user's `(entity, <type>, <id>, editor)` grant and the row in the project both exist; `gone` (a null id, nothing created) when either is gone; `created` when there is no registration, after inserting the registration, a confirmed candidate with the names or a nameless unconfirmed organization, and the editor grant, in one transaction. On every answer, under the lock, `p_identity_metadata` is merged into `raw_app_meta_data`: each key given a string set, each given a null removed. 22023 for a null argument, a type other than candidate and organization, an unknown user and identity metadata that is not an object of strings and nulls; 22000 for stored app metadata that is not an object; nothing written on a refusal |
| identity_account_find(p_match_value text, p_placeholder_email text) -> jsonb | 506 | SECURITY DEFINER, STABLE | service_role only | `{id, email, raw_app_meta_data}` of the `auth.users` row whose `identity_match_value` equals the match value (probed through `private.identity_match_values`), else of the row whose address is the placeholder, trimmed and lower-cased (`private.account_ids_with_email`), the oldest where several match; SQL null for none. Writes nothing. Asked by `identity-callback` before the invite and after a failed one |
| email_invitation_hold(p_project_id uuid, p_email text) -> text | 506 | SECURITY DEFINER, STABLE | service_role only | Which hold an open invitation (`private.invitation_is_open`) of the project has on the address, trimmed and lower-cased, as its `email` or `pending_email`: `allowed` when one such row is honoured (`private.invitation_mode_allowed`), `held` when such rows exist and none is, `none` otherwise and for a null or blank argument. Called by `account-access`'s `confirm-address`, which answers `invited` for `allowed` and `in-use` for `held` |
| invitation_code_claimant_email(p_project_id uuid, p_code text) -> text | 506 | SECURITY DEFINER | service_role only | The claimant's address for a used code, or NULL; NULL from the eleventh answer inside fifteen minutes |
| access_caller_take(p_project_id uuid, p_address text) -> integer | 506 | SECURITY DEFINER | service_role only | 0 when admitted or not trusted; else seconds until the caller's window ends. `deployment_settings.access_caller_max` (30 by default) takes per caller per project per ten minutes under `caller:<project id>:<IPv4 host, IPv4 host of an IPv4-mapped address, or IPv6 /64>`; an untrusted, absent or unparseable address and an unknown project write no row; after its own take, each take deletes the other `caller:` rows whose window has ended. The limit itself is `private.access_caller_take_in` |
| access_caller_take_central(p_address text) -> integer | 506 | SECURITY DEFINER | service_role only | `access_caller_take` for a request that names no project (the deployment-scope Admin App recovery): the same answer, limit, window, bucket and trust rule under `caller:central:<caller>`, which spends nothing of the caller's takes in any project; through `private.access_caller_take_in` too |
| private.access_caller_take_in(p_key_scope text, p_address text) -> integer | 506 | invoker | no API role | The one body of the two caller limits: the trust rule, the bucket, the take under `caller:<key scope>:<caller>` with its sweep, and the seconds left |
| invitation_link_witness_open() -> uuid | test fixture | SECURITY DEFINER | service_role only | Opens a witness record; deletes records opened more than a day ago |
| invitation_link_witness(p_id uuid, p_outcome text DEFAULT NULL) -> text | test fixture | SECURITY DEFINER | service_role only | Reads a record's outcome (`sent`, `not-sent`, NULL while open); with `p_outcome` first completes an open record by UPDATE |
| private.invitation_mode_allowed(p_invitation public.invitations) -> boolean | 506 | invoker, STABLE | no API role | The registration-mode condition: true for a project-scope row; false for every entity-scope row while `private.project_contestant_app_closed` holds; otherwise true for a faction or an alliance row, else `private.registration_mode_allowed` for the row's project, target type and mode. Asked by `invitation_code_status`, `invitation_link_request`, `recovery_link_request` (through `email_holds_allowed_invitation`), `email_invitation_hold` and `claim_invitations` of open rows |
| private.email_holds_grant_in_project(p_project_id uuid, p_email text) -> boolean | 506 | invoker, STABLE | no API role | Whether a user with that confirmed address holds a project-scope grant on the project, an entity-scope grant on one of its entities, any global-scope grant, or an account-scope grant on the project's account, whatever the role; the account found through `private.account_ids_with_email`; shared by the two link functions, `invitation_link_request` and `recovery_link_request` |
| private.invitation_is_open(p_invitation public.invitations) -> boolean | 506 | invoker, STABLE | no API role | `claimed_at IS NULL` and no `expires_at` or one in the future; asked by `invitation_link_release`, `email_holds_allowed_invitation`, `email_invitation_hold` and `claim_invitations` |
| private.email_holds_allowed_invitation(p_project_id uuid, p_email text) -> boolean | 506 | invoker, STABLE | no API role | An open invitation of the project addressed to the address as its `email` (not its `pending_email`) whose mode is allowed (`invitation_mode_allowed`); asked by `invitation_link_request` and `recovery_link_request` |
| private.access_throttle_take(p_key text, p_max integer, p_window interval) -> boolean | 506 | SECURITY DEFINER | no API role | Counts one take against a throttle key under an advisory lock on the key; called by the definer functions of 506, and by `private.access_throttle_take_swept` for a limit that sweeps |
| private.access_throttle_take_swept(p_prefix text, p_key text, p_max integer, p_window interval) -> boolean | 506 | invoker | no API role | Takes `p_prefix \|\| p_key`, then sweeps the ended rows of `p_prefix` with the same window, and returns the take's answer. The one way to a swept limit: `private.access_caller_take_in` (`caller:`), `check_feedback_rate_limit` (`feedback:`), `file_support_ticket` (`support:`, `support-project:`), `support_ticket_claim_notification` (`support-mail:`) and `count_program_call` (`program-call:`) |
| private.access_throttle_sweep(p_prefix text, p_keep text, p_window interval) -> void | 506 | SECURITY DEFINER | no API role | Deletes the rows whose key begins with `p_prefix` and whose window of `p_window` has ended, except `p_keep`, skipping locked rows (`FOR UPDATE SKIP LOCKED`); called by `private.access_throttle_take_swept` alone |
| private.email_hash(p_email text) -> text | 506 | invoker, IMMUTABLE | no API role | Hex sha256 of the address trimmed and lower-cased, the form an address enters a throttle key in; NULL for NULL |
| private.email_link_slot_key(p_project_id uuid, p_email text) -> text | 506 | invoker, IMMUTABLE | no API role | The minute-slot key: `link:<project id>:<email_hash>`, or `link-central:<email_hash>` for a NULL project, which means the central host. NULL for a NULL address |
| private.email_link_slots_take(p_project_id uuid, p_email text) -> boolean | 506 | invoker | no API role | Takes the address's minute slot in the project and then its day slot (`link-address:`); true when both were taken. A NULL project means the central host's minute slot (`link-central:`). Asked by the two link requests, `admin_link_request` and, with a NULL project, `admin_recovery_link_request` |
| private.sync_identity_match_value() -> trigger | 506 | SECURITY DEFINER, plpgsql | no API role | The trigger function of `sync_identity_match_value` on `auth.users` (after insert, after an update of `raw_app_meta_data`): upserts the account's row of `private.identity_match_values` for a non-null `identity_match_value`, deletes it otherwise; raises nothing and reads no other table |
| private.project_account_id(p_project_id uuid) -> uuid | 305 | SECURITY DEFINER, STABLE | authenticated | The account of a project, for the project-admin arm of the invitation policies |
| private.normalise_invitation_code(p_code text) -> text | 305 | invoker, IMMUTABLE | authenticated, service_role | Upper-cases, drops everything but digits and letters, reads `O` as `0` and `I`, `L` as `1` |
| private.invitation_code_hash(p_code text) -> text | 305 | invoker, IMMUTABLE | authenticated, service_role | Hex sha256 of the normalised code; normalises its own argument |
| private.generate_invitation_code() -> text | 305 | invoker, VOLATILE | authenticated, service_role | Twelve symbols of Crockford's base-32 alphabet (60 bits), formatted `XXXX-XXXX-XXXX` |
| private.localized_has_text(p_val jsonb) -> boolean | 506 | invoker, IMMUTABLE | authenticated, service_role | Whether a localized value holds any non-blank text; decides whether a seeded entity "has a name" |
| prepare_invitation() | 305 | trigger, SECURITY INVOKER | not callable by anon or authenticated | See the `invitations` table |
| cleanup_access_throttle_on_delete() | 506 | trigger, SECURITY DEFINER | not callable by anon or authenticated | See the `invitations` table |

The three code functions and `localized_has_text` are executable by `authenticated` because the insert
trigger and `create_invitations` are SECURITY INVOKER and call them as the inserting role; they are in
`private`, which PostgREST does not expose, and read no table. The generated types state `Returns: string`
for `invitation_link_request` and `invitation_code_claimant_email` although each can answer NULL: a
caller tests for NULL whatever the type says. The two witness functions are not in the generated
types, which `yarn db:types` generates from a database reset from the migrations, before any test setup installs the witness.

### Admin contestant functions

The functions behind the Admin App's contestant screens. File 507 is `507-admin-contestant-rpcs.sql`, called by an administrator through the admin writer; file 508 is `508-admin-contestant-service-rpcs.sql`, called by the `contestant-admin` Edge Function as the service role after it has checked the caller's `project.edit_entities` on the deployment's project, so they trust their arguments, `p_actor` included. Every definer function pins `search_path = ''`.

| Function | File | Security | EXECUTE | Purpose |
| --- | --- | --- | --- | --- |
| admin_detach_entity_editor(p_entity_type, p_entity_id uuid, p_user_id uuid) -> void | 507 | SECURITY DEFINER | authenticated | Deletes exactly that user's editor grant on the entity; the account, the entity and its answers stay, and an identity provider's later sign-in finds the entity `gone`. 22023 for another entity type, 42501 for no entity or no `project.edit_entities`, P0002 for no such grant. Records `editor.detach` |
| admin_remove_editor_second_factor(p_entity_type, p_entity_id uuid, p_user_id uuid) -> void | 507 | SECURITY DEFINER | authenticated | Deletes every second factor of one editor account of the entity, so that it signs in without one, and its sessions, so that it is signed out everywhere (an access token already issued lasts until it expires); queues the `mfa_factor_unenrolled` notice to its owner. 22023 for another entity type, 42501 for no entity, no `project.manage_editors` (a project's editor holds none) or an account that holds or waits for more than contestant editing in any project, P0002 for a user who is no editor of the entity or has no factor. Records `editor.second_factor_remove` |
| admin_replace_invitation(p_invitation_id uuid, p_email text DEFAULT NULL, p_expires_at timestamptz DEFAULT NULL) -> jsonb | 507 | SECURITY INVOKER | authenticated | Replaces an unclaimed entity-editor invitation through `create_invitations`, to the given or the same address, or with a new code. Returns `{ invitation_id, code }`. 42501 for an invitation the caller cannot read or administer; 22023 for a claimed or non-editor invitation, an address for a code invitation, and a blank, malformed or placeholder address. Records `invitation.address` or `invitation.reissue` |
| admin_create_invitation(p_entity_type, p_entity_id uuid, p_email text, p_expires_at timestamptz DEFAULT NULL) -> jsonb | 507 | SECURITY INVOKER | authenticated | One entity-editor invitation to an address. 22023 for a blank, malformed or placeholder address and another entity type, 42501 for no entity or no `project.edit_entities`, 23505 for an open invitation of the same address to the same entity. Records `invitation.create` |
| private.audit_record / private.audit_record_as | 507 | SECURITY DEFINER | not callable by API roles | Append one `admin_audit_log` row, for the caller or for a named actor; `p_fields` names the changed columns, and `audit_record_as` takes anything else in `p_details` |
| private.audit_append(p_actor, p_project_id, p_account_id, p_action, p_fields, p_details, p_subject_user_id) -> void | 307 | SECURITY DEFINER | not callable by API roles (EXECUTE revoked by name from PUBLIC, anon, authenticated, service_role) | Append one `admin_audit_log` row without an entity; checks nothing about its caller; a NULL `p_fields` / `p_details` is stored as `'{}'`, and an actor who is no `auth.users` row as NULL. Called by the six `record_audit` triggers and by the functions that make a change no trigger records |
| private.is_placeholder_email(text) -> boolean | 507 | IMMUTABLE | - | The SQL copy of the placeholder-domain rule |
| private.shown_email(text) -> text | 507 | IMMUTABLE | authenticated, service_role | An address as an administrator is shown it: trimmed, NULL for a blank or placeholder address. The four answers of 508 that show an address read it |
| private.mask_identity_value(p_value text, p_spec jsonb) -> text | 507 | IMMUTABLE | - | The one renderer of a masked identifier (`010190-123X` -> `010190-***X` under the default `{keepStart: 7, keepEnd: 1, mask: "***"}`); never throws: numbers floored and clamped 0..64, a mask of at most 16 characters, each field falling back to the default |
| private.admin_contestant_matches(...) | 508 | SECURITY DEFINER | no API role | The ids of the candidates or organizations a search and filters of the list find; asked by `admin_contestant_page`, `admin_contestant_ids` and the mailings, so a mailing's group is the list's. Test contestants (`is_test`) are never found (00130) |
| admin_contestant_page(project, entity type, query, filters, limit, offset, mask, locale) -> jsonb | 508 | SECURITY DEFINER | service_role only | `{ total, rows, elections, constituencies, organizations }`: one page (clamped to 1..50) of the project's candidates or organizations with each row's account state (`identity-provider`, `email`, `invited`, `none`), accounts with masked identifiers, and nominations. Organizations are ordered by `get_localized` over the asked locale, then the project's default locale, then any name. The query matches names in every locale, real addresses, masked identifiers, the external id and election symbols, by `strpos`. 22023 for another entity type or a malformed filter (`private.admin_contestant_filter_check`; since 00064 also `last_sign_in`, `nominated`, `required_info_missing`, `unanswered` and `organization_id`). The two question filters read `private.contestant_question_counts` (520), the Contestant App home page's rule in SQL: `99j-contestant-question-counts.test.sql` and `contestantQuestionCounts.test.ts` run the same cases, so change both sides together. Writes nothing |
| admin_contestant_ids(project, entity type, query, filters, mask) -> uuid[] | 508 | SECURITY DEFINER | service_role only | Every id the same search and filters find, in list order (organizations by name in the project's default locale), with no page size: what the Admin App's "select all found" and its bulk actions act on. The refusals of `private.admin_contestant_matches`. Writes nothing |
| admin_contestant_account(project, entity type, entity id, mask, history limit, actor) -> jsonb | 508 | SECURITY DEFINER | service_role only | One contestant's accounts (address, confirmed, password set, `second_factor_enrolled`, `second_factor_removable`, sign-in method, last sign-in, locale, masked identifier), invitations (state `open`, `suspended` for an open one `private.invitation_mode_allowed` does not honour, `claimed` or `expired`) and history with each actor's address where `p_actor`, the administrator who reads it, may see it, and `program_name`, the connected program that acted for the actor; NULL for an entity not in the project |
| admin_identifier_reveal(project, entity type, entity id, user id, actor) -> jsonb | 508 | SECURITY DEFINER | service_role only | The full identifier of an editor account, or a refusal (`not-found`, `privileged`). Records `identifier.reveal` |
| admin_link_request(project, entity type, entity id, user id, invitation id, kind) -> jsonb | 508 | SECURITY DEFINER | service_role only | Which mail (recovery or sign-in) an account or an invitation earns, under the shared link throttle (`private.email_link_slots_take`), or a refusal (`not-found`, `no-address`, `privileged`, `suspended` for an invitation its project does not honour, `throttled`). Records nothing: the Edge Function records `link.send` or `link.copy` once the link exists |
| admin_address_change_check(project, entity type, entity id, user id, new email) -> jsonb | 508 | SECURITY DEFINER | service_role only | Whether an editor account's address may become the new one: `in-use`, `placeholder`, `privileged`, `not-found`, or the old address and the account's preferred locale |
| admin_audit_record(project, actor, entity type, entity id, action, fields, details) -> void | 508 | SECURITY DEFINER | service_role only | One audit row for a named administrator, for a change the function made through the auth API |
| private.admin_account_privileged(project uuid, user uuid) -> boolean | 508 | SECURITY DEFINER | not callable by API roles | True for an account holding any grant beyond entity editor grants on the project's candidates and organizations; every link, address change and reveal refuses such an account as `privileged` |
| private.admin_account_beyond_contestants(user uuid) -> boolean | 508 | SECURITY DEFINER | not callable by API roles | True for an account holding, or invited to, anything beyond entity editor grants on candidates and organizations of any project; asked by `admin_remove_editor_second_factor` alone, and wider than `admin_account_privileged` |

### Admin nomination review functions

The functions behind the Admin App's Pending tasks, the contestant page's Nominations panel and the Contestant App's name-change requests and outcome notices, in `509-admin-nomination-review-rpcs.sql` (migrations `00021` to `00024`), with the mail claim in 508.

| Function | File | Security | EXECUTE | Purpose |
| --- | --- | --- | --- | --- |
| private.requested_name_key(text) -> text | 111 | IMMUTABLE | - | The comparison form of a requested name: NFKC, trimmed, inner white space collapsed to one space, lower-cased; blank or NULL -> NULL |
| private.nomination_is_provisional(nominations) -> boolean | 509 | SECURITY DEFINER, STABLE | not callable by API roles | An unconfirmed organization or alliance nomination whose `created_by` is set, holds no privileged grant on the project (`private.admin_account_privileged`) and holds no editor grant on the nominated entity itself: a parent a contestant created, never the entity's own nomination |
| request_entity_name_change(p_project_id, p_entity_type, p_entity_id, p_names jsonb) -> jsonb | 509 | SECURITY DEFINER | authenticated | The entity's own editor asks for new names (a candidate `{ first_name, last_name }`, an organization `{ name, short_name? }` with a default-locale name, `short_name` null asking for it to be cleared, `00025`); replaces the pending request and dismisses decided name notices; returns `{ id, updated_at }`. 42501 without an editor grant on the entity, OV002 under `'locked'`, OV009 for an unconfirmed entity, 22023 on the shape. Writes no entity row and no audit row |
| dismiss_contestant_notice(p_project_id, p_request_id) -> void | 509 | SECURITY DEFINER | authenticated | The entity's own editor sets a decided notice's `dismissed_at`. 42501 outside the entity's editors, 22023 for a pending request. No lock refuses |
| get_entity_notices(p_project_id, p_entity_type, p_entity_id) -> jsonb | 509 | SECURITY INVOKER, STABLE, sql | authenticated | `{ pending, notices }`: the entity's pending name request `{ id, updated_at, requested }` or null, and its undismissed decided notices, newest first, as the two SELECT policies of `contestant_requests` let the caller read them (the entity's own editor by `private.caller_entity_ids`, a holder of `project.edit_entities`); `{ pending: null, notices: [] }` for anyone else, never a raise |
| admin_get_nomination_panel(p_project_id, p_entity_type, p_entity_id) -> jsonb | 509 | SECURITY DEFINER, STABLE | authenticated | `get_entity_nominations` with `parent_status` (`requested`, `provisional`, `linked`, `none`), `parent_nomination_id`, `parent_confirmed` and `parent_required`, for a holder of `project.edit_nominations` when the entity lies in the project (`private.admin_entity_in_project`); NULL otherwise |
| private.contestant_notice_record(...) -> void | 509 | SECURITY DEFINER | authenticated, service_role | Inserts one decided parent notice; 42501 without `nomination.confirm`, P0002 for a nomination not the entity's in the project |
| private.name_request_decided(...) -> jsonb | 509 | SECURITY DEFINER | authenticated, service_role | Marks a pending name request approved or rejected with the reason and batch; 42501 without `project.edit_entities`, P0002 for no pending request, OV007 for a stale request version |
| private.nomination_provisional_checked(p_project_id, p_nomination_id) -> boolean | 509 | SECURITY DEFINER, STABLE | authenticated, service_role | `private.nomination_is_provisional` for a nomination of the project, for a holder of `nomination.confirm` (42501 first; P0002 for no such nomination) |
| admin_nomination_actions(p_project_id, p_actions jsonb) -> jsonb | 509 | SECURITY INVOKER | authenticated | The one admin write of the review: 1 to 1000 actions (`link`, `create`, `accept`, `reject`, `confirm`, `unconfirm`, `symbol`, `merge`, `delete`, `approve-name`, `reject-name`), each in its own sub-transaction, version-guarded, with the deferred parent rule forced at its end. Returns `{ batch_id, results: [{ index, outcome }] }`, outcome `done`, `changed` (OV007), `parent-required` (OV008 or the parent rule), `forbidden`, `duplicate` (23505), `ambiguous` (OV010), `not-found` (P0002) or `failed`; a landed create adds `created_entity_id`, `created_entity_type` and `created_entity_version`, a link `parents_created`. 42501 for the whole call without `project.edit_entities` (asked first), 22023 for the argument's shape; every action but `approve-name` and `reject-name` also needs `nomination.confirm` and answers `forbidden` without it. Audits each landed action (ids and column names only); notices share `batch_id`. Only `confirm` confirms; a created party is confirmed |
| admin_pending_tasks(p_project_id, p_kind, p_election_id, p_query, p_offset, p_limit) -> jsonb | 509 | SECURITY DEFINER, STABLE | authenticated | One page (at most 50 rows, oldest first) of `requested-party` and `requested-alliance` groups by election and name key (members, `parent_required`, `accept_effect` link/create/ambiguous), `provisional` (asking for no parent, with the party's own `entity_confirmed`), `unconfirmed` and `name-change` rows, with `total`, `may_resolve_nominations` (`nomination.confirm`), `may_resolve_names` (`project.edit_entities`), `default_locale` and `elections`. NULL without `project.edit_entities`, asked before the kind's 22023. Kinds 1 to 4 only over `private.nomination_writable`. Searches names only, never an address or a reason. The page is `private.pending_tasks_page`'s |
| private.pending_tasks_page(p_project_ids uuid[], p_kind, p_election_id, p_search, p_offset, p_limit) -> jsonb | 509 | invoker, STABLE | no API role | The one query of the pending tasks and its paging clamps, for `admin_pending_tasks` and `admin_pending_tasks_across`: `{ rows: [{ project_id, task }], total }` in page order. Asks no authority and checks no kind; both callers do so first |
| admin_pending_tasks_across(p_project_ids uuid[], p_kind, p_search, p_offset, p_limit) -> jsonb | 511 | SECURITY DEFINER, STABLE | authenticated only | One page (at most 50 rows) of pending tasks over every project (`p_project_ids` NULL) or a list (NULL entries and repeats ignored), ordered `sort_at, kind, id` across projects and paged by one query. The working set is the projects asked for where the caller holds `project.edit_entities`; any other contributes nothing and raises nothing. Reply `{ rows: [{ project_id, task }], total, projects: [{ id, name, default_locale, may_resolve_nominations, may_resolve_names }] }` (`task` exactly an `admin_pending_tasks` row; `projects` the working set by name then id; `may_resolve_nominations` = `nomination.confirm` there, `may_resolve_names` = `project.edit_entities` there); an empty working set is `{ rows: [], total: 0, projects: [] }`. `22023` for an unknown kind, asked first. No election filter. Its page is `private.pending_tasks_page`'s, as `admin_pending_tasks`' is, pinned equal per project (rows, order, total; every kind, a search, two offsets) by `92-pending-tasks-across.test.sql` |
| admin_request_notice_claim(p_actor, p_project_id, p_batch_id, p_limit) -> jsonb | 508 | SECURITY DEFINER | service_role only | Sets `mailed_at` on the unmailed notices `p_actor` decided in the batch for the oldest `p_limit` contestants (clamped to 1..100, 1 for NULL) and answers `{ contestants, remaining }`, each contestant with the editors' addresses (placeholder and blank ones left out, one per address) and the stored `preferred_locale` as it is, and its notices with the outcome from `status` and `details.created`; the `contestant-admin` `notify` operation mails them and asks again while `remaining` is above zero. Not undone when a send fails |

### Tenancy functions

How an account admin or a global admin manages projects, in `510-tenancy-rpcs.sql`. `create_project` is the API's way to make a project; `seed.sql`, dev-seed's `ensureProject` and the first-project step of the deployment bootstrap create theirs without it, the first two with table writes and the bootstrap through `private.project_create`.

| Function | File | Security | EXECUTE | Purpose |
| --- | --- | --- | --- | --- |
| private.require_project_permission(p_function text, p_project_id uuid, p_permission grant_permission, p_on_account boolean DEFAULT false) -> void | 510 | SECURITY DEFINER, STABLE | authenticated | The gate `set_project_status`, `set_project_features`, `set_project_locales`, `project_features` and `admin_project_people` ask after their own `22023` check: `42501` unless the caller holds the permission on the project, or on its account with `p_on_account`; a project that does not exist is asked at global scope, so it is `P0002` for a global holder and `42501` for everyone else. `p_function` begins each message |
| set_project_status(p_project_id uuid, p_status project_status) -> void | 510 | SECURITY DEFINER | authenticated | The one writer of `projects.status` for an API role; writes nothing else, and every transition is allowed, `archived` back to `active` included. `42501` unless the caller holds `account.manage_projects` on the project's account (an account admin and a global admin; not a project admin). Authority is asked before existence: a project that does not exist is `P0002` for a holder of the permission at global scope and `42501` for everyone else. `22023` for a NULL argument. `87-project-status.test.sql` |
| set_project_features(p_project_id uuid, p_features text[]) -> void | 512 | SECURITY DEFINER | authenticated | The one writer of `projects.features` for an API role; writes nothing else. A NULL list resets the project to `deployment_settings.default_features`; a malformed list is `23514` from `projects_features_check`. `42501` unless the caller holds `account.manage_projects` on the project's account (an account admin and a global admin; not a project admin, a project editor or another account's admin). Authority is asked before existence: a project that does not exist is `P0002` for a global holder and `42501` for everyone else. `22023` for a NULL project id. Each change is a `project.features` audit row. `93-project-features.test.sql` |
| set_admin_contact_opt_in(p_project_id uuid, p_opt_in boolean) -> void | 512 | SECURITY DEFINER, VOLATILE | authenticated | Writes (true) or deletes (false) the caller's own row of `private.admin_contact_opt_ins`; a repeated opt-in keeps the first `opted_in_at`, an opt-out of a caller not opted in changes nothing. `42501` unless the caller holds a direct `(project, admin)` grant on the project (an account admin, a global admin, a project editor and anon are refused). `22023` for a NULL argument. Each change of the state writes one `contact.opt_in` audit row (actor and subject the caller, fields `{}`, details `{opted_in}`), never an address. `94-admin-contact.test.sql` |
| private.is_direct_project_admin(p_user_id uuid, p_project_id uuid) -> boolean | 512 | invoker, STABLE | no API role (EXECUTE revoked by name from PUBLIC, anon, authenticated, service_role) | Whether the user holds a `(project, admin)` grant on the project itself. Asked by `project_contact_recipients`, `end_admin_contact_opt_in` and `admin_support_tickets`; `set_admin_contact_opt_in` keeps its own query, which locks the grant row |
| private.project_contact_recipients(p_project_id uuid) -> text[] | 512 | invoker, STABLE | no API role (EXECUTE revoked by name from PUBLIC, anon, authenticated, service_role) | The trimmed addresses of the users opted in for the project (`private.admin_contact_opt_ins`) who still hold a direct `(project, admin)` grant on it, whose address is confirmed, not blank and not on the placeholder domain (`private.is_placeholder_email`), ordered by `opted_in_at`, then user id; `'{}'` when none and for a NULL project. The only reader of an admin's address for the opt-in, for the owner's code that sends support notifications; no public function returns its result. Invoker, so a mistaken EXECUTE grant still reads neither table. `94-admin-contact.test.sql` |
| private.is_mail_address(p_value text) -> boolean | 512 | invoker, IMMUTABLE | no API role (EXECUTE revoked by name from PUBLIC, anon, authenticated, service_role) | At most 254 characters passing the zod `z.email()` rule, written as a POSIX regex (no `?`, `&`, `%`, `#`, `,`, whitespace, `<>` or quotes, so it cannot inject `mailto:` parameters). Asked by `project_admin_contact` and `file_support_ticket` |
| project_admin_contact(p_project_id uuid) -> jsonb | 512 | SECURITY DEFINER, STABLE | anon, authenticated, service_role | `{"email": <settings.admin.email>}` when the project's explicit contact is a string `private.is_mail_address` accepts, else NULL (the caller falls back to the static `admin.email`). Reads `app_settings` only, never an opted-in admin or `auth.users`. No existence oracle: an unknown id, a NULL id and a project with no well-formed contact all answer NULL. The rule is looser than zod's `z.email()`: every address zod accepts passes unless longer than 254 characters. `94-admin-contact.test.sql` |
| set_project_locales(p_project_id uuid, p_locales text[], p_default_locale text) -> void | 512 | SECURITY DEFINER | authenticated | The only writer of `projects.locales` after a project's creation (the column is outside every column grant); writes `locales` and `default_locale` together and nothing else, so a localized value in a removed locale is kept, hidden, and offered again when the locale returns. A NULL list offers every supported locale; a list `projects_locales_check` refuses (empty, a NULL entry, a repeat, a malformed code, a default outside it) is `23514`. Whether a code is supported is not checked here (see phase 269). `42501` unless the caller holds `project.edit_project_settings` on the project (its admins, its account's admins, a global admin; not a project editor, another project's admin or another account's admin). Authority is asked before existence: a project that does not exist is `P0002` for a global holder and `42501` for everyone else. `22023` for a NULL project id or default. Each change is a `project.locales` audit row. `96-project-locales.test.sql` |
| project_features(p_project_id uuid) -> text[] | 512 | SECURITY DEFINER, STABLE | authenticated | `COALESCE(projects.features, deployment_settings.default_features)`. `42501` unless the caller holds `project.read_entities` on the project (its admins and editors, its account's admins, a global admin; not an entity editor); anon holds no EXECUTE. A project that does not exist is `P0002` for a global holder and `42501` for everyone else. `22023` for a NULL project id. Definer because it reads `private.deployment_settings`. `93-project-features.test.sql` |
| create_project(p_account_id uuid, p_name text, p_default_locale text, p_locales text[] DEFAULT NULL, p_subdomain text DEFAULT NULL) -> uuid | 510 | SECURITY DEFINER | authenticated | Creates a usable project in an account and returns its id. `42501` unless the caller holds `account.manage_projects` on the account (an account admin and a global admin; not a project admin, a project editor or another account's admin). Authority is asked before existence: an account that does not exist is `P0002` for a global holder and `42501` for everyone else. Writes nothing itself: one call of `private.project_create` with a new id and `open_for_voters` false, whose refusals pass through. `86-create-project.test.sql` |
| private.project_locales_valid(p_locales text[], p_default_locale text) -> boolean | 100 | invoker, IMMUTABLE | anon, authenticated, service_role | The CHECK of `projects.locales`. The API roles hold EXECUTE because a CHECK runs its function as the role that writes the row. `86-create-project.test.sql` |
| private.localized_in_locales(p_val jsonb, p_locales text[]) -> jsonb | 502 | invoker, IMMUTABLE | no API role | A localized value narrowed to a project's subset: unchanged for a NULL subset or a non-object value, else only the keys whose language subtag (case-insensitive) is that of a code in the subset, `{}` when none is left. Called only by `private.mailing_variables`. `96-project-locales.test.sql` |
| private.feature_keywords_valid(p_features text[]) -> boolean | 100 | invoker, IMMUTABLE | anon, authenticated, service_role | The CHECK of `projects.features` and of `deployment_settings.default_features`: true when the list has no NULL entry and no repeat and every entry matches `^[a-z][a-z0-9_-]{0,31}$`, the empty list included; false for a NULL list. The API roles hold EXECUTE because a CHECK runs its function as the role that writes the row. `93-project-features.test.sql` |
| private.project_create(p_project_id uuid, p_account_id uuid, p_name text, p_default_locale text, p_locales text[], p_open_for_voters boolean, p_subdomain text) -> uuid | 510 | invoker | no API role | The one place a project is seeded; reads no caller identity and checks no authority. Writes the `projects` row, its `app_settings` row holding only `contestantApp.servedEntityTypes` (the deployment's `default_served_entity_types`) and, with a subdomain, the primary subdomain host `<label>.<tenant zone>` in `project_domains`; a row that already exists is left as it is. `22023` for a NULL id, a NULL account or a blank name; otherwise the tables' own refusals (`23503`, `23514`, `23505`, `OV101` to `OV103`; a subdomain with no tenant zone set is `OV103`). A NULL `p_subdomain` writes no host. `86-create-project.test.sql` |

### Account functions

How an operator (the service role or a global admin) sets up and manages the deployment's accounts, in `524-account-rpcs.sql`, over the tables and triggers of `308-account-limits.sql`. Each asks `private.require_operator` first (`42501`) unless its row says otherwise; the file's comments state each one's refusals. `99p-account-operations.test.sql`.

| Function | Purpose |
| --- | --- |
| set_up_account | An account, its limits, its first project with an optional subdomain and the invitations of the project's admin, the account's admin or both in one transaction, under a caller's key: the same key and arguments answer the same ids with `created` false, other arguments are `OV110`. Mails nothing; the project starts closed to voters |
| create_account(p_name, p_limits, p_allowed_features) | An account with its limits, in one transaction; answers its id |
| set_account_limits(p_account_id, p_limits jsonb, p_allowed_features) | The one writer of an existing account's limits; replaces the whole set. `{}` is no limits, NULL features every feature |
| plans, save_plan, delete_plan, set_project_plan, set_project_extras, project_entitlements | Plans and what a project was given (`528-plan-rpcs.sql`); `set_project_extras` takes a `p_key` and replaces what that key gave, and `project_entitlements` answers the sums and, as `extras`, each key's own, NULL without `account.manage_projects` on the account; the last asks a user for `project.edit_app_settings` and answers the service role about any project, the others ask an operator. `99u` |
| suspend_account, resume_account, suspend_project, resume_project | Add or remove one reason; the status returns to active only when no reason is left. `suspend_account` with `p_spare_protected` (NULL is `22023`) refuses with `OV114` while a project of the account has a protected election |
| add_project_subdomain(p_project_id, p_subdomain) | Adds a subdomain host under the tenant zone to a project; its first host is primary. Asks `account.manage_projects` on the project's account through `private.require_project_permission` |
| subdomain_availability | Tells whether a label is `available`, `host-taken`, `reserved-label` or `invalid-label` as a subdomain, or that there is `no-tenant-zone`. Asks `account.manage_projects` on the account; reserves nothing |
| admin_invitation_mail_request | The address and the account or project name of an open Admin App invitation, for its mail, NULL when a throttle refuses, or `{refused: 'inactive'}` while the account is suspended. An archived project's is `42501`. Asks what making the invitation asks; called by `account-access` with the caller's own token |
| admin_project_news | Each project's creation and first opening to voters, newest first, of the accounts whose projects the caller manages |
| publish_project_template, withdraw_project_template | (file 527) Store, in place of an earlier one, or delete the set-up of a project that any administrator can copy from: a row of `private.project_templates` (project_id PK, name, description, version, content jsonb, published_at; RLS on, no policy, no API privileges), at most 10 MB, for an operator alone. Audited as `template.publish` and `template.withdraw`. The content's shape is `projectTemplate.ts`'s in the frontend, not the database's |
| project_templates, project_template | (file 527) The published templates without their content, each under its project's name when published, and one with it, for whoever holds `project.edit_app_settings` on some project, else `42501`. Reads the stored snapshot alone, so a template opens nothing of its project |
| admin_project_history | One page of a project's audit rows without an entity, newest first, with the actor's and the subject's address, or, where the caller may not see who acted, `actor_scope` (`account` or `deployment`, as the row recorded it) alone (`private.shown_actor_email`), and `program_name`, the connected program that acted for the actor, for `project.manage_editors` on the project |
| admin_account_people, invite_account_admin, delete_account_invitation, revoke_account_admin | (file 526) An account's own admins and open invitations, and their writes, all with `account.manage_admins` on the account, else `42501`. `invite_account_admin` answers the id, `22023` for an address no invitation can go to, `23505` for one that administers the account or is invited, `P0002` for an unknown account, told only to a global admin. `revoke_account_admin` answers `OV106` for the grant that authorises the caller. Each write is audited on the account without an address |
| admin_accounts, admin_projects | The paged lists of accounts and of projects, each project with its hosts and its number of pending tasks (`private.pending_tasks_page`). Each answers only the rows the caller may manage: `account.manage_projects` on the account, `project.edit_project_settings` on the project |

### Access functions

The calls an admin UI uses to see and change who has access, in `511-access-rpcs.sql`. Each answers for `(SELECT auth.uid())`, so `authenticated` alone executes it (EXECUTE revoked from PUBLIC, anon and service_role), and each returns `jsonb` or `void`.

| Function | File | Security | EXECUTE | Purpose |
| --- | --- | --- | --- | --- |
| get_user_projects() -> jsonb | 511 | SECURITY DEFINER, STABLE | authenticated only | An array, ordered by name then id, of every project one of the caller's grants reaches by `private.grant_reaches_project` (the rule `get_user_project_grants` asks): `{ project_id, account_id, name, status, default_locale, role: { scope, role }, permissions: [grant_permission] }`. `role` is the widest reaching grant (global, account, project, entity; admin before editor). `permissions`, in the enum's order, are the verbs `user_can('project', <id>, <verb>)` answers true for: a global, account or project grant's whole matrix row, and `project.read_structure` for an entity grant whose own row holds it. `[]` for a caller who reaches nothing; archived and suspended projects are listed. `89-user-projects.test.sql` |
| allow_program(p_client_id uuid, p_project_ids uuid[], p_can_change boolean) -> void | 531 | SECURITY DEFINER | authenticated only | Lets a connected program act for the caller in 1 to 200 projects, replacing the earlier choice. 42501 for a holder of a global grant, for a program, for a project whose entities the caller may not read and for one without the feature `connected_programs`; P0002 for an unknown program |
| list_program_projects() -> jsonb | 531 | SECURITY DEFINER, STABLE | authenticated only | `[{id, name, programs_on, can_change, must_allow_again}]` by name: for the user, the projects whose content they may read; for a program, those of its chosen projects that a grant of the user still reaches and where the feature is off, the user owes a second factor, or the user may read the content. `programs_on` is the feature `connected_programs`; `can_change` is false for a program that may only read; `must_allow_again` is true for a program whose user owes a second factor and allowed it without one |
| list_allowed_programs() -> jsonb, remove_allowed_program(p_client_id uuid) -> void | 531 | SECURITY DEFINER | authenticated only | The caller's own choices, each with `must_allow_again` (the caller must give a second factor and allowed the program without one), its projects and, of each, `programs_on` as above; and the end of one, which holds from the program's next request |
| count_program_call() -> boolean | 533 | SECURITY DEFINER, VOLATILE | authenticated only | Counts a call of the calling program for its user, on the `program-call:` key of `private.access_throttle`; false past `program_calls_per_minute`. True for a caller who is no program |
| save_program_preview(p_project_id uuid, p_change text, p_arguments jsonb) -> jsonb | 533 | SECURITY INVOKER, VOLATILE, `statement_timeout` 50 s | authenticated only | Makes a change, undoes it and keeps it: `{id, result}`. `p_change` is `admin_import_project`, `admin_save_app_settings` or `admin_save_project_settings`. 42501 for a caller who is no program, 22023 for another function, 54000 past `program_change_max_bytes`, and the function's own refusals |
| apply_program_preview(p_project_id uuid, p_preview_id uuid) -> jsonb | 533 | SECURITY INVOKER, VOLATILE, `statement_timeout` 50 s | authenticated only | Makes a kept change, once: `{change, result}`, with a `program.change` row in the log. P0002 for a preview the caller cannot use, OV007 when what it touches has changed or a question of it has been answered since |
| admin_project_people(p_project_id uuid, p_scope grant_scope_type DEFAULT NULL, p_offset integer DEFAULT 0, p_limit integer DEFAULT 50) -> jsonb | 511 | SECURITY DEFINER, STABLE | authenticated only | `{ grants: { rows, total }, invitations: { rows, total } }`. Grants of the project only (project-scope on it, entity-scope editor grants on its entities; never an entity admin's grant, which confers nothing and `admin_revoke_grant` refuses, nor an account or global grant): `grant_id, user_id, email, scope, role, target_type, target_id, created_at`, ordered project, entity, admin, editor, `created_at`, id; `email` NULL on the placeholder domain. Unclaimed invitations (`claimed_at IS NULL`, expired ones included, since an expired row still holds `invitations_email_target_key` and so refuses a new invitation of its address until it is deleted) under the read map of `admin_select_invitations`: `id, scope, role, target_type, target_id, email, expires_at, expired, created_at` (`expired`: `expires_at` has passed), ordered `created_at`, id; a project admin's promise only with `account.manage_admins` on the account; never `code_hash`, `pending_email`, `pending_email_at`, `created_by` or `claimed_by`. `42501` without `project.manage_editors` on the project (a project editor, an entity editor, another tenant's admin); a project that does not exist is `P0002` for a global holder and `42501` for everyone else; `22023` for a NULL project or a scope other than `project`/`entity`. `p_scope` filters both lists; `p_limit` clamped to 1..200 (NULL 50), `p_offset` to 0 and up; each `total` before paging. `90-project-people.test.sql` |
| admin_revoke_grant(p_project_id uuid, p_grant_id uuid) -> void | 511 | SECURITY DEFINER | authenticated only | Deletes one grant of the project (project-scope on it, or entity-scope on one of its entities) under the map of `admin_insert_invitations`: `(entity, editor)` with `project.edit_entities` on the project, `(project, editor)` with `project.manage_editors`, `(project, admin)` with `account.manage_admins` on the project's account; any other scope and role of the project `42501` whoever asks. `22023` for a NULL argument, `42501` for no caller. A grant that does not exist or is not of the project (an account or global grant, a grant of another project) is `P0002` for a holder of any arm's permission (`project.edit_entities` or `project.manage_editors` on the project, `account.manage_admins` on its account), so a project editor learns that a grant is gone, and `42501` for everyone else. `OV106` when the grant is the caller's own and the arm's question, asked again after the delete, is false (the raise undoes the delete). Writes one `grant.revoke` row: the caller as actor, the project, the holder as `subject_user_id`, details `{scope, role, target_type, target_id}`; for an entity grant also one `editor.detach` row on the entity, as `admin_detach_entity_editor` writes. `91-revoke-grant.test.sql` |

### Support ticket functions

The functions of `public.support_tickets`, in `513-support-ticket-rpcs.sql` (migration `00049`). Every public one is SECURITY DEFINER, because no API role holds a privilege on the table; each REVOKE names PUBLIC and the API roles it is taken from. The queue's answers are parsed by the zod schemas of `@openvaa/app-shared` `supportTicket.schema.ts`; the frontend calls the filing through `SupportWriter.fileTicket` and the queue through the admin writer's `listSupportTickets`, `listSupportTicketsAcross`, `resolveTickets` and `deleteTickets`.

| Function | File | Security | EXECUTE | Purpose |
| --- | --- | --- | --- | --- |
| private.support_ticket_categories() -> text[] | 513 | invoker, IMMUTABLE | no API role | The closed category list, asked by `file_support_ticket` and the two queue readers; a unit test holds it equal to `SUPPORT_TICKET_CATEGORIES`, and `98-support-tickets.test.sql` that the table accepts it |
| file_support_ticket(p_project_id uuid, p_client_token uuid, p_category text, p_message text, p_reply_email text, p_entity_type entity_type, p_entity_id uuid, p_user_agent text, p_context jsonb, p_trap text, p_fill_ms integer) -> jsonb | 513 | SECURITY DEFINER | anon, authenticated | The only function that creates a ticket: `{"reference"}`. In order: shape (22023: client token, closed category, message 1..4000 after control characters but newline and tab are stripped and the ends trimmed, reply blank or accepted by `private.is_mail_address`, user agent <= 512 refused not cut, entity both or neither, context object <= 4096 bytes with closed keys and cheap value checks; any other key, a user id included, is refused, not dropped); project (OV105 for NULL, unknown or archived; suspended takes tickets); bots (a non-empty `p_trap` or `p_fill_ms` NULL or < 3000 answers a random reference, writes and takes nothing); a repeated client token answers the stored reference, an overlapping retry waiting on the advisory lock `support-token:<project>:<token>`; the takes `support:<project>:<bucket>` (3/10 min) and `support-project:<project>` (30/h), each with its sweep, OV107 on either; `private.purge_support_tickets()`; the insert. Reporter `auth.uid()`; entity kept only when in `private.caller_entity_ids`, else NULL without refusal; `reply_verified` from `auth.users` |
| admin_support_tickets(p_project_id uuid, p_status text, p_category text, p_search text, p_offset integer, p_limit integer) -> jsonb | 513 | SECURITY DEFINER, STABLE | authenticated only | `{ rows, total, may_resolve, opted_in, may_opt_in, default_locale }`: one page (limit clamped 1..50), ordered `created_at, id`. Unknown status or category 22023 first, then 42501 without `feedback.read` (or a NULL project). Search: case-insensitive literal substring of reference, id, category, message, reply address. `may_resolve` = `feedback.manage`; `opted_in` / `may_opt_in` the caller's own opt-in and `private.is_direct_project_admin` |
| admin_support_tickets_across(p_project_ids uuid[], p_status, p_category, p_search, p_offset, p_limit) -> jsonb | 513 | SECURITY DEFINER, STABLE | authenticated only | `{ rows: [{ project_id, ticket }], total, projects: [{ id, name, default_locale, may_resolve }] }` over the working set (the projects asked for, NULL for all, where the caller holds `feedback.read`); a project outside it contributes nothing and raises nothing. `99-support-queue.test.sql` pins `ticket` equal to the per-project row |
| private.support_ticket_row(t support_tickets) -> jsonb | 513 | invoker, STABLE | no API role | The row both queue functions answer: `{ id, reference, version, created_at, status, category, message, reply_email, reply_verified, reporter_signed_in, entity: {type, id, name} | null, context, user_agent, notify_claimed_at, notify_state, resolved_at, resolution_note, purged }`. No user id, no address but the reporter's typed one |
| admin_resolve_support_tickets(p_project_id uuid, p_items jsonb, p_status text, p_note text) -> jsonb | 513 | SECURITY DEFINER | authenticated only | 1..50 `{ id, version }`, status `open` / `resolved` / `spam`, note <= 2000 (kept when NULL). Shape 22023 first, then 42501 without `feedback.manage`. One `{ id, outcome: done | changed | not-found }` per item; `resolved` / `spam` set `resolved_at`, `resolved_by` on an open ticket and keep both on a closed one; `open` clears both. One `support.update` audit row per changed ticket; an unchanged item is `done` with no row |
| admin_delete_support_tickets(p_project_id uuid, p_ids uuid[]) -> integer | 513 | SECURITY DEFINER | authenticated only | 1..50 non-NULL ids (22023), 42501 without `feedback.manage`; deletes the project's listed tickets, answers the count; one `support.delete` audit row each |
| private.purge_support_tickets() -> integer | 513 | SECURITY DEFINER | no API role (revoked from PUBLIC, anon, authenticated, service_role) | Erases `message`, `reply_email`, `user_agent`, `reporter_user_id`, `entity_type`/`entity_id`, `resolution_note`, empties `context`, sets `purged_at` on resolved or spam tickets resolved > 180 days ago, and erases a note added to a purged one, keeping its `purged_at`; open tickets never. Called by every filing |
| purge_support_tickets() -> integer | 513 | SECURITY DEFINER | service_role only | Runs the purge now, for an operator |
| private.support_notify_enqueue(p_ticket_id uuid) -> void | 513 | SECURITY DEFINER | no API role | The trigger's pg_net POST (see Triggers); 60 s timeout; the key header of `private.platform_request` |
| support_ticket_claim_notification(p_ticket_id uuid) -> jsonb | 513 | SECURITY DEFINER | service_role only | Under `FOR UPDATE`: `{state: done}` (unknown ticket, no project), `{state: done, project_id}` (not open, sent, or claimed < 10 min ago), `{state: no-recipient, project_id}` (no recipient; `notify_state` `no-recipient`, `notify_claimed_at` NULL), `{state: deferred, project_id}` (the `support-mail:<project>` take, 10/h, refused), else `{state: send, project_id, recipients, waiting, ticket}` with `notify_state` `sending`, `notify_claimed_at` now. Recipients: `private.project_contact_recipients` then `project_admin_contact(p)->>'email'`, de-duplicated ignoring case. A `sending` claim older than 10 minutes is claimed again. The only function that hands out a recipient address |
| support_ticket_notification_sent(p_ticket_id uuid) -> void | 513 | SECURITY DEFINER | service_role only | `sending` -> `sent`; otherwise nothing |
| support_ticket_notification_failed(p_ticket_id uuid) -> void | 513 | SECURITY DEFINER | service_role only | `sending` -> `failed` with `notify_claimed_at` NULL; otherwise nothing |

None of the notification functions moves the row version.

## COLUMN_MAP / PROPERTY_MAP Bridge

The type bridge in `packages/supabase-types/src/` connects DB column names to TypeScript property names:

- **database.ts** -- generated from Supabase introspection (`npx supabase gen types typescript`). Provides Row, Insert, Update types per table.
- **column-map.ts** -- maps only columns where snake_case differs from TypeScript camelCase.
- **PROPERTY_MAP** -- auto-generated reverse of COLUMN_MAP.
- **index.ts** -- exports Database, COLUMN_MAP, PROPERTY_MAP, ColumnName, PropertyName.

Key mappings from COLUMN_MAP:

- sort_order -> order, short_name -> shortName, custom_data -> customData
- first_name -> firstName, last_name -> lastName, organization_id -> organizationId
- category_id -> categoryId, election_ids -> electionIds, election_rounds -> electionRounds
- constituency_ids -> constituencyIds, entity_type -> entityType, allow_open -> allowOpen
- category_type -> categoryType, candidate_id -> candidateId, faction_id -> factionId
- alliance_id -> allianceId, election_id -> electionId, constituency_id -> constituencyId
- election_round -> electionRound, election_symbol -> electionSymbol
- parent_nomination_id -> parentNominationId, parent_id -> parentId
- election_date -> electionDate, election_start_date -> electionStartDate
- nomination_shape -> nominationShape (`ElectionData.nominationShape`; `ElectionData.subtype` is fed by `elections.subtype` alone), multiple_rounds -> multipleRounds, current_round -> currentRound
- project_id -> projectId, account_id -> accountId, default_locale -> defaultLocale
- created_at -> createdAt, updated_at -> updatedAt

To regenerate: `cd apps/supabase && npx supabase gen types typescript > ../../packages/supabase-types/src/database.ts`
