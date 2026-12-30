-- Enum type definitions
--
-- All enum types used across the schema:
-- - question_type - question answer value types
-- - entity_type - nomination entity discriminator
-- - category_type - question category classification
-- - grant_scope_type - grant scope vocabulary
-- - grant_role_type - grant role levels
-- - grant_permission - the permission verbs user_can is written in
-- - storage_verb - the read/write split storage_path_can maps to two different permissions
-- - nomination_shape - which of the four nomination flows an election runs; the type of elections.nomination_shape
-- - nomination_admission - what a nomination shape answers for one entity type; the type nomination_shape_rule returns
-- - identity_identifier_kind - the kinds of personal identifier an identity provider gives; its member `identity_code` is retired and stored by no row
CREATE TYPE public.question_type AS ENUM(
  'text',
  'number',
  'boolean',
  'image',
  'date',
  'multipleText',
  'singleChoiceOrdinal',
  'singleChoiceCategorical',
  'multipleChoiceCategorical',
  'preferenceOrder'
);

CREATE TYPE public.entity_type AS ENUM(
  'candidate',
  'organization',
  'faction',
  'alliance'
);

CREATE TYPE public.category_type AS ENUM('info', 'opinion');

-- The grant scopes, ordered from widest to narrowest. public.grants.scope takes this type, and the two CHECK constraints on that table tie target_type and target_id to it.
CREATE TYPE public.grant_scope_type AS ENUM('global', 'account', 'project', 'entity');

-- Exactly two role levels: every supported user type is an admin or an editor of some scope. Managing editors is the permission project.manage_editors, with entity.invite_children as its entity-scope equivalent, so a third level would be a security enum member that nothing grants.
CREATE TYPE public.grant_role_type AS ENUM('admin', 'editor');

-- The permission verbs of user_can, in capability-matrix order. Enum ordinals are persisted, so the order is part of the type: scripts/assert-grant-permission-enum.mjs holds the same list in the same order and fails lint:check if this declaration or the generated types drift from it.
CREATE TYPE public.grant_permission AS ENUM(
  'feedback.read',
  'feedback.manage',
  'account.edit_settings',
  'account.manage_projects',
  'account.manage_admins',
  'project.manage_editors',
  'project.edit_project_settings',
  'project.edit_app_settings',
  'project.edit_structure',
  'project.edit_questions',
  'project.read_structure',
  'project.edit_entities',
  'project.edit_nominations',
  'project.read_entities',
  'entity.edit_answers',
  'entity.read_answers',
  'entity.edit_immutable',
  'entity.invite_children',
  'entity.confirm',
  'nomination.edit',
  'nomination.read',
  'nomination.confirm',
  'nomination.create_parent'
);

-- The verb a storage policy asks about. public.storage_path_can branches on it, so the same call with a different verb resolves to a different permission, and read and write are separable at the storage layer rather than merely differently named. A body that ignored the verb would fail the two read-but-not-write identities in 20-storage-authority.test.sql.
--
-- An enum rather than text: a typo in a text literal inside a policy predicate denies silently, where a typo in an enum literal fails to apply.
CREATE TYPE public.storage_verb AS ENUM('read', 'write');

-- The four nomination flows an election can run. It is the type of elections.nomination_shape.
--
-- organization_list_and_independents is a list election in which a candidate may also stand without a party.
--
-- The members are exactly the four flows, so any other value in elections.nomination_shape is a PostgreSQL error rather than a stored string.
CREATE TYPE public.nomination_shape AS ENUM(
  'organization_only',
  'candidate_only',
  'organization_list',
  'organization_list_and_independents'
);

-- What a nomination shape answers for one entity type, as public.nomination_shape_rule returns it: the entity type is admitted, admitted only with a parent when the transaction ends, or refused.
--
-- An enum rather than text, so a caller that compares the answer with a misspelt literal raises on first execution instead of comparing false.
CREATE TYPE public.nomination_admission AS ENUM('admitted', 'parent_required', 'refused');

-- The lifecycle state of a project, which an admin of its account or a global admin sets through public.set_project_status: `active` serves normally, `suspended` is closed to voters and locked to contestants, and `archived` is also served at no host. It is the type of projects.status.
CREATE TYPE public.project_status AS ENUM('active', 'suspended', 'archived');

-- How a host of public.project_domains came to name its project: `subdomain` is one label under the deployment's tenant zone, and `custom` is any other host.
CREATE TYPE public.project_domain_kind AS ENUM('subdomain', 'custom');

-- The kinds of personal identifier an identity provider gives of an account's holder; the type of private.identity_identifiers.kind (506-invitation-rpcs.sql). `identity_code` is retired and kept only because an enum member cannot be removed without rewriting the table: no row may hold it (the CHECK `identity_identifiers_no_identity_code`), and public.identity_identifiers_store accepts the key from an identity provider and does not keep it. A function that lists the kinds therefore leaves it out by name.
CREATE TYPE public.identity_identifier_kind AS ENUM('identity_code', 'birth_date', 'other');
