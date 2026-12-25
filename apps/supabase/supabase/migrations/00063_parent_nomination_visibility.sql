--------------------------------------------------------------------------------
-- A nomination is public only under confirmed parents
--
-- WHAT IT CHANGES. A nomination is anon-readable only when every nomination above it, and the entity of each, is confirmed, and an entity only when one of its confirmed nominations is such: a confirmed candidate of a party that is not confirmed is hidden. private.entity_has_confirmed_nomination and private.nomination_entities_confirmed ask it, and with them the policies of the nominations, the four entity tables and the storage objects.
--
-- WHAT IT ADDS. private.nomination_parents_confirmed, which walks up from a nomination, executable by its owner alone.
--
-- WHAT IT LEAVES. Every table, policy and stored value, and what an administrator or an entity's own editor reads. A nomination under no other is judged as before.
--------------------------------------------------------------------------------
--------------------------------------------------------------------------------
-- nomination_parents_confirmed: is everything a nomination stands under confirmed?
--
-- Takes the nomination's `parent_nomination_id`, and answers whether that nomination, every one above it and the entity of each are confirmed. True for NULL: a nomination under no other, an independent candidate's for one, stands under nothing.
--
-- One primary-key probe per level, of which a line has three at most (faction, organization, alliance). SECURITY DEFINER, because the row policies ask it for callers who read none of these rows; only the two visibility functions below call it, as their owner.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_parents_confirmed (p_parent_nomination_id uuid) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_id uuid := p_parent_nomination_id;
  v_confirmed boolean;
BEGIN
  WHILE v_id IS NOT NULL LOOP
    SELECT
      n.confirmed AND COALESCE(
        (SELECT e.confirmed FROM public.organizations e WHERE e.id = n.organization_id),
        (SELECT e.confirmed FROM public.factions e WHERE e.id = n.faction_id),
        (SELECT e.confirmed FROM public.alliances e WHERE e.id = n.alliance_id),
        false
      ),
      n.parent_nomination_id
    INTO v_confirmed, v_id
    FROM public.nominations n
    WHERE n.id = v_id;
    IF v_confirmed IS NOT TRUE THEN
      RETURN false;
    END IF;
  END LOOP;
  RETURN true;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.nomination_parents_confirmed (uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- entity_has_confirmed_nomination: is this entity publicly nominated in this project?
--
-- The entity-level term of public visibility, called by the entity tables' anon SELECT policies. It asks whether an entity has a confirmed nomination whose every parent is confirmed too (private.nomination_parents_confirmed), where is_child_nominee asks whether it is nominated under a named parent, so the two do not share a body. No policy holds a nominations sub-select of its own.
--
-- SECURITY DEFINER also breaks a policy cycle: an entity policy with an inline nominations sub-select, beside a nominations policy with an inline entity sub-select, raises `infinite recursion detected in policy`. The owner-rights read relies on relforcerowsecurity being false on the projects, nominations and four entity tables, which 16-anon-visibility.test.sql asserts.
--
-- The project argument is required because public.nominations carries its own project_id and no constraint forces it to agree with the entity's; 07-rpc-security.test.sql section 9 creates such a row. Without it, an entity in an open project would be published by a nomination in a closed one.
--
-- p_entity_type is an argument rather than four near-identical predicates, and it is matched against the generated entity_type column as well as the four FK columns. `confirmed` is NOT NULL, so it is read bare.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.entity_has_confirmed_nomination (
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_project_id uuid
) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.nominations n
    WHERE n.project_id = p_project_id
      AND n.entity_type = p_entity_type
      AND (
        n.candidate_id = p_entity_id
        OR n.organization_id = p_entity_id
        OR n.faction_id = p_entity_id
        OR n.alliance_id = p_entity_id
      )
      AND n.confirmed
      AND private.nomination_parents_confirmed(n.parent_nomination_id)
  );
$$;

--------------------------------------------------------------------------------
-- nomination_entities_confirmed: is the entity of this nomination anon-readable, and everything it stands under confirmed?
--
-- The transitive conjunct of anon_select_nominations, called by nothing else. A nomination links exactly one entity (the CHECK on public.nominations), and that entity must be anon-readable. The nominations above it, and their entities, must be confirmed all the way up (private.nomination_parents_confirmed), so a confirmed candidate of a party that is not confirmed stays hidden.
--
-- Anon-readable means the entity policy's own predicate, so both policies give one answer. Each arm restates its table's anon SELECT policy, and the biconditional assertion in 16-anon-visibility.test.sql (no nomination visible to anon whose linked entity is not) fails when the two disagree.
--
-- Each arm calls project_open_for_voters and entity_has_confirmed_nomination directly rather than through a composing helper, because a SECURITY DEFINER function is never inlined and every added layer is another per-row call. The same assembly repeats in the eight entity SELECT policies, and 25-matrix-conformance.test.sql holds those eight identical.
--
-- The nomination itself, when it is confirmed and in its entity's project, is a confirmed nomination of the entity, its parents being asked beside it, so entity_has_confirmed_nomination is called for the others alone. That halves the time of an anonymous read of a list.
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
      SELECT private.nomination_parents_confirmed(n.parent_nomination_id) AND CASE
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
