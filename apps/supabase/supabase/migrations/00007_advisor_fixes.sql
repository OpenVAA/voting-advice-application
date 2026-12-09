--------------------------------------------------------------------------------
-- A pinned search path on the public functions that had none, and no API-role EXECUTE on the definer trigger functions
--
-- WHAT IT CHANGES. Twenty-seven functions of `public` that ran on their caller's search path now set `search_path = ''`; every name in their bodies is already qualified. Seven SECURITY DEFINER trigger functions lose the EXECUTE that PUBLIC, anon and authenticated held: check_feedback_rate_limit, cleanup_entity_storage_files, cleanup_grants_on_delete, cleanup_old_answer_files, cleanup_old_image_file, validate_nomination and validate_nomination_parent_required. A trigger fires whatever EXECUTE its function carries, so they keep running; no API role can call them over RPC any more.
--
-- WHAT IT LEAVES. Every function body, volatility, security mode and owner; every trigger; the EXECUTE of the service role and of the owner; the EXECUTE of every other function, the definer helpers the policies call and the RPCs included.
--------------------------------------------------------------------------------
ALTER FUNCTION public._bulk_upsert_record (text, jsonb, uuid)
SET
  search_path = '';

ALTER FUNCTION public.bulk_delete (jsonb)
SET
  search_path = '';

ALTER FUNCTION public.bulk_import (jsonb)
SET
  search_path = '';

ALTER FUNCTION public.cascade_question_delete_to_jsonb_answers ()
SET
  search_path = '';

ALTER FUNCTION public.custom_access_token_hook (jsonb)
SET
  search_path = '';

ALTER FUNCTION public.enforce_entity_immutability ()
SET
  search_path = '';

ALTER FUNCTION public.enforce_external_id_immutability ()
SET
  search_path = '';

ALTER FUNCTION public.enforce_feedback_project ()
SET
  search_path = '';

ALTER FUNCTION public.enforce_nomination_confirmation ()
SET
  search_path = '';

ALTER FUNCTION public.enforce_nomination_entity_columns ()
SET
  search_path = '';

ALTER FUNCTION public.get_localized (jsonb, text, text)
SET
  search_path = '';

ALTER FUNCTION public.get_nominations (uuid, uuid, uuid, boolean, integer)
SET
  search_path = '';

ALTER FUNCTION public.get_questions (uuid, uuid, uuid, integer)
SET
  search_path = '';

ALTER FUNCTION public.is_image (jsonb)
SET
  search_path = '';

ALTER FUNCTION public.is_localized_string (jsonb)
SET
  search_path = '';

ALTER FUNCTION public.is_valid_choice_id (jsonb, jsonb)
SET
  search_path = '';

ALTER FUNCTION public.jsonb_recursive_merge (jsonb, jsonb)
SET
  search_path = '';

ALTER FUNCTION public.merge_jsonb_column (text, text, uuid, jsonb)
SET
  search_path = '';

ALTER FUNCTION public.merge_question_custom_data (uuid, jsonb)
SET
  search_path = '';

ALTER FUNCTION public.resolve_external_ref (jsonb, text, uuid)
SET
  search_path = '';

ALTER FUNCTION public.update_updated_at ()
SET
  search_path = '';

ALTER FUNCTION public.upsert_answers (public.entity_type, uuid, jsonb, boolean)
SET
  search_path = '';

ALTER FUNCTION public.validate_answer_value (jsonb, public.question_type, jsonb)
SET
  search_path = '';

ALTER FUNCTION public.validate_answers_jsonb ()
SET
  search_path = '';

ALTER FUNCTION public.validate_image (jsonb)
SET
  search_path = '';

ALTER FUNCTION public.validate_question_choices ()
SET
  search_path = '';

ALTER FUNCTION public.validate_question_type_change ()
SET
  search_path = '';

REVOKE
EXECUTE ON FUNCTION public.check_feedback_rate_limit ()
FROM
  PUBLIC,
  anon,
  authenticated;

REVOKE
EXECUTE ON FUNCTION public.cleanup_entity_storage_files ()
FROM
  PUBLIC,
  anon,
  authenticated;

REVOKE
EXECUTE ON FUNCTION public.cleanup_grants_on_delete ()
FROM
  PUBLIC,
  anon,
  authenticated;

REVOKE
EXECUTE ON FUNCTION public.cleanup_old_answer_files ()
FROM
  PUBLIC,
  anon,
  authenticated;

REVOKE
EXECUTE ON FUNCTION public.cleanup_old_image_file ()
FROM
  PUBLIC,
  anon,
  authenticated;

REVOKE
EXECUTE ON FUNCTION public.validate_nomination ()
FROM
  PUBLIC,
  anon,
  authenticated;

REVOKE
EXECUTE ON FUNCTION public.validate_nomination_parent_required ()
FROM
  PUBLIC,
  anon,
  authenticated;
