--------------------------------------------------------------------------------
-- A nomination is confirmed only under a confirmed parent
--
-- WHAT IT CHANGES. A nomination can be confirmed only when its parent nomination and that nomination's entity are, all the way up: a candidate's only under a confirmed party. enforce_nomination_confirmation refuses it with SQLSTATE OV018, and a confirmed nomination moved under such a parent loses its confirmation. An entity's editor no longer edits a confirmed nomination that has confirmed ones under it (OV019). The nomination functions of the Admin App can confirm the parents along with the nomination, and tell how many nominations lose their confirmation with one.
--
-- WHAT IT ADDS. public.unconfirm_nominations_under, on the nominations and the three tables of parents, which unconfirms the nominations under one that stops being confirmed; and private.nomination_ready and private.nominations_confirmed_under.
--
-- WHAT IT WRITES. It unconfirms every stored nomination under a parent that is not confirmed.
--------------------------------------------------------------------------------
--------------------------------------------------------------------------------
-- nomination_ready: may a nomination under this one be confirmed?
--
-- Whether the nomination and its entity are both confirmed. NULL for a nomination that does not exist and for NULL, which is a nomination under no other.
--
-- It locks both rows FOR SHARE, so that neither loses its confirmation between the answer and the end of the transaction that confirms a nomination under it.
--
-- SECURITY DEFINER because row-level security hides other entities' nominations from the caller. enforce_nomination_confirmation runs with its caller's rights, so `authenticated` and `service_role` hold EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_ready (p_nomination_id uuid) RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_nomination public.nominations;
  v_entity_confirmed boolean;
BEGIN
  SELECT n.* INTO v_nomination FROM public.nominations n WHERE n.id = p_nomination_id FOR SHARE;
  IF v_nomination.id IS NULL THEN
    RETURN NULL;
  END IF;
  CASE v_nomination.entity_type
    WHEN 'organization' THEN
      SELECT e.confirmed INTO v_entity_confirmed FROM public.organizations e WHERE e.id = v_nomination.organization_id FOR SHARE;
    WHEN 'faction' THEN
      SELECT e.confirmed INTO v_entity_confirmed FROM public.factions e WHERE e.id = v_nomination.faction_id FOR SHARE;
    WHEN 'alliance' THEN
      SELECT e.confirmed INTO v_entity_confirmed FROM public.alliances e WHERE e.id = v_nomination.alliance_id FOR SHARE;
    ELSE
      -- No nomination is listed under a candidate's: validate_nomination refuses it.
      RETURN NULL;
  END CASE;
  RETURN v_nomination.confirmed AND v_entity_confirmed;
END;
$$;

--------------------------------------------------------------------------------
-- nominations_confirmed_under: how many nominations lose their confirmation when this one does?
--
-- The confirmed nominations listed under it, at any depth: a party's factions and all their candidates. 0 for NULL and for a nomination that does not exist.
--
-- SECURITY DEFINER because row-level security hides other entities' nominations from the caller. It tells their number alone.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nominations_confirmed_under (p_nomination_id uuid) RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  WITH RECURSIVE below AS (
    SELECT c.id FROM public.nominations c WHERE c.parent_nomination_id = p_nomination_id AND c.confirmed
    UNION ALL
    SELECT c.id FROM public.nominations c JOIN below b ON c.parent_nomination_id = b.id WHERE c.confirmed
  )
  SELECT count(*)::integer FROM below;
$$;

REVOKE
EXECUTE ON FUNCTION private.nomination_ready (uuid),
private.nominations_confirmed_under (uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.nomination_ready (uuid),
private.nominations_confirmed_under (uuid) TO authenticated,
service_role;

--------------------------------------------------------------------------------
-- nomination_entities_confirmed: is every entity this nomination links anon-readable?
--
-- The transitive conjunct of anon_select_nominations, called by nothing else. A nomination links exactly one entity (the CHECK on public.nominations), so the hop is one level deep. What the nomination stands under is not asked, because a confirmed nomination stands only under confirmed ones of confirmed entities (rule 3 of enforce_nomination_confirmation).
--
-- Anon-readable means the entity policy's own predicate, so both policies give one answer. Each arm restates its table's anon SELECT policy, and the biconditional assertion in 16-anon-visibility.test.sql (no nomination visible to anon whose linked entity is not) fails when the two disagree.
--
-- Each arm calls project_open_for_voters and entity_has_confirmed_nomination directly rather than through a composing helper, because a SECURITY DEFINER function is never inlined and every added layer is another per-row call. The same assembly repeats in the eight entity SELECT policies, and 25-matrix-conformance.test.sql holds those eight identical.
--
-- The nomination itself, when it is confirmed and in its entity's project, is a confirmed nomination of the entity, so entity_has_confirmed_nomination is called for the others alone. That halves the time of an anonymous read of a list.
--
-- It does not require the linked entity to belong to the nomination's own project. No constraint declares that, and 07-rpc-security.test.sql section 9 uses a project-A nomination naming project B's candidate as a negative control.
--
-- Denies when the nomination does not exist, and when no FK is set at all.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_entities_confirmed (p_nomination_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT CASE
        WHEN n.candidate_id IS NOT NULL THEN EXISTS (
          SELECT 1
          FROM public.candidates e
          WHERE e.id = n.candidate_id
            AND e.confirmed
            AND public.project_open_for_voters (e.project_id)
            AND ((n.confirmed AND n.project_id = e.project_id) OR private.entity_has_confirmed_nomination ('candidate'::public.entity_type, e.id, e.project_id))
        )
        WHEN n.organization_id IS NOT NULL THEN EXISTS (
          SELECT 1
          FROM public.organizations e
          WHERE e.id = n.organization_id
            AND e.confirmed
            AND public.project_open_for_voters (e.project_id)
            AND ((n.confirmed AND n.project_id = e.project_id) OR private.entity_has_confirmed_nomination ('organization'::public.entity_type, e.id, e.project_id))
        )
        WHEN n.faction_id IS NOT NULL THEN EXISTS (
          SELECT 1
          FROM public.factions e
          WHERE e.id = n.faction_id
            AND e.confirmed
            AND public.project_open_for_voters (e.project_id)
            AND ((n.confirmed AND n.project_id = e.project_id) OR private.entity_has_confirmed_nomination ('faction'::public.entity_type, e.id, e.project_id))
        )
        WHEN n.alliance_id IS NOT NULL THEN EXISTS (
          SELECT 1
          FROM public.alliances e
          WHERE e.id = n.alliance_id
            AND e.confirmed
            AND public.project_open_for_voters (e.project_id)
            AND ((n.confirmed AND n.project_id = e.project_id) OR private.entity_has_confirmed_nomination ('alliance'::public.entity_type, e.id, e.project_id))
        )
        ELSE false
      END
      FROM public.nominations n
      WHERE n.id = p_nomination_id
    ),
    false
  );
$$;

--------------------------------------------------------------------------------
-- enforce_nomination_confirmation: the confirmation transition
--
-- Editing a nomination turns its confirmation off. The system sets the flag, so this is a trigger rather than a policy: a policy can refuse a row but cannot rewrite one. Four rules, in order:
--
--   1. On either verb, a row being confirmed while `nomination_requests_parent` holds for its custom_data is refused. A nomination with a NULL parent either stands on its own or waits for a parent that is not in the system yet, a party for a candidate and an alliance for an organization, and that key is the only difference. Confirming such a row would publish as standing on its own a nominee that asked for a parent.
--   2. On UPDATE, when the caller's effective database role is `authenticated` and the caller does not hold `nomination.confirm` on the row's project, an attempt to turn the flag on is refused by name, and any other edit has the flag forced off. The refusal is explicit so a client never believes an ignored request succeeded. A confirmed nomination with confirmed nominations under it is not edited by such a caller at all, because they would lose their confirmation with it (rule 3): the edit is refused with SQLSTATE OV019.
--   3. A nomination is confirmed only under a parent nomination that is confirmed and whose entity is confirmed (`private.nomination_ready`), so everything above a confirmed nomination is confirmed, whoever writes it. Confirming one under another parent is refused with SQLSTATE OV018. One that was confirmed and is moved under such a parent loses its confirmation. `unconfirm_nominations_under` keeps the rule when the parent changes.
--   4. Otherwise the supplied value stands. That makes an admin's edit-and-confirm a single statement, and keeps a service-role re-seed from unconfirming every row it touches.
--
-- Rule 2 is scoped to the effective database role, not to "the caller has a token": PostgREST sets claims for the service role too, so a token test would make a second `yarn db:seed` unconfirm every row it upserted. 23-nominations-write.test.sql pins that behaviour (two seed runs, zero unconfirmed rows).
--
-- A project editor holds `nomination.edit` but not `nomination.confirm`, so its edits also turn confirmation off and only an admin can restore the flag. That is the review gate.
--
-- On INSERT it also repeats the policy cap on originated unconfirmed parent nominations, so the caller is told the limit. That refusal raises SQLSTATE OV004, a code no other refusal raises, so a client recognises it by the code alone.
--
-- SECURITY INVOKER, unlike validate_nomination: the role test must see the caller's effective role, which owner rights would replace. It reads no table directly; its questions go through `user_can` and private helpers.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_nomination_confirmation () RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
BEGIN
  -- Rule 1: the free-text branch can never be confirmed, on either verb.
  IF NEW.confirmed
     AND public.nomination_requests_parent(NEW.custom_data) THEN
    RAISE EXCEPTION 'Nomination % cannot be confirmed while custom_data carries "requestedParentOrganization" (%): an admin must resolve the requested parent first, or confirming would publish as standing on its own a nominee who asked for a parent',
      COALESCE(NEW.id::text, '(new)'),
      NEW.custom_data ->> 'requestedParentOrganization';
  END IF;

  -- Rule 2: an entity user may edit, and editing unconfirms. Only a holder of nomination.confirm may turn the flag on, and an attempt to do so without it is refused rather than quietly dropped.
  IF TG_OP = 'UPDATE'
     AND current_user = 'authenticated'
     AND NOT public.user_can('project', NEW.project_id, 'nomination.confirm') THEN
    IF NEW.confirmed AND NOT OLD.confirmed THEN
      RAISE EXCEPTION 'Setting nomination % confirmed requires the nomination.confirm permission on project %; editing a nomination always turns its confirmation off',
        NEW.id, NEW.project_id;
    END IF;
    IF OLD.confirmed AND private.nominations_confirmed_under(OLD.id) > 0 THEN
      RAISE EXCEPTION 'Nomination % has confirmed nominations under it, so editing it requires the nomination.confirm permission on project %',
        NEW.id, NEW.project_id
        USING ERRCODE = 'OV019';
    END IF;
    NEW.confirmed := false;
  END IF;

  -- Rule 3: confirmed only under a confirmed parent. A parent that does not exist is validate_nomination's to refuse.
  IF NEW.confirmed
     AND (TG_OP = 'INSERT' OR NOT OLD.confirmed OR NEW.parent_nomination_id IS DISTINCT FROM OLD.parent_nomination_id)
     AND private.nomination_ready(NEW.parent_nomination_id) IS FALSE THEN
    IF TG_OP = 'INSERT' OR NOT OLD.confirmed THEN
      RAISE EXCEPTION 'Nomination % cannot be confirmed: the nomination it is under, or the entity of that nomination, is not confirmed',
        COALESCE(NEW.id::text, '(new)')
        USING ERRCODE = 'OV018';
    END IF;
    NEW.confirmed := false;
  END IF;

  -- The cap on originated unconfirmed parent nominations, at 10.
  --
  -- The `entity_insert_parent_nominations` policy enforces the cap, but a row-level security refusal names the policy and never the limit. A BEFORE INSERT trigger runs ahead of the policy's check, so this message, which names the limit, is the one the caller sees.
  --
  -- Scoped to the population the cap is about: an `authenticated` caller without `project.edit_nominations` inserting an unconfirmed nomination of an organization or of an alliance, the two kinds of row the count holds. Admins may create placeholder parents, and the service-role and owner paths run as other roles.
  IF TG_OP = 'INSERT'
     AND current_user = 'authenticated'
     AND NOT NEW.confirmed
     AND (NEW.organization_id IS NOT NULL OR NEW.alliance_id IS NOT NULL)
     AND NOT public.user_can('project', NEW.project_id, 'project.edit_nominations')
     AND private.caller_unconfirmed_originated_count() >= 10 THEN
    RAISE EXCEPTION 'A caller may originate at most 10 unconfirmed parent nominations; this caller already holds %. An administrator must confirm or reject some before more can be created.',
      private.caller_unconfirmed_originated_count()
      USING ERRCODE = 'OV004';
  END IF;

  -- Rule 4: the supplied value stands.
  RETURN NEW;
END;
$$;

--------------------------------------------------------------------------------
-- unconfirm_nominations_under: a nomination that loses its confirmation takes those under it along
--
-- The other half of rule 3 of `enforce_nomination_confirmation`. The function of AFTER UPDATE triggers on public.nominations and on the three tables whose entities can be a parent (104-nominations.sql), which fire when the row loses its confirmation or a nomination changes its entity. It unconfirms the confirmed nominations directly under the nomination, or under the nominations of the entity, wherever the parent is no longer `private.nomination_ready`. Their own triggers take the next level.
--
-- Each one is recorded as `nomination.unconfirm` for the signed-in user who made the change; a write with no signed-in user records nothing.
--
-- SECURITY DEFINER: the nominations under a parent are mostly other entities' rows, and the rule binds whoever changed the parent.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.unconfirm_nominations_under () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_row record;
BEGIN
  FOR v_row IN
    UPDATE public.nominations c
    SET confirmed = false
    WHERE c.confirmed
      AND c.parent_nomination_id IN (
        SELECT p.id
        FROM public.nominations p
        WHERE CASE TG_TABLE_NAME
          WHEN 'nominations' THEN p.id = NEW.id
          WHEN 'organizations' THEN p.organization_id = NEW.id
          WHEN 'factions' THEN p.faction_id = NEW.id
          WHEN 'alliances' THEN p.alliance_id = NEW.id
        END
      )
      AND NOT private.nomination_ready(c.parent_nomination_id)
    RETURNING c.id, c.project_id, c.entity_type, COALESCE(c.candidate_id, c.organization_id, c.faction_id) AS entity_id
  LOOP
    IF auth.uid() IS NOT NULL THEN
      PERFORM private.audit_record_as(
        auth.uid(), v_row.project_id, v_row.entity_type, v_row.entity_id, 'nomination.unconfirm', ARRAY[v_row.id::text]);
    END IF;
  END LOOP;
  RETURN NULL;
END;
$$;

-- A nomination is confirmed only under a confirmed parent nomination of a confirmed entity, so those under one that stops being so are unconfirmed. AFTER and without a column list, because a BEFORE trigger is what turns the confirmation of an edited row off.
CREATE TRIGGER unconfirm_nominations_under_after_update
AFTER UPDATE ON public.nominations FOR EACH ROW WHEN (
  (
    OLD.confirmed
    AND NOT NEW.confirmed
  )
  OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
  OR NEW.faction_id IS DISTINCT FROM OLD.faction_id
  OR NEW.alliance_id IS DISTINCT FROM OLD.alliance_id
)
EXECUTE FUNCTION public.unconfirm_nominations_under ();

CREATE TRIGGER unconfirm_nominations_under_after_update
AFTER UPDATE ON public.organizations FOR EACH ROW WHEN (
  OLD.confirmed
  AND NOT NEW.confirmed
)
EXECUTE FUNCTION public.unconfirm_nominations_under ();

CREATE TRIGGER unconfirm_nominations_under_after_update
AFTER UPDATE ON public.factions FOR EACH ROW WHEN (
  OLD.confirmed
  AND NOT NEW.confirmed
)
EXECUTE FUNCTION public.unconfirm_nominations_under ();

CREATE TRIGGER unconfirm_nominations_under_after_update
AFTER UPDATE ON public.alliances FOR EACH ROW WHEN (
  OLD.confirmed
  AND NOT NEW.confirmed
)
EXECUTE FUNCTION public.unconfirm_nominations_under ();

-- Not an RPC. A trigger fires whatever EXECUTE its function carries, so nothing is lost by revoking it from the API roles.
REVOKE
EXECUTE ON FUNCTION public.unconfirm_nominations_under ()
FROM
  PUBLIC,
  anon,
  authenticated;

--------------------------------------------------------------------------------
-- entity_nominations: the nominations of ONE entity of any type, as get_entity_nominations answers them
--
-- It asks nothing about the caller: get_entity_nominations and admin_get_nomination_panel (509-admin-nomination-review-rpcs.sql) ask who may read before they call it, so no API role holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.entity_nominations (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', n.id,
          'election_id', n.election_id, 'election_name', e.name,
          'constituency_id', n.constituency_id, 'constituency_name', c.name,
          'election_round', n.election_round, 'election_symbol', n.election_symbol,
          'confirmed', n.confirmed, 'custom_data', n.custom_data, 'updated_at', n.updated_at,
          'writable', private.nomination_writable(n, e, p_entity_type),
          'confirmed_under', private.nominations_confirmed_under(n.id),
          'parent', CASE WHEN p.id IS NULL THEN NULL ELSE jsonb_build_object(
            'entity_type', p.entity_type,
            'entity_id', COALESCE(p.organization_id, p.faction_id, p.alliance_id),
            'name', COALESCE(po.name, pf.name, pa.name),
            'short_name', COALESCE(po.short_name, pf.short_name, pa.short_name)) END)
        ORDER BY n.sort_order NULLS LAST, n.id)
      FROM public.nominations n
      JOIN public.elections e ON e.id = n.election_id
      JOIN public.constituencies c ON c.id = n.constituency_id
      LEFT JOIN public.nominations p ON p.id = n.parent_nomination_id
      LEFT JOIN public.organizations po ON po.id = p.organization_id
      LEFT JOIN public.factions pf ON pf.id = p.faction_id
      LEFT JOIN public.alliances pa ON pa.id = p.alliance_id
      WHERE n.project_id = p_project_id
        AND (
          (p_entity_type = 'candidate' AND n.candidate_id = p_entity_id)
          OR (p_entity_type = 'organization' AND n.organization_id = p_entity_id)
          OR (p_entity_type = 'faction' AND n.faction_id = p_entity_id)
          OR (p_entity_type = 'alliance' AND n.alliance_id = p_entity_id)
        )
    ),
    '[]'::jsonb
  );
$$;

--------------------------------------------------------------------------------
-- create_invitations RPC: seed a batch of invitations in one project, stating whether each invited entity is confirmed and which nominations it holds
--
-- p_project_id, p_invitations and p_confirm_entity are REQUIRED and none carries a DEFAULT: every row of the batch belongs to p_project_id, and a NULL p_confirm_entity is refused. p_invitations is a JSON array of items `{ scope?, role?, target_type?, target_id?, external_id?, email?, expires_at?, nominations? }`. `scope` defaults to `entity` and `role` to `editor`. An entity-scope item names its entity by `target_type` and exactly one of `target_id` and `external_id`; a project-scope item promises a role on p_project_id itself. An item with an `email` is bound to that address, and one without gets a generated code.
--
-- The plaintext of a generated code exists only in this function's return value: the table holds its hash, which no API role can read, so a code that is lost is replaced by deleting the unclaimed invitation and seeding another. The code is read from the transaction-local setting the insert trigger writes, and the setting is cleared straight after.
--
-- SECURITY INVOKER: each row is inserted as the caller, so the INSERT policy of public.invitations decides who may promise which grant, exactly as it does for a direct insert, and this body holds no authority rule of its own. An `external_id` is resolved under the caller's row-level security, inside p_project_id only. The nominations are written as the caller too, so the policies, the column grants and the triggers of public.nominations decide every statement. A service-role caller bypasses the policies and is bound by the tables' CHECK constraints and triggers.
--
-- p_confirm_entity says whether the call confirms the entities it invites. `true` confirms each named entity of the batch, in the same transaction and as the caller, so enforce_entity_immutability asks `entity.confirm`. A candidate has a name when its first and last name are both non-blank; the other three types when their localized `name` has text. An entity without a name stays unconfirmed. `false` confirms no one. No call unconfirms an entity, no item key overrides the call's value, a project-scope promise confirms nothing, and deleting the invitation later leaves the entity confirmed.
--
-- NOMINATIONS. An entity-scope item for a candidate or an organization may carry `nominations`, a JSON array of nomination objects of the invited entity. The array is checked by `private.nomination_list_checked`, so it holds at most 1000 objects, and the shape of each object by `private.nomination_object_checked`, as set_entity_nominations checks its own. The keys of one object:
--   id              - a uuid: the object describes that nomination of the invited entity. Absent: it describes a new one.
--   election_id     - a uuid, required: an election of p_project_id the caller can read. With `id` it must be the stored row's.
--   constituency_id - a uuid, required. With `id` it must be the stored row's: an invitation moves no nomination.
--   election_round  - an integer, optional. A new nomination without one is written at its election's current_round. With `id`, a stated round must be the stored row's.
--   election_symbol - a string or null. It is trimmed; a blank one is stored as NULL, and one longer than 50 characters is refused.
--   parent          - `{"kind":"none"}`, `{"kind":"entity","entity_type","entity_id"}`, `{"kind":"other","name"}` or `{"kind":"keep"}`, as set_entity_nominations takes them; `keep` only with an `id`. A candidate names an organization and an organization an alliance.
--   confirmed       - true or false, required on every object.
--   custom_data     - a JSON object, optional, written over the stored custom data key by key. It may not carry `requestedParentOrganization`, which only a parent of kind `other` sets.
--   name, short_name, info, color, image - a JSON object or null; sort_order - an integer or null; subtype, external_id - a string or null. Each optional.
-- On an object with an `id`, a column the object does not state keeps its stored value. Any other key is not read.
--
-- An object creates or updates a nomination; an invitation never deletes one. For a parent of kind `entity`, the parent's nomination at the contest is asked of `private.parent_nomination_resolved`, which refuses a parent of another project and creates the parent's bare, unconfirmed row where it holds none. A new nomination is then inserted with its parent set and without `confirmed`, which the INSERT column grant leaves out, so it starts unconfirmed, and an object that states it confirmed is confirmed by an UPDATE of the new row. An object with an `id` whose values all equal the stored row's is not written; otherwise one UPDATE writes every column at its target, the stated confirmation included. The custom data is the stated object written over the stored one, then `other` sets the requested name, `entity` and `none` remove it, and `keep` leaves it, as `private.nomination_parent_target` states for both nomination writers.
--
-- Every UPDATE reads back the confirmation it wrote. Row-level security refuses an UPDATE without an error, and enforce_nomination_confirmation turns off the confirmation of a row that a caller without `nomination.confirm` edits; so an UPDATE that affects no row, a parent's nomination that cannot be found after it was created, and a confirmation read back other than the one stated each raise SQLSTATE 42501 with `<label> could not be written as stated`. Confirming a nomination under a parent that is not confirmed, a parent the call created included, is refused with SQLSTATE OV018. A caller without `nomination.confirm` that states a new nomination confirmed meets enforce_nomination_confirmation's own refusal.
--
-- Where an election's nomination shape requires a candidate's nomination to have a parent or a requested name, `validate_nomination_parent_required` judges it when the transaction ends. A call that wrote a nomination forces that constraint after its last item and sets it back to deferred, so the refusal (SQLSTATE 23514) is raised inside the call. A call that wrote none leaves the rows an earlier statement of the caller's transaction left pending to the end of the transaction.
--
-- Each item is checked before anything of it is written, its nominations whole, and is then written in this order: the invitation, the entity's confirmation, the nominations. The function creates no entity and no user and sends nothing. The whole batch is the caller's one transaction: a refused item, a duplicate or an unknown `external_id` raises, and no row of the batch is written. A malformed batch, item or object raises SQLSTATE 22023 naming the item's index, and an object's as `p_invitations[<i>].nominations[<j>]`, and never an address. Refused besides the shapes: `nominations` on a project-scope item or on an item for a faction or an alliance; the nominations of one entity on two items of the batch; nominations for an invited entity that is no entity of p_project_id the caller can read; an `id` that another object of the array names or that names no nomination of the invited entity; an election, a constituency or a round other than the named nomination's.
--
-- Returns a JSON array with one object per item, in order: `id`, `scope`, `target_type`, `target_id`, `role`, `email`, `expires_at`, `code` (the generated code as `XXXX-XXXX-XXXX`, or null on an email item) and `entity_confirmed`, the invited entity's confirmation after the item as the caller reads it (null on a project-scope item and for an entity the caller cannot read). An item that states `nominations` also answers `nominations`: `{"inserted", "updated", "unchanged", "parents_created"}`, each a count of nominations, `parents_created` counting the rows created for a party or an alliance.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_invitations (
  p_project_id uuid,
  p_invitations jsonb,
  p_confirm_entity boolean
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  c_requested constant text := 'requestedParentOrganization';
  v_item jsonb;
  v_ordinality bigint;
  v_index bigint;
  v_scope public.grant_scope_type;
  v_role public.grant_role_type;
  v_target_type public.entity_type;
  v_target_id uuid;
  v_external_id text;
  v_email text;
  v_expires_at timestamptz;
  v_id uuid;
  v_code text;
  v_entity_confirmed boolean;
  v_out jsonb := '[]'::jsonb;
  -- The nominations of one item.
  v_has_nominations boolean;
  v_entity_key text;
  v_entity_keys text[] := ARRAY[]::text[];
  v_parent_type public.entity_type;
  v_object jsonb;
  v_object_ordinality bigint;
  v_label text;
  v_checked jsonb;
  v_nomination_id uuid;
  v_named_ids uuid[];
  v_round integer;
  v_stored jsonb;
  v_columns jsonb;
  v_column text;
  v_column_type text;
  v_value jsonb;
  v_item_plan jsonb;
  v_entry jsonb;
  v_is_new boolean;
  v_kind text;
  v_target_parent uuid;
  v_parent_created boolean;
  v_target_custom jsonb;
  v_target jsonb;
  v_row_id uuid;
  v_row_confirmed boolean;
  v_inserted integer;
  v_updated integer;
  v_unchanged integer;
  v_parents_created integer;
  v_wrote_nomination boolean := false;
BEGIN
  IF p_confirm_entity IS NULL THEN
    RAISE EXCEPTION 'create_invitations: p_confirm_entity must be true or false'
      USING ERRCODE = '22023';
  END IF;

  IF p_invitations IS NULL OR jsonb_typeof(p_invitations) <> 'array' THEN
    RAISE EXCEPTION 'create_invitations: p_invitations must be a JSON array'
      USING ERRCODE = '22023';
  END IF;

  FOR v_item, v_ordinality IN
    SELECT t.item, t.ordinality
    FROM jsonb_array_elements(p_invitations) WITH ORDINALITY AS t (item, ordinality)
  LOOP
    v_index := v_ordinality - 1;

    IF jsonb_typeof(v_item) <> 'object' THEN
      RAISE EXCEPTION 'create_invitations: p_invitations[%] must be a JSON object', v_index
        USING ERRCODE = '22023';
    END IF;

    v_scope := COALESCE(v_item ->> 'scope', 'entity')::public.grant_scope_type;
    v_role := COALESCE(v_item ->> 'role', 'editor')::public.grant_role_type;
    v_target_type := (v_item ->> 'target_type')::public.entity_type;
    v_target_id := (v_item ->> 'target_id')::uuid;
    v_external_id := v_item ->> 'external_id';
    v_email := NULLIF(lower(btrim(v_item ->> 'email')), '');
    v_expires_at := (v_item ->> 'expires_at')::timestamptz;

    IF v_scope = 'entity' THEN
      IF v_target_type IS NULL THEN
        RAISE EXCEPTION 'create_invitations: p_invitations[%] is an entity-scope item and needs a target_type', v_index
          USING ERRCODE = '22023';
      END IF;
      IF num_nonnulls(v_target_id, v_external_id) <> 1 THEN
        RAISE EXCEPTION 'create_invitations: p_invitations[%] must name its entity by exactly one of target_id and external_id', v_index
          USING ERRCODE = '22023';
      END IF;
      IF v_external_id IS NOT NULL THEN
        -- Read as the caller, inside the named project only: an entity of another project, or one the caller cannot see, is not found.
        CASE v_target_type
          WHEN 'candidate' THEN
            SELECT e.id INTO v_target_id FROM public.candidates e WHERE e.project_id = p_project_id AND e.external_id = v_external_id;
          WHEN 'organization' THEN
            SELECT e.id INTO v_target_id FROM public.organizations e WHERE e.project_id = p_project_id AND e.external_id = v_external_id;
          WHEN 'faction' THEN
            SELECT e.id INTO v_target_id FROM public.factions e WHERE e.project_id = p_project_id AND e.external_id = v_external_id;
          WHEN 'alliance' THEN
            SELECT e.id INTO v_target_id FROM public.alliances e WHERE e.project_id = p_project_id AND e.external_id = v_external_id;
        END CASE;
        IF v_target_id IS NULL THEN
          RAISE EXCEPTION 'create_invitations: p_invitations[%] names no % with that external_id in the project', v_index, v_target_type
            USING ERRCODE = '22023';
        END IF;
      END IF;
    ELSE
      IF v_external_id IS NOT NULL THEN
        RAISE EXCEPTION 'create_invitations: p_invitations[%] names an external_id, which only an entity-scope item may', v_index
          USING ERRCODE = '22023';
      END IF;
      IF v_scope = 'project' THEN
        v_target_id := COALESCE(v_target_id, p_project_id);
      END IF;
    END IF;

    -- The item's nominations, checked whole before anything of the item is written. Each object's checked values are kept in the item plan.
    v_has_nominations := v_item ? 'nominations';
    v_item_plan := '[]'::jsonb;
    IF v_has_nominations THEN
      IF v_scope <> 'entity' THEN
        RAISE EXCEPTION 'create_invitations: p_invitations[%] states nominations, which only an entity-scope item may', v_index
          USING ERRCODE = '22023';
      END IF;
      IF v_target_type NOT IN ('candidate', 'organization') THEN
        RAISE EXCEPTION 'create_invitations: p_invitations[%] states nominations for % %, which only a candidate or an organization may hold',
          v_index, (CASE v_target_type WHEN 'alliance' THEN 'an' ELSE 'a' END), v_target_type
          USING ERRCODE = '22023';
      END IF;

      PERFORM private.nomination_list_checked(
        v_item -> 'nominations', 'create_invitations', format('p_invitations[%s].nominations', v_index));

      v_entity_key := v_target_type::text || ':' || v_target_id::text;
      IF v_entity_key = ANY (v_entity_keys) THEN
        RAISE EXCEPTION 'create_invitations: p_invitations[%] states nominations for an entity an earlier item of the batch states them for', v_index
          USING ERRCODE = '22023';
      END IF;
      v_entity_keys := v_entity_keys || v_entity_key;

      -- Read as the caller, before the invitation's policy has judged the caller: an entity the caller cannot read is no entity of the project, so the refusal says nothing about rows the caller cannot see.
      CASE v_target_type
        WHEN 'candidate' THEN
          PERFORM 1 FROM public.candidates e WHERE e.id = v_target_id AND e.project_id = p_project_id;
        ELSE
          PERFORM 1 FROM public.organizations e WHERE e.id = v_target_id AND e.project_id = p_project_id;
      END CASE;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'create_invitations: p_invitations[%] states nominations for an entity that is no entity of the project', v_index
          USING ERRCODE = '22023';
      END IF;

      -- A candidate stands under an organization and an organization under an alliance.
      v_parent_type := CASE v_target_type
        WHEN 'candidate' THEN 'organization'::public.entity_type
        ELSE 'alliance'::public.entity_type
      END;
      v_named_ids := ARRAY[]::uuid[];

      FOR v_object, v_object_ordinality IN
        SELECT t.item, t.ordinality
        FROM jsonb_array_elements(v_item -> 'nominations') WITH ORDINALITY AS t (item, ordinality)
      LOOP
        v_label := format('p_invitations[%s].nominations[%s]', v_index, v_object_ordinality - 1);

        -- The shape of the object, then the keys only an invitation reads, then the checks that read rows.
        v_checked := private.nomination_object_checked(v_object, v_parent_type, 'create_invitations', v_label);
        v_nomination_id := (v_checked ->> 'id')::uuid;

        IF jsonb_typeof(v_object -> 'confirmed') IS DISTINCT FROM 'boolean' THEN
          RAISE EXCEPTION 'create_invitations: % needs confirmed, which is true or false', v_label
            USING ERRCODE = '22023';
        END IF;

        IF v_object ? 'election_round'
           AND (jsonb_typeof(v_object -> 'election_round') <> 'number'
             OR NOT pg_input_is_valid(v_object ->> 'election_round', 'integer')) THEN
          RAISE EXCEPTION 'create_invitations: % has an election_round that is not an integer', v_label
            USING ERRCODE = '22023';
        END IF;

        SELECT e.current_round INTO v_round
        FROM public.elections e
        WHERE e.id = (v_checked ->> 'election_id')::uuid
          AND e.project_id = p_project_id;
        IF NOT FOUND THEN
          RAISE EXCEPTION 'create_invitations: % names an election_id that is no election of the project the caller can read', v_label
            USING ERRCODE = '22023';
        END IF;
        IF v_object ? 'election_round' THEN
          v_round := (v_object ->> 'election_round')::integer;
        END IF;

        -- The stated columns, each by its JSON type; the symbol as the shape check trimmed it.
        v_columns := CASE
          WHEN v_object ? 'election_symbol' THEN jsonb_build_object('election_symbol', v_checked ->> 'symbol')
          ELSE '{}'::jsonb
        END;
        FOR v_column, v_column_type IN
          SELECT c.column_name, c.json_type
          FROM (
            VALUES
              (1, 'name', 'a JSON object'),
              (2, 'short_name', 'a JSON object'),
              (3, 'info', 'a JSON object'),
              (4, 'color', 'a JSON object'),
              (5, 'image', 'a JSON object'),
              (6, 'sort_order', 'an integer'),
              (7, 'subtype', 'a string'),
              (8, 'external_id', 'a string')
          ) AS c (ordinal, column_name, json_type)
          ORDER BY c.ordinal
        LOOP
          IF v_object ? v_column THEN
            v_value := v_object -> v_column;
            IF jsonb_typeof(v_value) <> 'null' AND NOT (CASE v_column_type
                WHEN 'a JSON object' THEN jsonb_typeof(v_value) = 'object'
                WHEN 'an integer' THEN jsonb_typeof(v_value) = 'number' AND pg_input_is_valid(v_value #>> '{}', 'integer')
                ELSE jsonb_typeof(v_value) = 'string'
              END) THEN
              RAISE EXCEPTION 'create_invitations: % has a % that is neither % nor null', v_label, v_column, v_column_type
                USING ERRCODE = '22023';
            END IF;
            v_columns := v_columns || jsonb_build_object(v_column, v_value);
          END IF;
        END LOOP;

        IF v_object ? 'custom_data' THEN
          IF jsonb_typeof(v_object -> 'custom_data') <> 'object' THEN
            RAISE EXCEPTION 'create_invitations: % has a custom_data that is not a JSON object', v_label
              USING ERRCODE = '22023';
          END IF;
          IF (v_object -> 'custom_data') ? c_requested THEN
            RAISE EXCEPTION 'create_invitations: % states requestedParentOrganization in custom_data, which only a parent of kind other sets', v_label
              USING ERRCODE = '22023';
          END IF;
        END IF;

        v_stored := NULL;
        IF v_nomination_id IS NOT NULL THEN
          IF v_nomination_id = ANY (v_named_ids) THEN
            RAISE EXCEPTION 'create_invitations: % names an id that another object of the array names', v_label
              USING ERRCODE = '22023';
          END IF;
          v_named_ids := v_named_ids || v_nomination_id;

          -- The stored row, read as the caller: a nomination of the invited entity in p_project_id.
          SELECT jsonb_build_object(
              'election_id', n.election_id,
              'constituency_id', n.constituency_id,
              'election_round', n.election_round,
              'election_symbol', n.election_symbol,
              'parent_nomination_id', n.parent_nomination_id,
              'custom_data', n.custom_data,
              'confirmed', n.confirmed,
              'name', n.name,
              'short_name', n.short_name,
              'info', n.info,
              'color', n.color,
              'image', n.image,
              'sort_order', n.sort_order,
              'subtype', n.subtype,
              'external_id', n.external_id)
          INTO v_stored
          FROM public.nominations n
          WHERE n.id = v_nomination_id
            AND n.project_id = p_project_id
            AND CASE v_target_type
              WHEN 'candidate' THEN n.candidate_id = v_target_id
              ELSE n.organization_id = v_target_id
            END;
          IF v_stored IS NULL THEN
            RAISE EXCEPTION 'create_invitations: % names an id that is no nomination of the invited entity', v_label
              USING ERRCODE = '22023';
          END IF;

          IF (v_stored ->> 'election_id')::uuid <> (v_checked ->> 'election_id')::uuid THEN
            RAISE EXCEPTION 'create_invitations: % names an election_id other than its nomination''s', v_label
              USING ERRCODE = '22023';
          END IF;
          IF (v_stored ->> 'constituency_id')::uuid <> (v_checked ->> 'constituency_id')::uuid THEN
            RAISE EXCEPTION 'create_invitations: % names a constituency_id other than its nomination''s; an invitation moves no nomination', v_label
              USING ERRCODE = '22023';
          END IF;
          IF v_object ? 'election_round'
             AND (v_stored ->> 'election_round')::integer IS DISTINCT FROM v_round THEN
            RAISE EXCEPTION 'create_invitations: % names an election_round other than its nomination''s', v_label
              USING ERRCODE = '22023';
          END IF;
          v_round := (v_stored ->> 'election_round')::integer;
        ELSIF v_checked ->> 'kind' = 'keep' THEN
          RAISE EXCEPTION 'create_invitations: % keeps a parent, which only an object that names an id may', v_label
            USING ERRCODE = '22023';
        END IF;

        v_item_plan := v_item_plan || jsonb_build_array(jsonb_build_object(
          'label', v_label,
          'id', v_nomination_id,
          'election_id', v_checked -> 'election_id',
          'constituency_id', v_checked -> 'constituency_id',
          'round', v_round,
          'kind', v_checked -> 'kind',
          'parent_entity_id', v_checked -> 'parent_entity_id',
          'name', v_checked -> 'name',
          'confirmed', v_object -> 'confirmed',
          'custom_data', v_object -> 'custom_data',
          'columns', v_columns,
          'stored', v_stored));
      END LOOP;
    END IF;

    INSERT INTO public.invitations (project_id, scope, target_type, target_id, role, email, expires_at)
    VALUES (p_project_id, v_scope, v_target_type, v_target_id, v_role, v_email, v_expires_at)
    RETURNING id INTO v_id;

    v_code := NULLIF(current_setting('openvaa.generated_invitation_code', true), '');
    PERFORM set_config('openvaa.generated_invitation_code', '', true);

    IF p_confirm_entity AND v_scope = 'entity' THEN
      CASE v_target_type
        WHEN 'candidate' THEN
          UPDATE public.candidates e SET confirmed = true
          WHERE e.id = v_target_id AND e.project_id = p_project_id AND NOT e.confirmed
            AND btrim(e.first_name) <> '' AND btrim(e.last_name) <> '';
        WHEN 'organization' THEN
          UPDATE public.organizations e SET confirmed = true
          WHERE e.id = v_target_id AND e.project_id = p_project_id AND NOT e.confirmed
            AND private.localized_has_text(e.name);
        WHEN 'faction' THEN
          UPDATE public.factions e SET confirmed = true
          WHERE e.id = v_target_id AND e.project_id = p_project_id AND NOT e.confirmed
            AND private.localized_has_text(e.name);
        WHEN 'alliance' THEN
          UPDATE public.alliances e SET confirmed = true
          WHERE e.id = v_target_id AND e.project_id = p_project_id AND NOT e.confirmed
            AND private.localized_has_text(e.name);
      END CASE;
    END IF;

    -- The item's nominations, in the order of its array.
    v_inserted := 0;
    v_updated := 0;
    v_unchanged := 0;
    v_parents_created := 0;
    FOR v_entry IN
      SELECT t.entry
      FROM jsonb_array_elements(v_item_plan) WITH ORDINALITY AS t (entry, ordinality)
      ORDER BY t.ordinality
    LOOP
      v_label := v_entry ->> 'label';
      v_stored := v_entry -> 'stored';
      v_is_new := jsonb_typeof(v_stored) IS DISTINCT FROM 'object';
      v_kind := v_entry ->> 'kind';
      v_round := (v_entry ->> 'round')::integer;

      -- The custom data: the stated keys over the stored ones.
      v_target_custom := NULLIF(v_stored -> 'custom_data', 'null'::jsonb);
      IF jsonb_typeof(v_entry -> 'custom_data') = 'object' THEN
        v_target_custom := CASE WHEN jsonb_typeof(v_target_custom) = 'object' THEN v_target_custom ELSE '{}'::jsonb END
          || (v_entry -> 'custom_data');
      END IF;

      -- The parent and the custom data for the parent's kind; `entity` then asks for the parent's nomination at the contest, created where it holds none.
      SELECT t.parent_nomination_id, t.custom_data
      INTO v_target_parent, v_target_custom
      FROM private.nomination_parent_target(
        v_kind, (v_stored ->> 'parent_nomination_id')::uuid, v_target_custom, v_entry ->> 'name') AS t;

      IF v_kind = 'entity' THEN
        SELECT r.nomination_id, r.created
        INTO v_target_parent, v_parent_created
        FROM private.parent_nomination_resolved(
          p_project_id, v_parent_type, (v_entry ->> 'parent_entity_id')::uuid,
          (v_entry ->> 'election_id')::uuid, (v_entry ->> 'constituency_id')::uuid, v_round,
          'create_invitations', v_label) AS r;

        IF v_parent_created THEN
          v_parents_created := v_parents_created + 1;
          v_wrote_nomination := true;
        END IF;
        IF v_target_parent IS NULL THEN
          RAISE EXCEPTION 'create_invitations: % could not be written as stated', v_label
            USING ERRCODE = '42501';
        END IF;
      END IF;

      -- What the row is to hold: each column stated, or as stored when not stated.
      v_target := CASE WHEN v_is_new THEN '{}'::jsonb ELSE v_stored END
        || jsonb_build_object(
          'parent_nomination_id', v_target_parent,
          'custom_data', v_target_custom,
          'confirmed', v_entry -> 'confirmed')
        || (v_entry -> 'columns');

      IF v_is_new THEN
        INSERT INTO public.nominations (
          project_id, candidate_id, organization_id,
          election_id, constituency_id, election_round, parent_nomination_id, election_symbol, custom_data,
          name, short_name, info, color, image, sort_order, subtype, external_id
        )
        VALUES (
          p_project_id,
          CASE WHEN v_target_type = 'candidate' THEN v_target_id END,
          CASE WHEN v_target_type = 'organization' THEN v_target_id END,
          (v_entry ->> 'election_id')::uuid, (v_entry ->> 'constituency_id')::uuid, v_round,
          v_target_parent, v_target ->> 'election_symbol', v_target_custom,
          NULLIF(v_target -> 'name', 'null'::jsonb), NULLIF(v_target -> 'short_name', 'null'::jsonb),
          NULLIF(v_target -> 'info', 'null'::jsonb), NULLIF(v_target -> 'color', 'null'::jsonb),
          NULLIF(v_target -> 'image', 'null'::jsonb), (v_target ->> 'sort_order')::integer,
          v_target ->> 'subtype', v_target ->> 'external_id'
        )
        RETURNING id INTO v_row_id;
        v_inserted := v_inserted + 1;
        v_wrote_nomination := true;

        -- A new row starts unconfirmed; a stated confirmation is a write of its own.
        IF (v_target ->> 'confirmed')::boolean THEN
          UPDATE public.nominations n
          SET confirmed = true
          WHERE n.id = v_row_id
          RETURNING n.confirmed INTO v_row_confirmed;
          IF NOT FOUND OR v_row_confirmed IS DISTINCT FROM true THEN
            RAISE EXCEPTION 'create_invitations: % could not be written as stated', v_label
              USING ERRCODE = '42501';
          END IF;
        END IF;
      ELSIF v_target IS NOT DISTINCT FROM v_stored THEN
        v_unchanged := v_unchanged + 1;
      ELSE
        v_row_id := (v_entry ->> 'id')::uuid;
        UPDATE public.nominations n
        SET election_symbol = v_target ->> 'election_symbol',
            parent_nomination_id = v_target_parent,
            custom_data = v_target_custom,
            confirmed = (v_target ->> 'confirmed')::boolean,
            name = NULLIF(v_target -> 'name', 'null'::jsonb),
            short_name = NULLIF(v_target -> 'short_name', 'null'::jsonb),
            info = NULLIF(v_target -> 'info', 'null'::jsonb),
            color = NULLIF(v_target -> 'color', 'null'::jsonb),
            image = NULLIF(v_target -> 'image', 'null'::jsonb),
            sort_order = (v_target ->> 'sort_order')::integer,
            subtype = v_target ->> 'subtype',
            external_id = v_target ->> 'external_id'
        WHERE n.id = v_row_id
        RETURNING n.confirmed INTO v_row_confirmed;
        IF FOUND AND (v_target ->> 'confirmed')::boolean AND NOT v_row_confirmed AND private.nomination_ready(v_target_parent) IS FALSE THEN
          RAISE EXCEPTION 'create_invitations: % is confirmed under a parent that is not', v_label
            USING ERRCODE = 'OV018';
        END IF;
        -- Row-level security hides a row without an error, and a caller without nomination.confirm has its edit unconfirmed: either is a statement not written as stated.
        IF NOT FOUND OR v_row_confirmed IS DISTINCT FROM (v_target ->> 'confirmed')::boolean THEN
          RAISE EXCEPTION 'create_invitations: % could not be written as stated', v_label
            USING ERRCODE = '42501';
        END IF;
        v_updated := v_updated + 1;
        v_wrote_nomination := true;
      END IF;
    END LOOP;

    -- The invited entity's confirmation after the item, as the caller reads it.
    v_entity_confirmed := NULL;
    IF v_scope = 'entity' THEN
      CASE v_target_type
        WHEN 'candidate' THEN
          SELECT e.confirmed INTO v_entity_confirmed FROM public.candidates e WHERE e.id = v_target_id AND e.project_id = p_project_id;
        WHEN 'organization' THEN
          SELECT e.confirmed INTO v_entity_confirmed FROM public.organizations e WHERE e.id = v_target_id AND e.project_id = p_project_id;
        WHEN 'faction' THEN
          SELECT e.confirmed INTO v_entity_confirmed FROM public.factions e WHERE e.id = v_target_id AND e.project_id = p_project_id;
        WHEN 'alliance' THEN
          SELECT e.confirmed INTO v_entity_confirmed FROM public.alliances e WHERE e.id = v_target_id AND e.project_id = p_project_id;
      END CASE;
    END IF;

    v_out := v_out || jsonb_build_array(
      jsonb_build_object(
        'id', v_id,
        'scope', v_scope,
        'target_type', v_target_type,
        'target_id', v_target_id,
        'role', v_role,
        'email', v_email,
        'expires_at', v_expires_at,
        'code', v_code,
        'entity_confirmed', v_entity_confirmed
      ) || CASE
        WHEN v_has_nominations THEN jsonb_build_object(
          'nominations', jsonb_build_object(
            'inserted', v_inserted,
            'updated', v_updated,
            'unchanged', v_unchanged,
            'parents_created', v_parents_created))
        ELSE '{}'::jsonb
      END
    );
  END LOOP;

  -- Raise the end-of-transaction parent rule inside this call when it wrote a nomination, and leave the constraint deferred.
  IF v_wrote_nomination THEN
    SET CONSTRAINTS public.validate_nomination_parent_required IMMEDIATE;
    SET CONSTRAINTS public.validate_nomination_parent_required DEFERRED;
  END IF;

  RETURN v_out;
END;
$$;

--------------------------------------------------------------------------------
-- admin_get_nomination_panel: the nominations of ONE entity of a project the caller administers, with each one's parent status
--
-- The array get_entity_nominations returns, in its order, each element extended with:
-- - `parent_status`: `requested` when the nomination names a requested parent (public.nomination_requests_parent), else `provisional` when its parent nomination is a provisional parent a contestant created (private.nomination_is_provisional), else `linked` when it has a parent nomination, else `none`;
-- - `parent_nomination_id` and `parent_confirmed`: the parent nomination's id, and whether it and its entity are both confirmed, without which the nomination cannot be; or JSON nulls;
-- - `parent_required`: whether the election's nomination shape requires the entity's nomination to have a parent;
-- - `listed_under`: how many nominations are listed under this one. A nomination with any is neither deleted nor moved to another contest.
--
-- For a caller who holds `project.edit_nominations` on p_project_id when the entity named, of any of the four types, lies in that project. Returns NULL -- never raises -- when a parameter is NULL, when the entity is not in the project or does not exist, and to a caller without the permission, which covers the entity's own editor.
--
-- SECURITY DEFINER because the provisional test reads public.grants and a parent is returned where the caller's own policies may refuse it. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_get_nomination_panel (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR p_entity_type IS NULL OR p_entity_id IS NULL
     OR (
       private.entity_project_id(p_entity_type, p_entity_id) = p_project_id
       AND COALESCE(public.user_can('project', p_project_id, 'project.edit_nominations'), false)
     ) IS NOT TRUE THEN
    RETURN NULL;
  END IF;

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        x.value || jsonb_build_object(
          'parent_status', CASE
            WHEN public.nomination_requests_parent(n.custom_data) THEN 'requested'
            WHEN p.id IS NULL THEN 'none'
            WHEN private.nomination_is_provisional(p) THEN 'provisional'
            ELSE 'linked'
          END,
          'parent_nomination_id', p.id,
          'parent_confirmed', p.confirmed AND COALESCE(
            (SELECT o.confirmed FROM public.organizations o WHERE o.id = p.organization_id),
            (SELECT f.confirmed FROM public.factions f WHERE f.id = p.faction_id),
            (SELECT a.confirmed FROM public.alliances a WHERE a.id = p.alliance_id)),
          'parent_required', COALESCE(public.nomination_shape_rule(e.nomination_shape, n.entity_type) = 'parent_required', false),
          'listed_under', (SELECT count(*) FROM public.nominations c WHERE c.parent_nomination_id = n.id))
        ORDER BY x.ordinality)
      FROM jsonb_array_elements(private.entity_nominations(p_project_id, p_entity_type, p_entity_id))
        WITH ORDINALITY AS x (value, ordinality)
      JOIN public.nominations n ON n.id = (x.value ->> 'id')::uuid
      JOIN public.elections e ON e.id = n.election_id
      LEFT JOIN public.nominations p ON p.id = n.parent_nomination_id
    ),
    '[]'::jsonb
  );
END;
$$;

--------------------------------------------------------------------------------
-- admin_nomination_actions: an administrator's resolutions and corrections of nominations and name requests
--
-- p_actions is an array of 1 to 1000 actions on p_project_id. A `members` list holds 1 to 1000 distinct `{ "id", "version" }` of nominations; every `version`, `request_version` and `entity_version` is the `updated_at` the caller read, as PostgREST returned it.
-- - `{ "action": "link", "members", "parent_entity_id" }`: each member is placed under the named party's nomination at the member's own election, constituency and round, found or created (private.parent_nomination_resolved), and its requested parent is cleared. A candidate's parent is an organization, an organization's an alliance.
-- - `{ "action": "create", "members", "entity": { "name", "short_name"?, "color"? } }`: inserts the party, an organization for candidate members and an alliance for organization members, confirmed, then links as `link` does.
-- - `{ "action": "accept", "members" }`: reads the requested name from the members, which must agree on it under private.requested_name_key, and links to the project's one party whose name in any locale has that key; with none, creates a confirmed party holding only the name, trimmed and with its inner blanks collapsed (private.blank_collapsed), in the project's default locale; with several, refuses the row `ambiguous`.
-- - `{ "action": "reject", "members", "reason"? }`: clears the requested parent and leaves each member without a parent.
-- - `{ "action": "confirm", "id", "version", "with_parents"? }`: confirms the nomination. One is confirmed only under a confirmed parent, so with `with_parents` true the nominations above it and their entities are confirmed first (private.nomination_publish). One that is confirmed already is not written.
-- - `{ "action": "unconfirm", "id", "version" }`: unconfirms the nomination, and with it every one under it (public.unconfirm_nominations_under).
-- - `{ "action": "symbol", "id", "version", "symbol" }`: writes the symbol as private.nomination_symbol_checked answers it: trimmed, a blank or null one as NULL, at most 50 characters.
-- - `{ "action": "merge", "id", "version", "parent_entity_id" }`: places every child of the provisional parent `id` under the named party's nomination at the provisional parent's contest, then deletes the provisional parent. A confirmed child stays confirmed only where that party and its nomination are.
-- - `{ "action": "delete", "id", "version", "reason"? }`: leaves every child of the provisional parent `id` without a parent, then deletes the provisional parent.
-- - `{ "action": "approve-name", "request_id", "request_version", "entity_version" }`: writes the requested names through update_entity_properties and marks the request approved.
-- - `{ "action": "reject-name", "request_id", "request_version", "reason"? }`: marks the request rejected.
-- link, create, accept and reject act only on members that ask for a parent (public.nomination_requests_parent); merge and delete only on a provisional parent (private.nomination_provisional_checked), which a parent nomination an administrator created never is. No action but `confirm` sets a nomination confirmed.
--
-- Each action is written on its own: a refused action writes nothing and the actions beside it stand. A version that differs from the stored `updated_at` refuses its action, and every write also names the version, so a row written in between is refused too (private.nomination_write_refused).
--
-- Returns `{ "batch_id", "results" }`. `results` holds one `{ "index", "outcome" }` per action, `index` counting from 0, with `outcome` one of: `done`; `changed` (OV007, a newer version); `parent-required` (OV008, or the end-of-transaction parent rule, where the election needs the nomination to have a parent); `parent-unconfirmed` (OV018, confirming under a parent that is not confirmed, or that waits for a parent of its own); `forbidden` (42501); `duplicate` (23505, the entity already stands under that parent at that contest); `ambiguous` (OV010, several parties match an accept); `not-found` (P0002: no such row in the project, no pending request, not a provisional parent); `failed` (anything else, such as confirming a nomination that still asks for a parent). A landed `link`, `create` or `accept` adds `parents_created`, the parent nominations it inserted; a landed `create`, and an `accept` that created its party, add `created_entity_id`, `created_entity_type` and `created_entity_version`. `batch_id` names the notices the call recorded, and is null when it recorded none.
--
-- Who may act: the whole call needs `project.edit_entities` on p_project_id, asked first, so a contestant and another project's administrator are refused whatever the policies would admit. That is the permission that decides a name request, because an approval writes the names a holder of it may write directly. Every other action also needs `nomination.confirm` on p_project_id, asked before the action reads anything: a holder of `project.edit_entities` without it, such as a project editor, has each such action refused `forbidden` and its name actions land.
--
-- Refusals of the whole call: 42501 for a caller without `project.edit_entities`; 22023 for an argument of another shape, a reason over 1000 characters and a symbol over 50 included, before anything is read.
--
-- Records, with each landed action: `nomination.parent` per member, child or removed parent naming the nomination; `entity.create` with the column names on a created party; `nomination.confirm`, `nomination.unconfirm` or `nomination.symbol` naming the nomination; `nomination.merge` or `nomination.delete` on the provisional parent's party naming it; for an approved name request `entity.update` through update_entity_properties when the names changed, and `name.approve` with no fields; `name.reject` with no fields. A decided notice per member of a link, create, accept or reject, per child of a delete (`removed`) and for a decided name request, sharing one `batch_id`; a reason is stored in the notice alone.
--
-- SECURITY INVOKER: every write meets the policies, column grants and triggers of the rows it touches as a direct write would. The notices and the provisional test go through private definer helpers that ask the caller's permission themselves.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_nomination_actions (p_project_id uuid, p_actions jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  c_kinds constant text[] := ARRAY[
    'link', 'create', 'accept', 'reject', 'confirm', 'unconfirm', 'symbol', 'merge', 'delete', 'approve-name', 'reject-name'];
  v_action jsonb;
  v_index integer;
  v_kind text;
  v_label text;
  v_members jsonb;
  v_member jsonb;
  v_entity jsonb;
  v_results jsonb := '[]'::jsonb;
  v_result jsonb;
  v_batch uuid;
  v_row_batch uuid;
  v_row_noticed boolean;
  v_state text;
  v_message text;
  v_nomination public.nominations;
  v_child public.nominations;
  v_request public.contestant_requests;
  v_version timestamptz;
  v_written uuid;
  v_entity_id uuid;
  v_member_type public.entity_type;
  v_parent_type public.entity_type;
  v_parent_entity uuid;
  v_parent_nomination uuid;
  v_created boolean;
  v_parents_created integer;
  v_requested text;
  v_key text;
  v_outcome text;
  v_matches uuid[];
  v_name jsonb;
  v_short_name jsonb;
  v_color jsonb;
  v_columns text[];
  v_created_version timestamptz;
  v_symbol text;
  v_reason text;
  v_confirm boolean;
  v_may_confirm boolean;
BEGIN
  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'admin_nomination_actions: the caller may not resolve requests in this project'
      USING ERRCODE = '42501';
  END IF;

  v_may_confirm := COALESCE(public.user_can('project', p_project_id, 'nomination.confirm'), false);

  -- The shape of the whole argument, before anything is read.
  IF jsonb_typeof(p_actions) IS DISTINCT FROM 'array' OR jsonb_array_length(p_actions) NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'admin_nomination_actions: p_actions must be an array of 1 to 1000 actions'
      USING ERRCODE = '22023';
  END IF;

  FOR v_action, v_index IN SELECT t.a, (t.o - 1)::integer FROM jsonb_array_elements(p_actions) WITH ORDINALITY AS t (a, o) LOOP
    v_label := format('p_actions[%s]', v_index);
    v_kind := v_action ->> 'action';

    IF jsonb_typeof(v_action) IS DISTINCT FROM 'object'
       OR jsonb_typeof(v_action -> 'action') IS DISTINCT FROM 'string'
       OR NOT v_kind = ANY (c_kinds) THEN
      RAISE EXCEPTION 'admin_nomination_actions: % is not an object naming one of the actions %', v_label, c_kinds
        USING ERRCODE = '22023';
    END IF;

    IF v_kind IN ('link', 'create', 'accept', 'reject') THEN
      v_members := v_action -> 'members';
      IF jsonb_typeof(v_members) IS DISTINCT FROM 'array'
         OR jsonb_array_length(v_members) NOT BETWEEN 1 AND 1000
         OR EXISTS (
           SELECT 1
           FROM jsonb_array_elements(v_members) AS m (value)
           WHERE jsonb_typeof(m.value) <> 'object'
             OR jsonb_typeof(m.value -> 'id') IS DISTINCT FROM 'string'
             OR NOT pg_input_is_valid(m.value ->> 'id', 'uuid')
             OR jsonb_typeof(m.value -> 'version') IS DISTINCT FROM 'string'
             OR NOT pg_input_is_valid(m.value ->> 'version', 'timestamptz')
         )
         OR (SELECT count(DISTINCT lower(m.value ->> 'id')) FROM jsonb_array_elements(v_members) AS m (value))
            <> jsonb_array_length(v_members) THEN
        RAISE EXCEPTION 'admin_nomination_actions: % must hold 1 to 1000 members, each a distinct nomination id with its version', v_label
          USING ERRCODE = '22023';
      END IF;
    ELSIF v_kind IN ('approve-name', 'reject-name') THEN
      IF jsonb_typeof(v_action -> 'request_id') IS DISTINCT FROM 'string'
         OR NOT pg_input_is_valid(v_action ->> 'request_id', 'uuid')
         OR jsonb_typeof(v_action -> 'request_version') IS DISTINCT FROM 'string'
         OR NOT pg_input_is_valid(v_action ->> 'request_version', 'timestamptz')
         OR (v_kind = 'approve-name' AND (
           jsonb_typeof(v_action -> 'entity_version') IS DISTINCT FROM 'string'
           OR NOT pg_input_is_valid(v_action ->> 'entity_version', 'timestamptz'))) THEN
        RAISE EXCEPTION 'admin_nomination_actions: % must name a request with its version, and an approval the entity''s version', v_label
          USING ERRCODE = '22023';
      END IF;
    ELSIF jsonb_typeof(v_action -> 'id') IS DISTINCT FROM 'string'
       OR NOT pg_input_is_valid(v_action ->> 'id', 'uuid')
       OR jsonb_typeof(v_action -> 'version') IS DISTINCT FROM 'string'
       OR NOT pg_input_is_valid(v_action ->> 'version', 'timestamptz') THEN
      RAISE EXCEPTION 'admin_nomination_actions: % must name a nomination id with its version', v_label
        USING ERRCODE = '22023';
    END IF;

    IF v_kind IN ('link', 'merge')
       AND (jsonb_typeof(v_action -> 'parent_entity_id') IS DISTINCT FROM 'string'
         OR NOT pg_input_is_valid(v_action ->> 'parent_entity_id', 'uuid')) THEN
      RAISE EXCEPTION 'admin_nomination_actions: % must name the parent_entity_id of a party', v_label
        USING ERRCODE = '22023';
    END IF;

    IF v_kind = 'create' THEN
      v_entity := v_action -> 'entity';
      IF jsonb_typeof(v_entity) IS DISTINCT FROM 'object'
         OR EXISTS (
           SELECT 1
           FROM jsonb_object_keys(CASE WHEN jsonb_typeof(v_entity) = 'object' THEN v_entity ELSE '{}'::jsonb END) AS k
           WHERE k NOT IN ('name', 'short_name', 'color')
         )
         OR NOT public.is_localized_string(v_entity -> 'name')
         OR NOT EXISTS (
           SELECT 1
           FROM jsonb_each_text(CASE WHEN jsonb_typeof(v_entity -> 'name') = 'object' THEN v_entity -> 'name' ELSE '{}'::jsonb END) AS v
           WHERE private.blank_trimmed(v.value) <> ''
         )
         OR (jsonb_typeof(v_entity -> 'short_name') NOT IN ('null') AND NOT public.is_localized_string(v_entity -> 'short_name'))
         OR jsonb_typeof(v_entity -> 'color') NOT IN ('null', 'object')
         OR EXISTS (
           SELECT 1
           FROM jsonb_each_text(CASE WHEN jsonb_typeof(v_entity -> 'name') = 'object' THEN v_entity -> 'name' ELSE '{}'::jsonb END) AS v
           WHERE char_length(private.blank_trimmed(v.value)) > 200
         )
         OR EXISTS (
           SELECT 1
           FROM jsonb_each_text(CASE WHEN jsonb_typeof(v_entity -> 'short_name') = 'object' THEN v_entity -> 'short_name' ELSE '{}'::jsonb END) AS v
           WHERE char_length(private.blank_trimmed(v.value)) > 200
         ) THEN
        RAISE EXCEPTION 'admin_nomination_actions: % must hold an entity with a localized name, and optionally a localized short_name and a color, each name at most 200 characters', v_label
          USING ERRCODE = '22023';
      END IF;
    END IF;

    IF v_kind = 'confirm' AND COALESCE(jsonb_typeof(v_action -> 'with_parents'), 'boolean') <> 'boolean' THEN
      RAISE EXCEPTION 'admin_nomination_actions: % must hold with_parents as true or false', v_label
        USING ERRCODE = '22023';
    END IF;

    IF v_kind = 'symbol' THEN
      IF NOT v_action ? 'symbol' OR jsonb_typeof(v_action -> 'symbol') NOT IN ('string', 'null') THEN
        RAISE EXCEPTION 'admin_nomination_actions: % must hold a symbol that is a string or null', v_label
          USING ERRCODE = '22023';
      END IF;
      PERFORM private.nomination_symbol_checked(v_action ->> 'symbol', 'admin_nomination_actions', v_label);
    END IF;

    IF v_kind IN ('reject', 'delete', 'reject-name')
       AND v_action ? 'reason'
       AND (jsonb_typeof(v_action -> 'reason') NOT IN ('string', 'null')
         OR char_length(v_action ->> 'reason') > 1000) THEN
      RAISE EXCEPTION 'admin_nomination_actions: % has a reason that is not a string of at most 1000 characters', v_label
        USING ERRCODE = '22023';
    END IF;
  END LOOP;

  -- Each action in its own sub-transaction: a refusal rolls back that action's writes, audit rows and notices, and the loop goes on.
  FOR v_action, v_index IN SELECT t.a, (t.o - 1)::integer FROM jsonb_array_elements(p_actions) WITH ORDINALITY AS t (a, o) LOOP
    v_label := format('p_actions[%s]', v_index);
    v_kind := v_action ->> 'action';
    v_result := jsonb_build_object('index', v_index);
    v_row_batch := COALESCE(v_batch, gen_random_uuid());
    v_row_noticed := false;
    v_reason := NULLIF(v_action ->> 'reason', '');

    BEGIN
      IF NOT v_may_confirm AND v_kind NOT IN ('approve-name', 'reject-name') THEN
        RAISE EXCEPTION 'admin_nomination_actions: % needs nomination.confirm, which the caller does not hold in this project', v_label
          USING ERRCODE = '42501';
      END IF;

      IF v_kind IN ('link', 'create', 'accept', 'reject') THEN
        -- Every member is read in the project at its version, and must ask for a parent.
        v_parent_type := NULL;
        v_key := NULL;
        v_requested := NULL;

        FOR v_member IN SELECT m.value FROM jsonb_array_elements(v_action -> 'members') AS m (value) LOOP
          SELECT n.* INTO v_nomination
          FROM public.nominations n
          WHERE n.id = (v_member ->> 'id')::uuid
            AND n.project_id = p_project_id;

          IF NOT FOUND THEN
            RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that is not in the project', v_label
              USING ERRCODE = 'P0002';
          END IF;

          IF v_nomination.updated_at IS DISTINCT FROM (v_member ->> 'version')::timestamptz THEN
            RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that has changed since it was read', v_label
              USING ERRCODE = 'OV007';
          END IF;

          IF NOT public.nomination_requests_parent(v_nomination.custom_data) THEN
            RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that asks for no parent', v_label
              USING ERRCODE = 'P0002';
          END IF;

          v_member_type := CASE v_nomination.entity_type
            WHEN 'candidate' THEN 'organization'::public.entity_type
            WHEN 'organization' THEN 'alliance'::public.entity_type
          END;

          IF v_member_type IS NULL OR v_member_type IS DISTINCT FROM COALESCE(v_parent_type, v_member_type) THEN
            RAISE EXCEPTION 'admin_nomination_actions: the members of % must all be candidates or all be organizations', v_label
              USING ERRCODE = '22023';
          END IF;
          v_parent_type := v_member_type;

          IF v_kind = 'accept' THEN
            IF v_key IS NULL THEN
              v_key := private.requested_name_key(v_nomination.custom_data ->> 'requestedParentOrganization');
              v_requested := private.blank_collapsed(v_nomination.custom_data ->> 'requestedParentOrganization');
            ELSIF private.requested_name_key(v_nomination.custom_data ->> 'requestedParentOrganization') IS DISTINCT FROM v_key THEN
              RAISE EXCEPTION 'admin_nomination_actions: the members of % ask for different parents', v_label
                USING ERRCODE = '22023';
            END IF;
          END IF;
        END LOOP;

        IF v_kind = 'reject' THEN
          FOR v_member IN SELECT m.value FROM jsonb_array_elements(v_action -> 'members') AS m (value) LOOP
            SELECT n.* INTO v_nomination FROM public.nominations n WHERE n.id = (v_member ->> 'id')::uuid;

            IF v_nomination.parent_nomination_id IS NULL
               AND COALESCE(public.nomination_shape_rule(
                 (SELECT e.nomination_shape FROM public.elections e WHERE e.id = v_nomination.election_id),
                 v_nomination.entity_type) = 'parent_required', false) THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a nomination whose election requires a parent', v_label
                USING ERRCODE = 'OV008';
            END IF;

            UPDATE public.nominations n
            SET custom_data = (private.nomination_parent_target('none', NULL, n.custom_data, NULL)).custom_data
            WHERE n.id = v_nomination.id
              AND n.updated_at = (v_member ->> 'version')::timestamptz
            RETURNING n.id INTO v_written;

            IF v_written IS NULL THEN
              PERFORM private.nomination_write_refused(v_label, v_nomination.id, (v_member ->> 'version')::timestamptz);
            END IF;

            v_entity_id := COALESCE(v_nomination.candidate_id, v_nomination.organization_id);
            PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.parent', ARRAY[v_nomination.id::text]);
            PERFORM private.contestant_notice_record(
              p_project_id, v_nomination.entity_type, v_entity_id, v_nomination.id, 'rejected',
              jsonb_build_object('requested', v_nomination.custom_data ->> 'requestedParentOrganization'),
              v_reason, v_row_batch);
            v_row_noticed := true;
          END LOOP;
        ELSE
          -- The party: named, created, or found by the requested name.
          v_outcome := 'linked';
          v_parent_entity := NULL;

          IF v_kind = 'link' THEN
            v_parent_entity := (v_action ->> 'parent_entity_id')::uuid;
          ELSIF v_kind = 'accept' THEN
            IF v_parent_type = 'organization' THEN
              v_matches := ARRAY(
                SELECT o.id
                FROM public.organizations o
                WHERE o.project_id = p_project_id
                  AND jsonb_typeof(o.name) = 'object'
                  AND EXISTS (SELECT 1 FROM jsonb_each_text(o.name) AS v WHERE private.requested_name_key(v.value) = v_key)
                ORDER BY o.id);
            ELSE
              v_matches := ARRAY(
                SELECT a.id
                FROM public.alliances a
                WHERE a.project_id = p_project_id
                  AND jsonb_typeof(a.name) = 'object'
                  AND EXISTS (SELECT 1 FROM jsonb_each_text(a.name) AS v WHERE private.requested_name_key(v.value) = v_key)
                ORDER BY a.id);
            END IF;

            IF cardinality(v_matches) > 1 THEN
              RAISE EXCEPTION 'admin_nomination_actions: % asks for a name that % parties of the project hold', v_label, cardinality(v_matches)
                USING ERRCODE = 'OV010';
            END IF;
            v_parent_entity := v_matches[1];
          END IF;

          IF v_parent_entity IS NULL THEN
            v_outcome := 'created';

            IF v_kind = 'create' THEN
              v_entity := v_action -> 'entity';
              v_name := (
                SELECT jsonb_object_agg(v.key, private.blank_trimmed(v.value))
                FROM jsonb_each_text(v_entity -> 'name') AS v
                WHERE private.blank_trimmed(v.value) <> '');
              v_short_name := (
                SELECT jsonb_object_agg(v.key, private.blank_trimmed(v.value))
                FROM jsonb_each_text(CASE WHEN jsonb_typeof(v_entity -> 'short_name') = 'object' THEN v_entity -> 'short_name' ELSE '{}'::jsonb END) AS v
                WHERE private.blank_trimmed(v.value) <> '');
              v_color := CASE WHEN jsonb_typeof(v_entity -> 'color') = 'object' THEN v_entity -> 'color' END;
            ELSE
              v_name := jsonb_build_object(public.project_default_locale(p_project_id), v_requested);
              v_short_name := NULL;
              v_color := NULL;
            END IF;

            IF v_parent_type = 'organization' THEN
              INSERT INTO public.organizations (project_id, name, short_name, color, confirmed)
              VALUES (p_project_id, v_name, v_short_name, v_color, true)
              RETURNING id, updated_at INTO v_parent_entity, v_created_version;
            ELSE
              INSERT INTO public.alliances (project_id, name, short_name, color, confirmed)
              VALUES (p_project_id, v_name, v_short_name, v_color, true)
              RETURNING id, updated_at INTO v_parent_entity, v_created_version;
            END IF;

            v_columns := ARRAY['name']
              || CASE WHEN v_short_name IS NOT NULL THEN ARRAY['short_name'] ELSE '{}'::text[] END
              || CASE WHEN v_color IS NOT NULL THEN ARRAY['color'] ELSE '{}'::text[] END
              || ARRAY['confirmed'];
            PERFORM private.audit_record(p_project_id, v_parent_type, v_parent_entity, 'entity.create', v_columns);

            v_result := v_result || jsonb_build_object(
              'created_entity_id', v_parent_entity,
              'created_entity_type', v_parent_type,
              'created_entity_version', v_created_version);
          END IF;

          -- Each member under the party's nomination at its own contest.
          v_parents_created := 0;
          FOR v_member IN SELECT m.value FROM jsonb_array_elements(v_action -> 'members') AS m (value) LOOP
            SELECT n.* INTO v_nomination FROM public.nominations n WHERE n.id = (v_member ->> 'id')::uuid;

            SELECT r.nomination_id, r.created INTO v_parent_nomination, v_created
            FROM private.parent_nomination_resolved(
              p_project_id, v_parent_type, v_parent_entity,
              v_nomination.election_id, v_nomination.constituency_id, v_nomination.election_round,
              'admin_nomination_actions', v_label) AS r;

            IF v_parent_nomination IS NULL THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a party whose nomination the caller cannot read or create', v_label
                USING ERRCODE = '42501';
            END IF;

            IF v_created THEN
              v_parents_created := v_parents_created + 1;
            END IF;

            UPDATE public.nominations n
            SET parent_nomination_id = v_parent_nomination,
                custom_data = (private.nomination_parent_target('entity', NULL, n.custom_data, NULL)).custom_data
            WHERE n.id = v_nomination.id
              AND n.updated_at = (v_member ->> 'version')::timestamptz
            RETURNING n.id INTO v_written;

            IF v_written IS NULL THEN
              PERFORM private.nomination_write_refused(v_label, v_nomination.id, (v_member ->> 'version')::timestamptz);
            END IF;

            v_entity_id := COALESCE(v_nomination.candidate_id, v_nomination.organization_id);
            PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.parent', ARRAY[v_nomination.id::text]);
            PERFORM private.contestant_notice_record(
              p_project_id, v_nomination.entity_type, v_entity_id, v_nomination.id, 'approved',
              jsonb_build_object(
                'requested', v_nomination.custom_data ->> 'requestedParentOrganization',
                'parent_entity_type', v_parent_type,
                'parent_entity_id', v_parent_entity)
                || CASE WHEN v_outcome = 'created' THEN jsonb_build_object('created', true) ELSE '{}'::jsonb END,
              NULL, v_row_batch);
            v_row_noticed := true;
          END LOOP;

          v_result := v_result || jsonb_build_object('parents_created', v_parents_created);
        END IF;
      ELSIF v_kind IN ('confirm', 'unconfirm', 'symbol', 'merge', 'delete') THEN
        v_version := (v_action ->> 'version')::timestamptz;

        SELECT n.* INTO v_nomination
        FROM public.nominations n
        WHERE n.id = (v_action ->> 'id')::uuid
          AND n.project_id = p_project_id;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that is not in the project', v_label
            USING ERRCODE = 'P0002';
        END IF;

        IF v_nomination.updated_at IS DISTINCT FROM v_version THEN
          RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that has changed since it was read', v_label
            USING ERRCODE = 'OV007';
        END IF;

        v_entity_id := COALESCE(v_nomination.candidate_id, v_nomination.organization_id, v_nomination.faction_id, v_nomination.alliance_id);
        v_written := v_nomination.id;

        IF v_kind IN ('confirm', 'unconfirm') THEN
          v_confirm := v_kind = 'confirm';
          IF v_nomination.confirmed IS DISTINCT FROM v_confirm THEN
            IF v_confirm AND (v_action ->> 'with_parents')::boolean AND v_nomination.parent_nomination_id IS NOT NULL THEN
              PERFORM private.nomination_publish(p_project_id, v_nomination.parent_nomination_id);
            END IF;
            UPDATE public.nominations n
            SET confirmed = v_confirm
            WHERE n.id = v_nomination.id
              AND n.updated_at = v_version
            RETURNING n.id INTO v_written;

            IF v_written IS NOT NULL THEN
              PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.' || v_kind, ARRAY[v_nomination.id::text]);
            END IF;
          END IF;
        ELSIF v_kind = 'symbol' THEN
          v_symbol := private.nomination_symbol_checked(v_action ->> 'symbol', 'admin_nomination_actions', v_label);
          IF v_nomination.election_symbol IS DISTINCT FROM v_symbol THEN
            UPDATE public.nominations n
            SET election_symbol = v_symbol
            WHERE n.id = v_nomination.id
              AND n.updated_at = v_version
            RETURNING n.id INTO v_written;

            IF v_written IS NOT NULL THEN
              PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.symbol', ARRAY[v_nomination.id::text]);
            END IF;
          END IF;
        ELSE
          IF NOT private.nomination_provisional_checked(p_project_id, v_nomination.id) THEN
            RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that is not a provisional parent', v_label
              USING ERRCODE = 'P0002';
          END IF;

          IF v_kind = 'merge' THEN
            v_parent_entity := (v_action ->> 'parent_entity_id')::uuid;
            IF v_parent_entity = v_entity_id THEN
              RAISE EXCEPTION 'admin_nomination_actions: % merges a provisional parent into its own party', v_label
                USING ERRCODE = '22023';
            END IF;

            SELECT r.nomination_id INTO v_parent_nomination
            FROM private.parent_nomination_resolved(
              p_project_id, v_nomination.entity_type, v_parent_entity,
              v_nomination.election_id, v_nomination.constituency_id, v_nomination.election_round,
              'admin_nomination_actions', v_label) AS r;

            IF v_parent_nomination IS NULL THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a party whose nomination the caller cannot read or create', v_label
                USING ERRCODE = '42501';
            END IF;
          END IF;

          FOR v_child IN
            SELECT n.* FROM public.nominations n WHERE n.parent_nomination_id = v_nomination.id ORDER BY n.id
          LOOP
            IF v_kind = 'delete'
               AND COALESCE(public.nomination_shape_rule(
                 (SELECT e.nomination_shape FROM public.elections e WHERE e.id = v_child.election_id),
                 v_child.entity_type) = 'parent_required', false) THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a provisional parent whose child''s election requires a parent', v_label
                USING ERRCODE = 'OV008';
            END IF;

            UPDATE public.nominations n
            SET parent_nomination_id = CASE WHEN v_kind = 'merge' THEN v_parent_nomination END
            WHERE n.id = v_child.id
              AND n.updated_at = v_child.updated_at
            RETURNING n.id INTO v_written;

            IF v_written IS NULL THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a provisional parent whose children have changed since they were read', v_label
                USING ERRCODE = 'OV007';
            END IF;

            PERFORM private.audit_record(
              p_project_id, v_child.entity_type,
              COALESCE(v_child.candidate_id, v_child.organization_id, v_child.faction_id, v_child.alliance_id),
              'nomination.parent', ARRAY[v_child.id::text]);

            IF v_kind = 'delete' THEN
              PERFORM private.contestant_notice_record(
                p_project_id, v_child.entity_type,
                COALESCE(v_child.candidate_id, v_child.organization_id, v_child.faction_id, v_child.alliance_id),
                v_child.id, 'removed',
                jsonb_build_object(
                  'requested', NULL,
                  'parent_entity_type', v_nomination.entity_type,
                  'parent_entity_id', v_entity_id),
                v_reason, v_row_batch);
              v_row_noticed := true;
            END IF;
          END LOOP;

          DELETE FROM public.nominations n
          WHERE n.id = v_nomination.id
            AND n.updated_at = v_version
          RETURNING n.id INTO v_written;

          IF v_written IS NULL THEN
            PERFORM private.nomination_write_refused(v_label, v_nomination.id, v_version, 'delete');
          END IF;

          PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.' || v_kind, ARRAY[v_nomination.id::text]);
        END IF;

        IF v_written IS NULL THEN
          PERFORM private.nomination_write_refused(v_label, v_nomination.id, v_version);
        END IF;
      ELSE
        -- approve-name and reject-name.
        SELECT r.* INTO v_request
        FROM public.contestant_requests r
        WHERE r.id = (v_action ->> 'request_id')::uuid
          AND r.project_id = p_project_id
          AND r.kind = 'name'
          AND r.status = 'pending';

        IF NOT FOUND THEN
          RAISE EXCEPTION 'admin_nomination_actions: % names no pending name request of the project', v_label
            USING ERRCODE = 'P0002';
        END IF;

        IF v_request.updated_at IS DISTINCT FROM (v_action ->> 'request_version')::timestamptz THEN
          RAISE EXCEPTION 'admin_nomination_actions: % names a name request that has changed since it was read', v_label
            USING ERRCODE = 'OV007';
        END IF;

        v_entity_id := v_request.entity_id;

        IF v_kind = 'approve-name' THEN
          PERFORM public.update_entity_properties(
            v_request.entity_type, v_entity_id, v_request.details, (v_action ->> 'entity_version')::timestamptz);
          PERFORM private.name_request_decided(
            p_project_id, v_request.id, v_request.updated_at, 'approved', NULL, v_row_batch);
          PERFORM private.audit_record(p_project_id, v_request.entity_type, v_entity_id, 'name.approve', '{}'::text[]);
        ELSE
          PERFORM private.name_request_decided(
            p_project_id, v_request.id, v_request.updated_at, 'rejected', v_reason, v_row_batch);
          PERFORM private.audit_record(p_project_id, v_request.entity_type, v_entity_id, 'name.reject', '{}'::text[]);
        END IF;
        v_row_noticed := true;
      END IF;

      -- Raise the end-of-transaction parent rule inside this action, and leave the constraint deferred.
      SET CONSTRAINTS public.validate_nomination_parent_required IMMEDIATE;
      SET CONSTRAINTS public.validate_nomination_parent_required DEFERRED;

      v_result := v_result || jsonb_build_object('outcome', 'done');
      IF v_row_noticed THEN
        v_batch := v_row_batch;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_message = MESSAGE_TEXT;
      v_result := jsonb_build_object(
        'index', v_index,
        'outcome', CASE
          WHEN v_state = 'OV007' THEN 'changed'
          WHEN v_state = 'OV008' OR (v_state = '23514' AND v_message LIKE 'Nomination parent required:%') THEN 'parent-required'
          WHEN v_state = 'OV018' THEN 'parent-unconfirmed'
          WHEN v_state = '42501' THEN 'forbidden'
          WHEN v_state = '23505' THEN 'duplicate'
          WHEN v_state = 'OV010' THEN 'ambiguous'
          WHEN v_state = 'P0002' THEN 'not-found'
          ELSE 'failed'
        END);
    END;

    v_results := v_results || jsonb_build_array(v_result);
  END LOOP;

  RETURN jsonb_build_object('batch_id', v_batch, 'results', v_results);
END;
$$;

--------------------------------------------------------------------------------
-- pending_tasks_page: one page of the pending tasks of a set of projects, oldest first
--
-- The one query behind admin_pending_tasks, which documents the kinds, the task objects, the search and the election filter, and admin_pending_tasks_across (511-access-rpcs.sql). Arguments: the projects; the kind and the election, null for every one; a free-text query; the offset, at least 0; and the page size, clamped to 1..50.
--
-- Returns `{ "rows", "total" }`: the page, ordered by `sort_at`, kind and id across the projects, each row `{ "project_id", "task" }`, and the number of rows that pass the filters. A requested parent's accept effect is matched against the parties and alliances of the row's own project.
--
-- It asks no authority and checks no kind: each caller does so first and passes only projects its own caller may read. Both callers are definer functions and run it as the owner, so no API role holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.pending_tasks_page (
  p_project_ids uuid[],
  p_kind text,
  p_election_id uuid,
  p_search text,
  p_offset integer,
  p_limit integer
) RETURNS jsonb LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 50);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_search text := NULLIF(lower(btrim(p_search)), '');
  v_result jsonb;
BEGIN
  WITH noms AS (
    SELECT
      n.id,
      n.project_id,
      n.entity_type,
      COALESCE(n.candidate_id, n.organization_id, n.faction_id, n.alliance_id) AS entity_id,
      n.election_id,
      n.custom_data ->> 'requestedParentOrganization' AS requested,
      n.election_symbol,
      n.created_at,
      to_jsonb(n.updated_at) AS version,
      public.nomination_requests_parent(n.custom_data) AS requests,
      private.nomination_is_provisional(n) AS provisional,
      n.confirmed,
      COALESCE(public.nomination_shape_rule(e.nomination_shape, n.entity_type) = 'parent_required', false) AS parent_required,
      jsonb_build_object('id', e.id, 'name', e.name) AS election,
      jsonb_build_object('id', co.id, 'name', co.name) AS constituency,
      CASE
        WHEN c.id IS NOT NULL THEN to_jsonb(concat_ws(' ', c.first_name, c.last_name))
        ELSE COALESCE(o.name, f.name, a.name)
      END AS contestant_name,
      COALESCE(c.confirmed, o.confirmed, f.confirmed, a.confirmed) AS entity_confirmed,
      pn.confirmed AND COALESCE(po.confirmed, pf.confirmed, pa.confirmed) AS parent_confirmed,
      CASE
        WHEN c.id IS NOT NULL THEN concat_ws(' ', c.first_name, c.last_name)
        ELSE (
          SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(
            CASE WHEN jsonb_typeof(COALESCE(o.name, f.name, a.name)) = 'object' THEN COALESCE(o.name, f.name, a.name) END
          ) t
        )
      END AS name_text,
      (
        SELECT string_agg(t.value, E'\n')
        FROM jsonb_each_text(
          CASE WHEN jsonb_typeof(COALESCE(po.name, pf.name, pa.name)) = 'object' THEN COALESCE(po.name, pf.name, pa.name) END
        ) t
      ) AS parent_text
    FROM public.nominations n
    JOIN public.elections e ON e.id = n.election_id
    JOIN public.constituencies co ON co.id = n.constituency_id
    LEFT JOIN public.candidates c ON c.id = n.candidate_id
    LEFT JOIN public.organizations o ON o.id = n.organization_id
    LEFT JOIN public.factions f ON f.id = n.faction_id
    LEFT JOIN public.alliances a ON a.id = n.alliance_id
    LEFT JOIN public.nominations pn ON pn.id = n.parent_nomination_id
    LEFT JOIN public.organizations po ON po.id = pn.organization_id
    LEFT JOIN public.factions pf ON pf.id = pn.faction_id
    LEFT JOIN public.alliances pa ON pa.id = pn.alliance_id
    WHERE n.project_id = ANY (p_project_ids)
      AND (p_election_id IS NULL OR n.election_id = p_election_id)
      AND private.nomination_writable(n, e, n.entity_type)
  ), grp AS (
    SELECT
      CASE WHEN noms.entity_type = 'candidate' THEN 'requested-party' ELSE 'requested-alliance' END AS kind,
      noms.election_id,
      noms.project_id,
      COALESCE(private.requested_name_key(noms.requested), '') AS name_key,
      min(noms.created_at) AS sort_at,
      (array_agg(noms.election))[1] AS election,
      (array_agg(noms.requested ORDER BY noms.created_at, noms.id))[1] AS requested_name,
      bool_or(noms.parent_required) AS parent_required,
      jsonb_agg(
        jsonb_build_object(
          'nomination_id', noms.id,
          'version', noms.version,
          'entity_type', noms.entity_type,
          'entity_id', noms.entity_id,
          'contestant_name', noms.contestant_name,
          'constituency', noms.constituency)
        ORDER BY noms.created_at, noms.id) AS members,
      string_agg(concat_ws(E'\n', noms.requested, noms.name_text), E'\n') AS haystack
    FROM noms
    WHERE noms.requests
      AND noms.entity_type IN ('candidate', 'organization')
    GROUP BY 1, 2, 3, 4
  ), tasks AS (
    SELECT
      grp.project_id,
      grp.kind,
      'group:' || grp.election_id || ':' || md5(grp.name_key)
        || CASE WHEN grp.kind = 'requested-alliance' THEN ':alliance' ELSE '' END AS id,
      grp.sort_at,
      jsonb_build_object(
        'election', grp.election,
        'requested_name', grp.requested_name,
        'name_key', grp.name_key,
        'parent_required', grp.parent_required,
        'accept_effect', CASE
          WHEN mt.matches = 0 THEN jsonb_build_object('type', 'create')
          WHEN mt.matches = 1 THEN jsonb_build_object('type', 'link', 'entity_id', mt.entity_id, 'name', mt.name)
          ELSE jsonb_build_object('type', 'ambiguous')
        END,
        'members', grp.members) AS body,
      concat_ws(E'\n', grp.haystack, grp.name_key) AS haystack
    FROM grp
    CROSS JOIN LATERAL (
      SELECT
        count(*) AS matches,
        (array_agg(m.id ORDER BY m.id))[1] AS entity_id,
        (array_agg(m.name ORDER BY m.id))[1] AS name
      FROM (
        SELECT o.id, o.name
        FROM public.organizations o
        WHERE grp.kind = 'requested-party'
          AND o.project_id = grp.project_id
          AND jsonb_typeof(o.name) = 'object'
          AND EXISTS (SELECT 1 FROM jsonb_each_text(o.name) AS v WHERE private.requested_name_key(v.value) = grp.name_key)
        UNION ALL
        SELECT a.id, a.name
        FROM public.alliances a
        WHERE grp.kind = 'requested-alliance'
          AND a.project_id = grp.project_id
          AND jsonb_typeof(a.name) = 'object'
          AND EXISTS (SELECT 1 FROM jsonb_each_text(a.name) AS v WHERE private.requested_name_key(v.value) = grp.name_key)
      ) m
    ) mt
    UNION ALL
    SELECT
      noms.project_id,
      'provisional',
      noms.id::text,
      noms.created_at,
      jsonb_build_object(
        'nomination_id', noms.id,
        'version', noms.version,
        'entity_type', noms.entity_type,
        'entity_id', noms.entity_id,
        'name', noms.contestant_name,
        'entity_confirmed', noms.entity_confirmed,
        'election', noms.election,
        'constituency', noms.constituency,
        'children_count', (
          SELECT count(*)
          FROM public.nominations ch
          WHERE ch.parent_nomination_id = noms.id
        ),
        'parent_required', EXISTS (
          SELECT 1
          FROM public.nominations ch
          JOIN public.elections ce ON ce.id = ch.election_id
          WHERE ch.parent_nomination_id = noms.id
            AND public.nomination_shape_rule(ce.nomination_shape, ch.entity_type) = 'parent_required'
        ),
        'created_at', noms.created_at),
      noms.name_text
    FROM noms
    WHERE noms.provisional
      AND NOT noms.requests
    UNION ALL
    SELECT
      noms.project_id,
      'unconfirmed',
      noms.id::text,
      noms.created_at,
      jsonb_build_object(
        'nomination_id', noms.id,
        'version', noms.version,
        'entity_type', noms.entity_type,
        'entity_id', noms.entity_id,
        'contestant_name', noms.contestant_name,
        'entity_confirmed', noms.entity_confirmed,
        'parent_confirmed', noms.parent_confirmed,
        'election', noms.election,
        'constituency', noms.constituency,
        'election_symbol', noms.election_symbol),
      concat_ws(E'\n', noms.name_text, noms.parent_text, noms.election_symbol)
    FROM noms
    WHERE NOT noms.confirmed
      AND NOT noms.requests
      AND NOT noms.provisional
    UNION ALL
    SELECT
      r.project_id,
      'name-change',
      r.id::text,
      r.created_at,
      jsonb_build_object(
        'request_id', r.id,
        'request_version', to_jsonb(r.updated_at),
        'entity_type', r.entity_type,
        'entity_id', r.entity_id,
        'entity_version', to_jsonb(COALESCE(c.updated_at, o.updated_at)),
        'current', CASE
          WHEN c.id IS NOT NULL THEN jsonb_build_object('first_name', c.first_name, 'last_name', c.last_name)
          ELSE jsonb_build_object('name', o.name)
            || CASE WHEN o.short_name IS NOT NULL THEN jsonb_build_object('short_name', o.short_name) ELSE '{}'::jsonb END
        END,
        'requested', r.details),
      concat_ws(
        E'\n',
        c.first_name || ' ' || c.last_name,
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(o.name) = 'object' THEN o.name END) t),
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(o.short_name) = 'object' THEN o.short_name END) t),
        concat_ws(' ', r.details ->> 'first_name', r.details ->> 'last_name'),
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(r.details -> 'name') = 'object' THEN r.details -> 'name' END) t),
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(r.details -> 'short_name') = 'object' THEN r.details -> 'short_name' END) t))
    FROM public.contestant_requests r
    LEFT JOIN public.candidates c ON c.id = r.candidate_id
    LEFT JOIN public.organizations o ON o.id = r.organization_id
    WHERE r.project_id = ANY (p_project_ids)
      AND r.kind = 'name'
      AND r.status = 'pending'
      AND (c.id IS NOT NULL OR o.id IS NOT NULL)
      AND (
        p_election_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.nominations n
          WHERE n.project_id = r.project_id
            AND n.election_id = p_election_id
            AND n.entity_type = r.entity_type
            AND COALESCE(n.candidate_id, n.organization_id) = r.entity_id
        )
      )
  ), matched AS (
    SELECT tasks.*
    FROM tasks
    WHERE (p_kind IS NULL OR tasks.kind = p_kind)
      AND (v_search IS NULL OR strpos(lower(COALESCE(tasks.haystack, '')), v_search) > 0)
  ), page AS (
    SELECT matched.*
    FROM matched
    ORDER BY matched.sort_at, matched.kind, matched.id
    LIMIT v_limit OFFSET v_offset
  )
  SELECT jsonb_build_object(
    'rows', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'project_id', page.project_id,
          'task', jsonb_build_object('kind', page.kind, 'id', page.id, 'sort_at', page.sort_at) || page.body)
        ORDER BY page.sort_at, page.kind, page.id)
      FROM page
    ), '[]'::jsonb),
    'total', (SELECT count(*) FROM matched)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

--------------------------------------------------------------------------------
-- admin_save_nomination: add one nomination of a candidate, an organization, a faction or an alliance, or edit one
--
-- p_nomination describes the whole nomination:
-- - `election_id`, `constituency_id`: uuids, required. The constituency is one of the election's.
-- - `election_round`: an integer of at least 1; null or absent, the stored round, or for a new nomination the election's current one.
-- - `election_symbol`: a string or null, as private.nomination_symbol_checked takes it.
-- - `parent`: `{"kind": "none"}`, `{"kind": "entity", "entity_type", "entity_id"}` or, in an edit, `{"kind": "keep"}`: the same parent at the nomination's contest, or the same requested one. A candidate stands under an organization or a faction, an organization under an alliance and a faction always under its own organization, so the key is not read for a faction or an alliance. A parent with no nomination at the contest gets an unconfirmed one.
-- - `confirmed`: a boolean, optional. A new nomination is unconfirmed unless it says otherwise. An edit that leaves it out keeps the confirmation, unless the nomination moves under a parent that is not confirmed.
-- - `confirm_parents`: a boolean, optional. True, with `confirmed` true: the nominations it stands under and their entities are confirmed too (private.nomination_publish).
--
-- p_id names a nomination of the entity to edit, with the `updated_at` it was read with in p_expected_version; null adds one.
--
-- Returns `{"id", "updated_at", "parents_created"}`.
--
-- Refusals: 42501 without `project.edit_nominations`, or without `nomination.confirm` when `confirmed` is true; 22023 for a value of another shape, an entity or a parent of another project, or confirming a nomination that asks for a parent; P0002 for a nomination that is not the entity's; OV007 for one written since it was read; OV016 when the election's nomination shape admits no nomination of the entity's or the parent's type; OV008 when it requires a parent and there is none; OV005 for a move to another contest while other nominations are listed under it; OV018 for confirming it under a parent that is not confirmed; OV019, for a caller without `nomination.confirm`, for a confirmed nomination that has confirmed ones under it; 23505 for a second nomination under the same parent at the same contest; and 23514 for a constituency that is not the election's.
--
-- Adds one `nominations.write` row to public.admin_audit_log naming the nomination, and a `nomination.confirm` or `nomination.unconfirm` row when the save changes whether it is confirmed.
--
-- SECURITY INVOKER: the policies, the column grants and the triggers of public.nominations decide every write.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_save_nomination (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_nomination jsonb,
  p_id uuid DEFAULT NULL,
  p_expected_version timestamptz DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_old public.nominations;
  v_old_parent public.nominations;
  v_new public.nominations;
  v_election public.elections;
  v_rule public.nomination_admission;
  v_election_id uuid;
  v_constituency_id uuid;
  v_round integer;
  v_symbol text;
  v_kind text;
  v_parent_type public.entity_type;
  v_parent_id uuid;
  v_target record;
  v_parent record;
  v_parents_created integer := 0;
  v_confirmed boolean;
  v_moved boolean;
BEGIN
  PERFORM private.require_project_permission('admin_save_nomination', p_project_id, 'project.edit_nominations');
  IF private.entity_project_id(p_entity_type, p_entity_id) IS DISTINCT FROM p_project_id THEN
    RAISE EXCEPTION 'admin_save_nomination: the entity is not one of the project' USING ERRCODE = '22023';
  END IF;
  v_kind := p_nomination -> 'parent' ->> 'kind';
  IF jsonb_typeof(p_nomination) IS DISTINCT FROM 'object'
     OR NOT COALESCE(pg_input_is_valid(p_nomination ->> 'election_id', 'uuid'), false)
     OR NOT COALESCE(pg_input_is_valid(p_nomination ->> 'constituency_id', 'uuid'), false)
     OR COALESCE(jsonb_typeof(p_nomination -> 'election_symbol'), 'null') NOT IN ('string', 'null')
     OR COALESCE(jsonb_typeof(p_nomination -> 'confirmed'), 'boolean') <> 'boolean'
     OR COALESCE(jsonb_typeof(p_nomination -> 'confirm_parents'), 'boolean') <> 'boolean'
     OR COALESCE(jsonb_typeof(p_nomination -> 'election_round'), 'null') NOT IN ('number', 'null')
     OR NOT pg_input_is_valid(COALESCE(p_nomination ->> 'election_round', '1'), 'integer')
     OR (p_id IS NOT NULL AND p_expected_version IS NULL) THEN
    RAISE EXCEPTION 'admin_save_nomination: the nomination has the wrong shape' USING ERRCODE = '22023';
  END IF;
  IF p_entity_type IN ('faction', 'alliance') THEN
    v_kind := 'none';
  ELSIF v_kind IS NULL OR v_kind NOT IN ('none', 'entity', 'keep') OR (v_kind = 'keep' AND p_id IS NULL)
     OR (v_kind = 'entity' AND NOT (
       CASE p_entity_type
         WHEN 'candidate' THEN p_nomination -> 'parent' ->> 'entity_type' IN ('organization', 'faction')
         ELSE p_nomination -> 'parent' ->> 'entity_type' = 'alliance'
       END IS TRUE
       AND COALESCE(pg_input_is_valid(p_nomination -> 'parent' ->> 'entity_id', 'uuid'), false)
     )) THEN
    RAISE EXCEPTION 'admin_save_nomination: the parent has the wrong shape' USING ERRCODE = '22023';
  END IF;

  IF p_id IS NOT NULL THEN
    SELECT n.* INTO v_old
    FROM public.nominations n
    WHERE n.id = p_id
      AND n.project_id = p_project_id
      AND n.entity_type = p_entity_type
      AND p_entity_id IN (n.candidate_id, n.organization_id, n.faction_id, n.alliance_id)
    FOR UPDATE;
    IF v_old.id IS NULL THEN
      RAISE EXCEPTION 'admin_save_nomination: no such nomination of the entity' USING ERRCODE = 'P0002';
    END IF;
    IF v_old.updated_at <> p_expected_version THEN
      RAISE EXCEPTION 'admin_save_nomination: the nomination has changed since it was read' USING ERRCODE = 'OV007';
    END IF;
    SELECT n.* INTO v_old_parent FROM public.nominations n WHERE n.id = v_old.parent_nomination_id;
  END IF;

  v_election_id := (p_nomination ->> 'election_id')::uuid;
  v_constituency_id := (p_nomination ->> 'constituency_id')::uuid;
  v_symbol := private.nomination_symbol_checked(p_nomination ->> 'election_symbol', 'admin_save_nomination', 'the nomination');
  v_confirmed := (p_nomination ->> 'confirmed')::boolean;
  SELECT e.* INTO v_election FROM public.elections e WHERE e.id = v_election_id AND e.project_id = p_project_id;
  IF v_election.id IS NULL THEN
    RAISE EXCEPTION 'admin_save_nomination: the election is not one of the project' USING ERRCODE = '22023';
  END IF;
  v_round := COALESCE((p_nomination ->> 'election_round')::integer, v_old.election_round, v_election.current_round, 1);
  v_rule := public.nomination_shape_rule(v_election.nomination_shape, p_entity_type);
  IF v_rule IS NULL OR v_rule = 'refused' THEN
    RAISE EXCEPTION 'admin_save_nomination: the election admits no nomination of this type' USING ERRCODE = 'OV016';
  END IF;
  IF v_confirmed AND NOT COALESCE(public.user_can('project', p_project_id, 'nomination.confirm'), false) THEN
    RAISE EXCEPTION 'admin_save_nomination: confirming is not allowed' USING ERRCODE = '42501';
  END IF;

  v_moved := v_old.id IS NOT NULL
    AND (v_old.election_id, v_old.constituency_id, COALESCE(v_old.election_round, 1)) IS DISTINCT FROM (v_election_id, v_constituency_id, v_round);
  IF v_moved AND private.nominations_listed_under(ARRAY[p_id]) THEN
    RAISE EXCEPTION 'admin_save_nomination: other nominations are listed under the nomination' USING ERRCODE = 'OV005';
  END IF;

  IF p_entity_type = 'faction' THEN
    v_parent_type := 'organization';
    SELECT f.organization_id INTO v_parent_id FROM public.factions f WHERE f.id = p_entity_id;
  ELSIF v_kind = 'entity' THEN
    v_parent_type := (p_nomination -> 'parent' ->> 'entity_type')::public.entity_type;
    v_parent_id := (p_nomination -> 'parent' ->> 'entity_id')::uuid;
  ELSIF v_kind = 'keep' AND v_old_parent.id IS NOT NULL THEN
    v_parent_type := v_old_parent.entity_type;
    v_parent_id := COALESCE(v_old_parent.organization_id, v_old_parent.faction_id, v_old_parent.alliance_id);
  END IF;
  v_target := private.nomination_parent_target(
    CASE WHEN v_parent_id IS NULL THEN v_kind ELSE 'entity' END, NULL, v_old.custom_data, NULL);
  IF v_parent_id IS NULL THEN
    IF v_rule = 'parent_required' AND NOT public.nomination_requests_parent(v_target.custom_data) THEN
      RAISE EXCEPTION 'admin_save_nomination: the election needs the nomination to have a parent' USING ERRCODE = 'OV008';
    END IF;
  ELSIF NOT v_moved AND v_old_parent.entity_type = v_parent_type
     AND v_parent_id IN (v_old_parent.organization_id, v_old_parent.faction_id, v_old_parent.alliance_id) THEN
    -- The parent can hold several nominations at the contest: an unchanged one stays the one it was.
    v_target.parent_nomination_id := v_old_parent.id;
  ELSE
    v_parent := private.admin_parent_nomination(p_project_id, v_parent_type, v_parent_id, v_election_id, v_constituency_id, v_round);
    v_target.parent_nomination_id := v_parent.nomination_id;
    v_parents_created := v_parent.created;
  END IF;
  IF v_confirmed AND public.nomination_requests_parent(v_target.custom_data) THEN
    RAISE EXCEPTION 'admin_save_nomination: a nomination that asks for a parent cannot be confirmed' USING ERRCODE = '22023';
  END IF;
  IF v_confirmed AND (p_nomination ->> 'confirm_parents')::boolean AND v_target.parent_nomination_id IS NOT NULL THEN
    PERFORM private.nomination_publish(p_project_id, v_target.parent_nomination_id);
  END IF;

  IF p_id IS NULL THEN
    INSERT INTO public.nominations (
      project_id, candidate_id, organization_id, faction_id, alliance_id,
      election_id, constituency_id, election_round, election_symbol, parent_nomination_id
    )
    VALUES (
      p_project_id,
      CASE p_entity_type WHEN 'candidate' THEN p_entity_id END,
      CASE p_entity_type WHEN 'organization' THEN p_entity_id END,
      CASE p_entity_type WHEN 'faction' THEN p_entity_id END,
      CASE p_entity_type WHEN 'alliance' THEN p_entity_id END,
      v_election_id, v_constituency_id, v_round, v_symbol, v_target.parent_nomination_id
    )
    RETURNING * INTO v_new;
    -- `confirmed` is not in the INSERT grant.
    IF v_confirmed THEN
      UPDATE public.nominations n SET confirmed = true WHERE n.id = v_new.id RETURNING n.* INTO v_new;
    END IF;
  ELSE
    UPDATE public.nominations n
    SET
      election_id = v_election_id,
      constituency_id = v_constituency_id,
      election_round = v_round,
      election_symbol = v_symbol,
      parent_nomination_id = v_target.parent_nomination_id,
      custom_data = v_target.custom_data,
      confirmed = COALESCE(v_confirmed, n.confirmed)
    WHERE n.id = p_id
    RETURNING n.* INTO v_new;
  END IF;
  IF v_new.id IS NULL THEN
    RAISE EXCEPTION 'admin_save_nomination: the nomination could not be written' USING ERRCODE = '42501';
  END IF;

  IF v_confirmed AND NOT v_new.confirmed THEN
    RAISE EXCEPTION 'admin_save_nomination: the nomination is under a parent that is not confirmed' USING ERRCODE = 'OV018';
  END IF;

  PERFORM private.audit_record(p_project_id, p_entity_type, p_entity_id, 'nominations.write', ARRAY[v_new.id::text]);
  IF v_new.confirmed IS DISTINCT FROM COALESCE(v_old.confirmed, false) THEN
    PERFORM private.audit_record(
      p_project_id, p_entity_type, p_entity_id,
      CASE WHEN v_new.confirmed THEN 'nomination.confirm' ELSE 'nomination.unconfirm' END,
      ARRAY[v_new.id::text]);
  END IF;
  RETURN jsonb_build_object('id', v_new.id, 'updated_at', v_new.updated_at, 'parents_created', v_parents_created);
END;
$$;

--------------------------------------------------------------------------------
-- admin_import_entities: write an import of organizations, alliances, factions and candidates in one version-checked call
--
-- p_data is `{"organizations": [<item>, …], "alliances": [<item>, …], "factions": [<item>, …], "candidates": [<item>, …]}`, any key optional. An item holds its text `external_id` and what admin_save_entity takes as p_values, a stored row's only the columns it changes, except that:
-- - `organization` of a faction is `{"external_id"}`, in place of `organization_id`.
-- - `answers` is keyed by the questions' external ids.
-- - `nominations` is an array of nominations to add or edit, each as admin_save_nomination takes one with `election` and `constituency` as `{"external_id"}` and `parent` as `{"type", "external_id"}`, or null for none. An edit names its nomination by `id` and `updated_at`, and keeps its parent when it states none. A nomination the array does not hold is left as it is.
-- - `invitation` is `{"mode": "email", "email"}` or `{"mode": "code"}`. A code goes only to an entity with neither an account nor an open invitation.
--
-- A reference may name another row of the import.
--
-- p_versions is as import_versions_checked takes it, with the kinds `organization`, `alliance`, `faction` and `candidate`.
--
-- Returns `{"created", "updated", "nominations", "invited", "codes"}`: how many entities were created and changed, the changed ones including those with only a nomination or an invitation; how many nominations were written; how many addresses were invited; and an array of `{"type", "external_id", "code"}`. The codes are told in this answer alone. Nothing is sent.
--
-- Refusals: 42501 without `project.edit_entities`; 22023 and OV007 as import_versions_checked gives them, and 22023 for a reference that names nothing; and whatever the functions it calls refuse. Every refusal undoes the whole import.
--
-- SECURITY INVOKER: each of the functions it calls decides what the caller may do. The time limit, which PostgREST applies to the call, lets the largest import the Admin App takes finish and ends before the frontend's own request does.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_import_entities (p_project_id uuid, p_data jsonb, p_versions jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = ''
SET
  statement_timeout = '50s' AS $$
DECLARE
  v_collection text;
  v_type public.entity_type;
  v_item jsonb;
  v_values jsonb;
  v_nomination jsonb;
  v_answers jsonb;
  v_id uuid;
  v_version timestamptz;
  v_coded uuid[];
  v_coded_keys text[];
  v_created integer := 0;
  v_updated integer := 0;
  v_nominations integer := 0;
  v_invited integer := 0;
  v_codes jsonb := '[]'::jsonb;
  v_mail_allowed boolean;
  v_question_ids jsonb := '{}'::jsonb;
BEGIN
  PERFORM private.require_project_permission('admin_import_entities', p_project_id, 'project.edit_entities');
  PERFORM private.import_versions_checked(
    p_project_id, p_data, p_versions,
    '{"organizations": "organization", "alliances": "alliance", "factions": "faction", "candidates": "candidate"}'::jsonb
  );
  IF EXISTS (
    SELECT 1
    FROM jsonb_each(p_data) AS c(key, value)
    CROSS JOIN jsonb_array_elements(c.value) AS i(value)
    WHERE i.value ?| ARRAY['image', 'organization_id']
      OR COALESCE(jsonb_typeof(i.value -> 'nominations'), 'array') <> 'array'
      OR COALESCE(jsonb_typeof(i.value -> 'answers'), 'object') <> 'object'
      OR COALESCE(jsonb_typeof(i.value -> 'invitation'), 'object') <> 'object'
      OR (i.value ? 'invitation' AND COALESCE(i.value -> 'invitation' ->> 'mode', '') NOT IN ('email', 'code'))
  ) THEN
    RAISE EXCEPTION 'admin_import_entities: an item holds something the import does not take' USING ERRCODE = '22023';
  END IF;

  -- The nominations are compared with the versions the import states before anything is written: unconfirming a party's unconfirms those under it, which the import may edit too.
  PERFORM 1
  FROM public.nominations n
  WHERE n.project_id = p_project_id
    AND n.id::text IN (SELECT e.value ->> 'id' FROM jsonb_path_query(p_data, '$.*[*].nominations[*]') AS e(value))
  FOR UPDATE;
  IF EXISTS (
    SELECT 1
    FROM jsonb_path_query(p_data, '$.*[*].nominations[*]') AS e(value)
    JOIN public.nominations n ON n.id::text = e.value ->> 'id' AND n.project_id = p_project_id
    WHERE n.updated_at IS DISTINCT FROM (e.value ->> 'updated_at')::timestamptz
  ) THEN
    RAISE EXCEPTION 'admin_import_entities: a nomination has changed since it was read' USING ERRCODE = 'OV007';
  END IF;

  -- Read once: the row-level security of the questions is too dear to run for every entity.
  IF jsonb_path_exists(p_data, '$.*[*].answers') THEN
    SELECT COALESCE(jsonb_object_agg(q.external_id, q.id), '{}'::jsonb) INTO v_question_ids
    FROM public.questions q
    WHERE q.project_id = p_project_id AND q.external_id IS NOT NULL;
  END IF;

  -- An organization comes before the faction that names it, and a parent before those nominated under it.
  FOR v_collection IN SELECT c.name FROM unnest(ARRAY['alliances', 'organizations', 'factions', 'candidates']) WITH ORDINALITY AS c(name, position) ORDER BY c.position
  LOOP
    v_type := left(v_collection, -1)::public.entity_type;
    v_coded := '{}';
    v_coded_keys := '{}';
    v_mail_allowed := false;
    FOR v_item IN SELECT i.value FROM jsonb_array_elements(COALESCE(p_data -> v_collection, '[]'::jsonb)) AS i(value)
    LOOP
      EXECUTE format('SELECT r.id, r.updated_at FROM public.%I r WHERE r.project_id = $1 AND r.external_id = $2', v_collection)
        INTO v_id, v_version USING p_project_id, v_item ->> 'external_id';
      v_values := v_item - ARRAY['nominations', 'invitation', 'organization'];
      IF v_item ? 'organization' THEN
        v_values := v_values || jsonb_build_object(
          'organization_id', private.import_reference(p_project_id, 'organizations', v_item -> 'organization'));
      END IF;
      IF v_item ? 'answers' THEN
        SELECT COALESCE(jsonb_object_agg(v_question_ids ->> a.key, a.value) FILTER (WHERE v_question_ids ? a.key), '{}'::jsonb)
        INTO v_answers
        FROM jsonb_each(v_item -> 'answers') AS a(key, value);
        IF (SELECT count(*) FROM jsonb_object_keys(v_answers)) <> (SELECT count(*) FROM jsonb_object_keys(v_item -> 'answers')) THEN
          RAISE EXCEPTION 'admin_import_entities: an answer is to a question the project does not have' USING ERRCODE = '22023';
        END IF;
        v_values := v_values || jsonb_build_object('answers', v_answers);
      END IF;
      IF v_id IS NULL THEN
        v_id := (public.admin_save_entity(p_project_id, v_collection, NULL, v_values) ->> 'id')::uuid;
        v_created := v_created + 1;
      ELSE
        IF v_values - 'external_id' <> '{}'::jsonb THEN
          PERFORM public.admin_save_entity(p_project_id, v_collection, v_id, v_values - 'external_id', v_version);
        END IF;
        v_updated := v_updated + 1;
      END IF;

      FOR v_nomination IN SELECT n.value FROM jsonb_array_elements(COALESCE(v_item -> 'nominations', '[]'::jsonb)) AS n(value)
      LOOP
        PERFORM public.admin_save_nomination(
          p_project_id, v_type, v_id,
          (v_nomination - ARRAY['id', 'updated_at', 'election', 'constituency', 'parent']) || jsonb_build_object(
            'election_id', private.import_reference(p_project_id, 'elections', v_nomination -> 'election'),
            'constituency_id', private.import_reference(p_project_id, 'constituencies', v_nomination -> 'constituency'),
            'parent', CASE
              WHEN jsonb_typeof(v_nomination -> 'parent') = 'object' THEN jsonb_build_object(
                'kind', 'entity',
                'entity_type', v_nomination -> 'parent' -> 'type',
                'entity_id', private.import_reference(p_project_id, (v_nomination -> 'parent' ->> 'type') || 's', v_nomination -> 'parent')
              )
              WHEN v_nomination ? 'id' AND NOT v_nomination ? 'parent' THEN '{"kind": "keep"}'::jsonb
              ELSE '{"kind": "none"}'::jsonb
            END
          ),
          (v_nomination ->> 'id')::uuid,
          COALESCE((SELECT n.updated_at FROM public.nominations n WHERE n.id::text = v_nomination ->> 'id'), (v_nomination ->> 'updated_at')::timestamptz)
        );
        v_nominations := v_nominations + 1;
      END LOOP;

      IF v_item -> 'invitation' ->> 'mode' = 'code' THEN
        v_coded := v_coded || v_id;
        v_coded_keys := v_coded_keys || (v_item ->> 'external_id');
      ELSIF v_item ? 'invitation' THEN
        IF NOT v_mail_allowed THEN
          PERFORM private.require_inviting(p_project_id, v_type, 'email');
          v_mail_allowed := true;
        END IF;
        PERFORM public.admin_create_invitation(v_type, v_id, v_item -> 'invitation' ->> 'email');
        v_invited := v_invited + 1;
      END IF;
    END LOOP;

    -- admin_create_codes takes at most 1000 ids, and answers in their order.
    FOR v_start IN 1..cardinality(v_coded) BY 1000
    LOOP
      v_codes := v_codes || COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'type', v_type, 'external_id', v_coded_keys[v_start + c.position - 1], 'code', c.value -> 'code') ORDER BY c.position)
        FROM jsonb_array_elements(
          public.admin_create_codes(p_project_id, v_type, v_coded[v_start:v_start + 999], 'skip')
        ) WITH ORDINALITY AS c(value, position)
        WHERE jsonb_typeof(c.value -> 'code') = 'string'
      ), '[]'::jsonb);
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object(
    'created', v_created, 'updated', v_updated, 'nominations', v_nominations, 'invited', v_invited, 'codes', v_codes);
END;
$$;

--------------------------------------------------------------------------------
-- nomination_publish: confirm a nomination, its entity and everything they stand under
--
-- From the top down, because a nomination is confirmed only under a confirmed one. A nomination of the line that asks for a parent of its own cannot be confirmed before that request is decided among the pending tasks: SQLSTATE OV018, and nothing is written. Each row that changes is recorded as `nomination.confirm` or `entity.confirm`.
--
-- SECURITY INVOKER: the policies, the column grants and the triggers of each table decide every write.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_publish (p_project_id uuid, p_nomination_id uuid) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_row record;
BEGIN
  FOR v_row IN
    SELECT l.* FROM private.nomination_lines(ARRAY[p_nomination_id]) AS l
    WHERE NOT l.ready
    ORDER BY l.depth DESC
  LOOP
    IF v_row.waiting THEN
      RAISE EXCEPTION 'nomination_publish: nomination % asks for a parent that is not decided', v_row.id USING ERRCODE = 'OV018';
    END IF;
    UPDATE public.nominations n SET confirmed = true WHERE n.id = v_row.id AND NOT n.confirmed;
    IF FOUND THEN
      PERFORM private.audit_record(p_project_id, v_row.entity_type, v_row.entity_id, 'nomination.confirm', ARRAY[v_row.id::text]);
    END IF;
    CASE v_row.entity_type
      WHEN 'candidate' THEN UPDATE public.candidates e SET confirmed = true WHERE e.id = v_row.entity_id AND NOT e.confirmed;
      WHEN 'organization' THEN UPDATE public.organizations e SET confirmed = true WHERE e.id = v_row.entity_id AND NOT e.confirmed;
      WHEN 'faction' THEN UPDATE public.factions e SET confirmed = true WHERE e.id = v_row.entity_id AND NOT e.confirmed;
      ELSE UPDATE public.alliances e SET confirmed = true WHERE e.id = v_row.entity_id AND NOT e.confirmed;
    END CASE;
    IF FOUND THEN
      PERFORM private.audit_record(p_project_id, v_row.entity_type, v_row.entity_id, 'entity.confirm', ARRAY['confirmed']);
    END IF;
  END LOOP;
END;
$$;

--------------------------------------------------------------------------------
-- The stored nominations. The new trigger takes the levels below each one along.
--------------------------------------------------------------------------------
UPDATE public.nominations n
SET
  confirmed = false
WHERE
  n.confirmed
  AND n.parent_nomination_id IS NOT NULL
  AND NOT private.nomination_ready (n.parent_nomination_id);
