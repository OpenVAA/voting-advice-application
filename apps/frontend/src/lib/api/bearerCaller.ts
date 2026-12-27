import { isSwitchedOn } from '#lib/server/envSwitch.ts';
import { env } from '#lib/server/privateEnv.ts';
import { verifyAccessToken } from '#lib/supabase/verifiedToken.ts';
import { createAdminWriter, listCallerProjects } from './adminWriter';
import type { UserProjectsOutcome } from './adapters/supabase/utils/userProjects';
import type { AdminWriter } from './adminWriter';

/**
 * The user a request's bearer token stands for. Everything it reads and writes is under that user's own permissions.
 */
export type BearerCaller = {
  userId: string;
  /** The program the token was issued to when the user allowed it, or `null` for a token of the user's own sign-in. */
  clientId: string | null;
  /** Every project the user's grants reach, with the permissions they hold there. */
  listProjects: () => Promise<UserProjectsOutcome>;
  /** An admin writer of one project, acting as the user. */
  createWriter: (projectId: string) => AdminWriter;
};

/**
 * Find out whom a request with an `Authorization: Bearer` header acts for. The request's cookies are not read.
 *
 * While `CONNECTED_PROGRAMS` is not `true`, the token of a program is not accepted; one of the user's own sign-in is. Supabase's own API does not read that switch, so a program allowed earlier still reaches it.
 * @param event - The request and its `fetch`.
 * @returns The caller, or `undefined` when the header is missing or its token is not accepted: answer such a request with 401.
 * @throws When the auth service could not be reached, so the endpoint answers 500 and not that the token is invalid.
 */
export async function readBearerCaller({
  request,
  fetch
}: {
  request: Request;
  fetch: typeof globalThis.fetch;
}): Promise<BearerCaller | undefined> {
  const token = /^Bearer +([A-Za-z0-9\-._~+/]+=*) *$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) return undefined;
  const verified = await verifyAccessToken(token);
  if (!verified) return undefined;
  const { client, userId, clientId } = verified;
  if (clientId !== null && !isSwitchedOn(env.CONNECTED_PROGRAMS)) return undefined;
  return {
    userId,
    clientId,
    listProjects: () => listCallerProjects({ locals: { supabase: client } }),
    createWriter: (projectId) => createAdminWriter({ fetch, client, projectId })
  };
}
