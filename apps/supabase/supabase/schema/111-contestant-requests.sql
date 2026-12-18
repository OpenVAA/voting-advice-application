-- Contestant requests: a contestant's pending name-change request, and the outcome notices of decided name and parent requests
--
-- A row is either a request a contestant made of an administrator and is waiting for (`pending`, kind `name` only), or the outcome of one an administrator decided (`approved`, `rejected`, or for a parent `removed`, when the provisional parent the nomination stood under was deleted), which the contestant reads as a notice until it is dismissed. The status is the only outcome a row holds. A row names one entity through the one entity foreign key that is set, as public.nominations does, and `entity_type` and `entity_id`, generated from that key, name it in one place; a parent outcome names its nomination too. A row is removed with its entity, its nomination or its project.
--
-- No API role writes the table: it is written only through the definer functions of 509-admin-nomination-review-rpcs.sql and the trigger below, each with its own gate, so there is no INSERT, UPDATE or DELETE policy and no such grant. The two SELECT policies, one for the holders of `project.edit_entities` on the row's project and one for the editors of the row's entity, are in 302-rls.sql, because they call user_can and private.caller_entity_ids (301-auth-functions.sql). There is no anon policy: a reason is never public.
--
-- The reason an administrator gives is a column of its own, and is never written to public.admin_audit_log, whose rows carry no values.
CREATE TABLE public.contestant_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  -- Entity FK columns: exactly one must be set
  candidate_id uuid REFERENCES public.candidates (id) ON DELETE CASCADE,
  organization_id uuid REFERENCES public.organizations (id) ON DELETE CASCADE,
  faction_id uuid REFERENCES public.factions (id) ON DELETE CASCADE,
  alliance_id uuid REFERENCES public.alliances (id) ON DELETE CASCADE,
  -- Which entity kind the row is about, generated from the one entity foreign key that is set.
  entity_type public.entity_type NOT NULL GENERATED ALWAYS AS (
    CASE
      WHEN candidate_id IS NOT NULL THEN 'candidate'::public.entity_type
      WHEN organization_id IS NOT NULL THEN 'organization'::public.entity_type
      WHEN faction_id IS NOT NULL THEN 'faction'::public.entity_type
      WHEN alliance_id IS NOT NULL THEN 'alliance'::public.entity_type
    END
  ) STORED,
  -- The nomination a parent outcome is about; null on a name row.
  nomination_id uuid REFERENCES public.nominations (id) ON DELETE CASCADE,
  -- `name`: a change of the entity's names. `parent`: the parent a nomination asked for.
  kind text NOT NULL CHECK (kind IN ('name', 'parent')),
  status text NOT NULL CHECK (
    status IN ('pending', 'approved', 'rejected', 'removed')
  ),
  -- What was asked, and for an approved parent what it was placed under. A name row of a candidate: `{ first_name, last_name }`; of an organization: `{ name: { <locale>: text }, short_name?: { <locale>: text } | null }`. A parent row: `{ requested, created?: true, parent_entity_type?, parent_entity_id? }`, where `created` marks an approval that created the party it names.
  details jsonb NOT NULL,
  -- The administrator's optional reason for the decision, shown to the contestant.
  reason text CHECK (
    reason IS NULL
    OR char_length(reason) <= 1000
  ),
  -- The administrator's call that decided the row, shared by every row it decided, so one mail can cover them.
  batch_id uuid,
  -- The user who made the request; null on rows a definer function wrote with no calling user, and set to null when the user is deleted.
  created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL DEFAULT auth.uid (),
  decided_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  decided_at timestamptz,
  -- When the contestant dismissed the notice, or changed the field it is about; a dismissed row is no longer read as a notice.
  dismissed_at timestamptz,
  -- When the outcome mail was sent.
  mailed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- The id of the entity the row is about, generated from the one entity foreign key that is set, beside `entity_type`.
  entity_id uuid NOT NULL GENERATED ALWAYS AS (
    COALESCE(
      candidate_id,
      organization_id,
      faction_id,
      alliance_id
    )
  ) STORED,
  CONSTRAINT contestant_requests_one_entity_check CHECK (
    num_nonnulls (
      candidate_id,
      organization_id,
      faction_id,
      alliance_id
    ) = 1
  ),
  CONSTRAINT contestant_requests_nomination_check CHECK ((kind = 'parent') = (nomination_id IS NOT NULL)),
  CONSTRAINT contestant_requests_decided_check CHECK ((status = 'pending') = (decided_at IS NULL)),
  -- Only a name request waits for a decision; only a parent outcome is `removed`.
  CONSTRAINT contestant_requests_status_kind_check CHECK (
    (
      kind = 'name'
      AND status <> 'removed'
    )
    OR (
      kind = 'parent'
      AND status <> 'pending'
    )
  )
);

-- One pending name request per entity: a new request replaces the old one.
CREATE UNIQUE INDEX contestant_requests_one_pending_name ON public.contestant_requests (entity_type, entity_id)
WHERE
  kind = 'name'
  AND status = 'pending';

-- The project's requests by kind and status. It leads with project_id, so it also serves the project's foreign key.
CREATE INDEX idx_contestant_requests_project ON public.contestant_requests (project_id, kind, status);

CREATE INDEX idx_contestant_requests_candidate ON public.contestant_requests (candidate_id);

CREATE INDEX idx_contestant_requests_organization ON public.contestant_requests (organization_id);

CREATE INDEX idx_contestant_requests_faction ON public.contestant_requests (faction_id);

CREATE INDEX idx_contestant_requests_alliance ON public.contestant_requests (alliance_id);

CREATE INDEX idx_contestant_requests_nomination ON public.contestant_requests (nomination_id);

CREATE INDEX idx_contestant_requests_created_by ON public.contestant_requests (created_by);

CREATE INDEX idx_contestant_requests_decided_by ON public.contestant_requests (decided_by);

CREATE TRIGGER set_updated_at
BEFORE UPDATE ON public.contestant_requests FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at ();

REVOKE ALL ON TABLE public.contestant_requests
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
SELECT
  ON TABLE public.contestant_requests TO authenticated;

--------------------------------------------------------------------------------
-- contestant_notice_field_changed: a decided notice ends when the field it is about changes, and a pending name request when the names change to others
--
-- An AFTER UPDATE trigger function. On public.nominations it sets `dismissed_at` on the undismissed decided parent rows of the updated nomination. On public.candidates and public.organizations it sets `dismissed_at` on the undismissed decided name rows of the updated entity, and deletes the entity's pending name request when the new names are not the ones it asks for: a candidate's `first_name` or `last_name`, an organization's `name`, or its `short_name` when the request names one. An approval writes exactly the requested names, so it keeps its own request; every other change of the names, an administrator's edit or the editor's own of an unconfirmed entity, withdraws the request it has overtaken. Each trigger's WHEN fires it only when the field's value changed. A writer that decides a request updates the nomination or the entity first and writes its row after, so its own row is never dismissed.
--
-- SECURITY DEFINER because no API role may update public.contestant_requests. EXECUTE is revoked from every API role in 509-admin-nomination-review-rpcs.sql, after the blanket grant of 301-auth-functions.sql; a trigger fires without it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.contestant_notice_field_changed () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_type public.entity_type;
  v_new jsonb;
BEGIN
  IF TG_TABLE_NAME = 'nominations' THEN
    UPDATE public.contestant_requests r
    SET dismissed_at = now()
    WHERE r.nomination_id = NEW.id
      AND r.kind = 'parent'
      AND r.status <> 'pending'
      AND r.dismissed_at IS NULL;
  ELSE
    v_type := CASE TG_TABLE_NAME
      WHEN 'candidates' THEN 'candidate'::public.entity_type
      WHEN 'organizations' THEN 'organization'::public.entity_type
    END;
    -- The row as JSON, so one statement reads the columns of either table.
    v_new := to_jsonb(NEW);

    UPDATE public.contestant_requests r
    SET dismissed_at = now()
    WHERE r.entity_type = v_type
      AND r.entity_id = NEW.id
      AND r.kind = 'name'
      AND r.status <> 'pending'
      AND r.dismissed_at IS NULL;

    DELETE FROM public.contestant_requests r
    WHERE r.entity_type = v_type
      AND r.entity_id = NEW.id
      AND r.kind = 'name'
      AND r.status = 'pending'
      AND CASE v_type
        WHEN 'candidate' THEN
          (v_new ->> 'first_name') IS DISTINCT FROM (r.details ->> 'first_name')
          OR (v_new ->> 'last_name') IS DISTINCT FROM (r.details ->> 'last_name')
        ELSE
          (v_new -> 'name') IS DISTINCT FROM (r.details -> 'name')
          OR (r.details ? 'short_name' AND (v_new -> 'short_name') IS DISTINCT FROM (r.details -> 'short_name'))
      END;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER cleanup_contestant_parent_notice
AFTER UPDATE OF parent_nomination_id,
custom_data ON public.nominations FOR EACH ROW WHEN (
  OLD.parent_nomination_id IS DISTINCT FROM NEW.parent_nomination_id
  OR OLD.custom_data -> 'requestedParentOrganization' IS DISTINCT FROM NEW.custom_data -> 'requestedParentOrganization'
)
EXECUTE FUNCTION private.contestant_notice_field_changed ();

CREATE TRIGGER cleanup_contestant_name_notice
AFTER UPDATE OF first_name,
last_name ON public.candidates FOR EACH ROW WHEN (
  OLD.first_name IS DISTINCT FROM NEW.first_name
  OR OLD.last_name IS DISTINCT FROM NEW.last_name
)
EXECUTE FUNCTION private.contestant_notice_field_changed ();

CREATE TRIGGER cleanup_contestant_name_notice
AFTER UPDATE OF name,
short_name ON public.organizations FOR EACH ROW WHEN (
  OLD.name IS DISTINCT FROM NEW.name
  OR OLD.short_name IS DISTINCT FROM NEW.short_name
)
EXECUTE FUNCTION private.contestant_notice_field_changed ();

--------------------------------------------------------------------------------
-- requested_name_key: the form in which two requested names are compared
--
-- Applies Unicode NFKC, so full-width and compatibility forms compare equal, trims leading and trailing blanks and collapses every inner run of them to one space (private.blank_collapsed), and folds case. A blank name and NULL give NULL, which is "no request", as public.nomination_requests_parent reads it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.requested_name_key (p_name text) RETURNS text LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT NULLIF(lower(private.blank_collapsed(normalize(p_name, NFKC))), '');
$$;
