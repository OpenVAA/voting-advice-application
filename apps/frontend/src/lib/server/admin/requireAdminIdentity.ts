import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { getUserData } from '#lib/auth/index.ts';

/**
 * What the admin gate decided about one request, in the only three shapes it can decide.
 *
 * A DISCRIMINATED VERDICT rather than a boolean, because the two rejections are not the same rejection and the callers must be able to tell them apart: a missing session is a caller who has not identified themselves and whose remedy is to log in, and a verified session without the admin role is a caller who has identified themselves and is not entitled. Collapsing them into one arm would force each presentation to re-derive the distinction, which is the transcription this module exists to remove.
 *
 * It is not a `Response` and not an action failure either, and that is the point: a JSON endpoint and a Command need the SAME decision and DIFFERENT rejections, so the decision has to be expressible without naming either presentation.
 */
export type AdminIdentityVerdict = { outcome: 'allowed' } | { outcome: 'unauthenticated' } | { outcome: 'forbidden' };

/**
 * The admin authorization DECISION, shared by every admin entry point: a VERIFIED identity first, then the admin role.
 *
 * ## Why the role check alone was not an authorization check
 *
 * `getUserData` reaches `SupabaseDataWriter._getBasicUserData`, which reads the caller's role out of the access token carried by the request cookies. Reading a token is not verifying one. `supabase.auth.getSession()` returns whatever the configured cookie storage holds and checks only the session's SELF-REPORTED `expires_at` — `@supabase/auth-js` wraps the `user` it hands back in an insecure-use proxy for exactly that reason — so an unauthenticated caller who sets an `sb-*` cookie carrying a self-minted JWT with `{"user_roles":[{"role":"super_admin"}]}` and a future `expires_at` used to pass every one of the six job endpoints' `role !== 'admin'` checks. The PostgREST writes such a caller triggers are re-checked against the real signature and fail — but only after the LLM spend and after the job store (author e-mail addresses, inputs, pipeline messages) has been disclosed.
 *
 * ## Why `safeGetSession` and nothing else
 *
 * `locals.safeGetSession()` (`hooks.server.ts`) is this codebase's ONE verification path: it calls `getSession()` and then `getUser()`, the round-trip that checks the token against Supabase Auth, and returns `{ session: null, user: null }` when that fails. No `getClaims()`, no hand-rolled decode, so a future change to what "verified" means has exactly one place to land.
 *
 * ## Why the decision lives here rather than inside one of its two presentations
 *
 * Every admin call site reaches it: the `/api/admin/[[project=uuid]]/jobs/**` endpoints through `requireVerifiedAdmin` and the Admin App's Commands and a downstream's form actions through `requireAdminAction`. The gate is only honest while they all agree. Each site transcribing the two-step check itself would be free to keep only one step, verifying a session without testing a role or testing a role off an unverified token; this one decision keeps both.
 *
 * ## Why the authorisation vocabulary is not spelled here
 *
 * The shapes that open the admin door are declared once, as `ADMIN_GRANTS` in `#lib/auth/roles.ts`, and the normalisation from those shapes to the coarse `UserRole` this function tests happens once, in `SupabaseDataWriter._getBasicUserData`, which consumes that declaration through `hasAnyGrant`. Testing the normalised role here therefore consumes the single declaration transitively. Re-spelling the admin shapes in this file — even inside this docstring — would be a third copy of a set whose drift fails silently in the permissive direction. The repository's count of the places that declare those shapes is a substring match, so it would also count such a mention as a declaration.
 *
 * The token carries `(scope, target_type, target_id, role)` grants, so a forged cookie is a forged GRANT claim. The decision never reads the claim: it reads only the verified round-trip and the normalised role.
 *
 * ## Statelessness is a property, not an accident
 *
 * Every value the decision reads comes from its arguments — the request's own `locals` and the request's own `fetch` — and it holds no module-level mutable state, so two concurrent callers with different sessions cannot observe each other's verdict.
 * @param source.fetch - The caller's request-scoped `fetch`.
 * @param source.locals - The caller's `event.locals`, carrying this request's client and `safeGetSession`.
 * @returns The verdict for this request. Never a `Response`, never an action failure.
 */
export async function requireAdminIdentity({
  fetch,
  locals
}: {
  fetch: Fetch;
  locals: App.Locals;
}): Promise<AdminIdentityVerdict> {
  // The verifying round-trip. `session` is trustworthy here ONLY because `safeGetSession` discards it when `getUser()` errors, which is what a forged or revoked token produces.
  const { session } = await locals.safeGetSession();
  if (!session) return { outcome: 'unauthenticated' };

  // A request with no project, the central host's projectless admin paths, administers nothing.
  if (locals.projectId === undefined) return { outcome: 'forbidden' };

  // `?.` rather than `.` is load-bearing: `getUserData` swallows its own adapter errors into `undefined`, so the identity read can yield nothing even for a session that verified. That case takes the forbidden branch — deny by default — rather than throwing on a read of a missing value. A verified identity carrying no role rows at all resolves to `role: null` and takes the same branch, by the same comparison.
  if ((await getUserData({ fetch, locals }))?.role !== 'admin') return { outcome: 'forbidden' };

  // THE ADMIN MUST ADMINISTER THIS REQUEST'S PROJECT. The normalised role says only that the caller holds an admin-shaped grant SOMEWHERE -- an admin of any project or account in the same Supabase instance passes it. The job endpoints and actions this gate fronts serve the job records (author e-mails, LLM messages, abort control) and start LLM spend, so the question has to be asked of this request's project itself. It is asked of the database's one predicate, through an admin writer built on the request's own client and project -- so the caller's own verified token, and the project the request was resolved to -- rather than re-derived from the claim here. `project.edit_questions` is the permission the admin job features act under. Anything but a literal `true` -- an error, a null, a throw -- denies.
  let administersProject: boolean;
  try {
    administersProject = await createAdminWriter({ fetch, locals }).callerMayOnProject('project.edit_questions');
  } catch {
    administersProject = false;
  }
  if (!administersProject) return { outcome: 'forbidden' };

  return { outcome: 'allowed' };
}
