--------------------------------------------------------------------------------
-- Anonymous callers hold no EXECUTE on the administrative functions
--
-- WHAT IT CHANGES. Revokes EXECUTE from PUBLIC and anon on public.bulk_import, public.bulk_delete, public.resolve_external_ref, public._bulk_upsert_record, public.merge_question_custom_data and public.merge_jsonb_column, and grants public._bulk_upsert_record to authenticated, which calls it through bulk_import.
--
-- WHAT IT LEAVES. The functions themselves, and EXECUTE for authenticated and service_role. Every function a row-level-security policy, a check constraint or the Voter App calls stays open to anon.
--------------------------------------------------------------------------------
REVOKE
EXECUTE ON FUNCTION public.bulk_import (jsonb)
FROM
  PUBLIC,
  anon;

REVOKE
EXECUTE ON FUNCTION public.bulk_delete (jsonb)
FROM
  PUBLIC,
  anon;

REVOKE
EXECUTE ON FUNCTION public.resolve_external_ref (jsonb, text, uuid)
FROM
  PUBLIC,
  anon;

REVOKE
EXECUTE ON FUNCTION public._bulk_upsert_record (text, jsonb, uuid)
FROM
  PUBLIC,
  anon;

REVOKE
EXECUTE ON FUNCTION public.merge_question_custom_data (uuid, jsonb)
FROM
  PUBLIC,
  anon;

REVOKE
EXECUTE ON FUNCTION public.merge_jsonb_column (text, text, uuid, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.bulk_import (jsonb) TO authenticated;

GRANT
EXECUTE ON FUNCTION public.bulk_delete (jsonb) TO authenticated;

GRANT
EXECUTE ON FUNCTION public.resolve_external_ref (jsonb, text, uuid) TO authenticated;

GRANT
EXECUTE ON FUNCTION public._bulk_upsert_record (text, jsonb, uuid) TO authenticated;

GRANT
EXECUTE ON FUNCTION public.merge_question_custom_data (uuid, jsonb) TO authenticated;

GRANT
EXECUTE ON FUNCTION public.merge_jsonb_column (text, text, uuid, jsonb) TO authenticated, service_role;
