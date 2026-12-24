import { createDataWriter } from '#lib/api/dataWriter.ts';
import type { RequestEvent } from '@sveltejs/kit';
import type { InvitationClaimResult } from '#lib/api/base/dataWriter.type.ts';

/** The invitation claim of one sign-in, and the data writer it runs on. */
export type InvitationClaim = {
  /** The request's one data writer, built on the first call. On a request with no project it names none, so its project-scoped methods throw. */
  readonly writer: () => ReturnType<typeof createDataWriter>;
  /** Claim the signed-in user's invitations: those in the request's project or, on a request with no project, those to administer a project, in every one. */
  readonly claimInvitations: () => Promise<InvitationClaimResult>;
};

/**
 * Which invitations a sign-in on a request claims, and on which data writer: the one place this is decided, for the password sign-in and for the mailed link.
 *
 * Tested through its callers, in `passwordLoginAction.test.ts` and `mailedLink.test.ts`.
 * @param options.fetch - The request's `fetch`.
 * @param options.locals - The request's locals, whose `projectId` decides the claim.
 * @param options.client - The request's own client, on which the user is signed in.
 * @returns The claim and its writer.
 */
export function invitationClaimOf({
  fetch,
  locals,
  client
}: Pick<RequestEvent, 'fetch' | 'locals'> & { client: App.Locals['supabase'] }): InvitationClaim {
  const hasProject = locals.projectId !== undefined;
  let built: ReturnType<typeof createDataWriter> | undefined;
  function writer(): ReturnType<typeof createDataWriter> {
    built ??= createDataWriter(hasProject ? { fetch, locals } : { fetch, client, projectId: null });
    return built;
  }
  return {
    writer,
    claimInvitations: async () => (hasProject ? writer().claimInvitations() : writer().claimAdminInvitations())
  };
}
