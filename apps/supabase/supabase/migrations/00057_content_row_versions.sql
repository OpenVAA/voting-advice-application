--------------------------------------------------------------------------------
-- The row version of every content table
--
-- WHAT IT ADDS. The trigger `enforce_row_version` (BEFORE UPDATE OF updated_at) on public.elections, constituency_groups, constituencies, organizations, candidates, factions and alliances: an update that names `updated_at` must name the stored one, or it is refused with OV007 (22023 for NULL), as on public.question_categories and public.questions. A write that does not name `updated_at` is not checked.
--
-- WHAT IT CHANGES. `authenticated` may name `updated_at` in an UPDATE of candidates, organizations, factions and alliances, whose other column grants stay as they were. The trigger admits only the stored value and `set_updated_at` then replaces it, so the grant lets a caller name the version, not set it.
--
-- WHAT IT LEAVES. No row and no policy.
--------------------------------------------------------------------------------
CREATE TRIGGER enforce_row_version
BEFORE UPDATE OF updated_at ON public.elections FOR EACH ROW
EXECUTE FUNCTION public.enforce_row_version ();

CREATE TRIGGER enforce_row_version
BEFORE UPDATE OF updated_at ON public.constituency_groups FOR EACH ROW
EXECUTE FUNCTION public.enforce_row_version ();

CREATE TRIGGER enforce_row_version
BEFORE UPDATE OF updated_at ON public.constituencies FOR EACH ROW
EXECUTE FUNCTION public.enforce_row_version ();

CREATE TRIGGER enforce_row_version
BEFORE UPDATE OF updated_at ON public.organizations FOR EACH ROW
EXECUTE FUNCTION public.enforce_row_version ();

CREATE TRIGGER enforce_row_version
BEFORE UPDATE OF updated_at ON public.candidates FOR EACH ROW
EXECUTE FUNCTION public.enforce_row_version ();

CREATE TRIGGER enforce_row_version
BEFORE UPDATE OF updated_at ON public.factions FOR EACH ROW
EXECUTE FUNCTION public.enforce_row_version ();

CREATE TRIGGER enforce_row_version
BEFORE UPDATE OF updated_at ON public.alliances FOR EACH ROW
EXECUTE FUNCTION public.enforce_row_version ();

GRANT
UPDATE (updated_at) ON public.candidates TO authenticated;

GRANT
UPDATE (updated_at) ON public.organizations TO authenticated;

GRANT
UPDATE (updated_at) ON public.factions TO authenticated;

GRANT
UPDATE (updated_at) ON public.alliances TO authenticated;
