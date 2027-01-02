/**
 * The calls a signed-in visitor's own session makes: to the auth service, and to the RPCs a signed-in user calls about their own account: the claim of invitations, the account's state and the entities the user edits. {@link rpcAs} calls any other RPC, as a signed-in user or as anon.
 *
 * Every call carries the publishable key, and a user's own access token where the user is the caller. None uses the service role.
 *
 * Nothing here logs or throws a token or a password. An error names the operation, the status and the service's error code; that of {@link projectForHost}, an anonymous read, carries the whole answer.
 */

import * as jose from 'jose';
import { supabasePublishableKey } from './supabasePublishableKey';
import { supabaseUrl } from './supabaseUrl';
import { totpCode } from './totp';
import type { StoredGrantClaim } from '../../../apps/frontend/src/lib/auth/roles';

/** The two tokens of a session. Both are credentials: neither goes into a log, a test title or an assertion message. */
export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
}

/** The answer of a PostgREST call: its status and its JSON body, as received. */
export interface RpcAnswer {
  status: number;
  body: unknown;
}

/**
 * One JSON request with the publishable key as `apikey`, and as bearer unless a user's token is given.
 *
 * @param method - The HTTP method.
 * @param route - The route under the stack's URL, beginning with a slash.
 * @param body - The JSON body.
 * @param bearer - A user's access token.
 * @param headers - Further request headers.
 */
async function call(
  method: string,
  route: string,
  body: unknown,
  bearer?: string,
  headers: Record<string, string> = {}
): Promise<Response> {
  const key = supabasePublishableKey();
  return fetch(`${supabaseUrl()}${route}`, {
    method,
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${bearer ?? key}`, ...headers },
    body: JSON.stringify(body)
  });
}

/** The parsed JSON body of a response, or `null` when it is empty or not JSON. */
async function jsonOrNull(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text === '') return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The auth service's error code in a failed answer, or `unknown`. A code is a fixed word of the service, never a caller's value. */
function errorCodeOf(body: unknown): string {
  if (typeof body === 'object' && body !== null) {
    const { error_code: errorCode, code } = body as { error_code?: unknown; code?: unknown };
    if (typeof errorCode === 'string') return errorCode;
    if (typeof code === 'string' || typeof code === 'number') return String(code);
  }
  return 'unknown';
}

/**
 * Read the two tokens out of an auth-service answer that issues a session.
 *
 * @param operation - The operation, named in an error.
 * @param response - The auth service's answer.
 * @throws Error naming the operation, the status and the error code when no session was issued.
 */
async function sessionOf(operation: string, response: Response): Promise<SessionTokens> {
  const body = await jsonOrNull(response);
  const { access_token: accessToken, refresh_token: refreshToken } = (body ?? {}) as {
    access_token?: unknown;
    refresh_token?: unknown;
  };
  if (!response.ok || typeof accessToken !== 'string' || typeof refreshToken !== 'string') {
    throw new Error(`${operation}: status ${response.status}, error code ${errorCodeOf(body)}`);
  }
  return { accessToken, refreshToken };
}

/**
 * Exchange the token of a mailed link for a session.
 *
 * @param params.tokenHash - The `token_hash` of the received link.
 * @param params.type - The `type` of the received link.
 * @throws Error when the auth service issues no session.
 */
export async function verifyTokenHash({
  tokenHash,
  type
}: {
  tokenHash: string;
  type: string;
}): Promise<SessionTokens> {
  return sessionOf('verifyTokenHash', await call('POST', '/auth/v1/verify', { type, token_hash: tokenHash }));
}

/**
 * Exchange a refresh token for a new session, whose access token carries the grants the user holds now.
 *
 * @param refreshToken - The session's refresh token.
 * @throws Error when the auth service issues no session.
 */
export async function refreshSession(refreshToken: string): Promise<SessionTokens> {
  return sessionOf(
    'refreshSession',
    await call('POST', '/auth/v1/token?grant_type=refresh_token', { refresh_token: refreshToken })
  );
}

/**
 * Sign in with an address and a password.
 *
 * @throws Error when the auth service issues no session.
 */
export async function signInWithPassword({
  email,
  password
}: {
  email: string;
  password: string;
}): Promise<SessionTokens> {
  return sessionOf('signInWithPassword', await call('POST', '/auth/v1/token?grant_type=password', { email, password }));
}

/**
 * Sign in with an address and a password, enrol an authenticator app and give its code: the session of an administrator who must give a second factor. The account must have no factor yet.
 *
 * @throws Error naming the step when the auth service refuses one.
 */
export async function signInWithSecondFactor(user: { email: string; password: string }): Promise<SessionTokens> {
  return (await enrolSecondFactor(user)).session;
}

/**
 * Sign in with an address and a password, enrol an authenticator app and give its code. The account must have no factor yet.
 *
 * @returns The session that gave the factor, and the authenticator's secret, from which later codes are made.
 * @throws Error naming the step when the auth service refuses one.
 */
export async function enrolSecondFactor(user: {
  email: string;
  password: string;
}): Promise<{ session: SessionTokens; secret: string }> {
  const { accessToken } = await signInWithPassword(user);
  const factor = (await jsonOrNull(
    await call('POST', '/auth/v1/factors', { factor_type: 'totp', friendly_name: 'e2e' }, accessToken)
  )) as { id?: string; totp?: { secret?: string } } | null;
  if (!factor?.id || !factor.totp?.secret) throw new Error(`enrolling a factor: error code ${errorCodeOf(factor)}`);
  const route = `/auth/v1/factors/${factor.id}`;
  const challenge = (await jsonOrNull(await call('POST', `${route}/challenge`, {}, accessToken))) as {
    id?: string;
  } | null;
  const code = totpCode(factor.totp.secret);
  const session = await sessionOf(
    'verifying the factor',
    await call('POST', `${route}/verify`, { challenge_id: challenge?.id, code }, accessToken)
  );
  return { session, secret: factor.totp.secret };
}

/**
 * Set the password of the signed-in user.
 *
 * @param params.accessToken - The user's own access token.
 * @param params.password - The new password.
 * @throws Error naming the status and the error code when the auth service refuses.
 */
export async function setPassword({ accessToken, password }: { accessToken: string; password: string }): Promise<void> {
  const response = await call('PUT', '/auth/v1/user', { password }, accessToken);
  if (!response.ok) {
    throw new Error(`setPassword: status ${response.status}, error code ${errorCodeOf(await jsonOrNull(response))}`);
  }
}

/**
 * Call one RPC with the publishable key, as the user whose access token is given, or as anon without one.
 *
 * Returns the answer uninterpreted, a refusal included.
 *
 * @param name - The function's name in the `public` schema.
 * @param args - Its named arguments.
 * @param accessToken - A user's access token. The token is a credential: it goes into no log, title or assertion.
 * @param headers - Further request headers, e.g. a `cf-connecting-ip` that gives a filing its own bucket.
 * @throws Error naming the function and the status when the body is neither empty nor JSON, so an unreadable answer is never taken for `null`.
 */
export async function rpcAs(
  name: string,
  args: Record<string, unknown>,
  accessToken?: string,
  headers: Record<string, string> = {}
): Promise<RpcAnswer> {
  const response = await call('POST', `/rest/v1/rpc/${name}`, args, accessToken, headers);
  const text = await response.text();
  if (text === '') return { status: response.status, body: null };
  try {
    return { status: response.status, body: JSON.parse(text) };
  } catch {
    throw new Error(`${name}: status ${response.status} with a body that is not JSON`);
  }
}

/**
 * The project the database maps a host to, read through `project_for_host` as an anonymous caller, as the frontend server reads it.
 *
 * @param host - The host to look up.
 * @returns The project's id, or `null` when the database maps no project to the host.
 * @throws Error naming the status when the database does not answer 2xx, so a failed read is never taken for an unmapped host.
 */
export async function projectForHost(host: string): Promise<string | null> {
  const { status, body } = await rpcAs('project_for_host', { p_host: host });
  if (status < 200 || status >= 300) {
    throw new Error(`project_for_host(${host}) answered ${status}: ${JSON.stringify(body)}`);
  }
  return body as string | null;
}

/**
 * Call `claim_invitations` as the signed-in user.
 *
 * Returns the answer uninterpreted, so a test can assert a refusal as well as a claim.
 *
 * @param params.accessToken - The user's own access token.
 * @param params.projectId - The project whose invitations are claimed.
 * @param params.extraArgs - Further arguments to send beside `p_project_id`. The function takes none, so the API refuses a call that carries any.
 */
export async function claimInvitations({
  accessToken,
  projectId,
  extraArgs = {}
}: {
  accessToken: string;
  projectId: string;
  extraArgs?: Record<string, unknown>;
}): Promise<RpcAnswer> {
  const response = await call(
    'POST',
    '/rest/v1/rpc/claim_invitations',
    { ...extraArgs, p_project_id: projectId },
    accessToken
  );
  return { status: response.status, body: await jsonOrNull(response) };
}

/**
 * Call `get_caller_account_state` as the signed-in user: whether the user's own account holds a password, and whether the address it is changing to is another account's.
 *
 * Returns the answer uninterpreted.
 *
 * @param params.accessToken - The user's own access token.
 */
export async function callerAccountState({ accessToken }: { accessToken: string }): Promise<RpcAnswer> {
  const response = await call('POST', '/rest/v1/rpc/get_caller_account_state', {}, accessToken);
  return { status: response.status, body: await jsonOrNull(response) };
}

/**
 * Call `get_user_entities` as the signed-in user: the entities the user edits in a project and, under `organization`, the organization the user registered there through the identity provider.
 *
 * Returns the answer uninterpreted.
 *
 * @param params.accessToken - The user's own access token.
 * @param params.projectId - The project.
 */
export async function userEntities({
  accessToken,
  projectId
}: {
  accessToken: string;
  projectId: string;
}): Promise<RpcAnswer> {
  const response = await call('POST', '/rest/v1/rpc/get_user_entities', { p_project_id: projectId }, accessToken);
  return { status: response.status, body: await jsonOrNull(response) };
}

/**
 * The `grants` claim of an access token.
 *
 * Pure: it decodes the token's payload and verifies nothing. The claim is what the token carried when it was issued; a grant written later reaches a token only through a refresh.
 *
 * @param accessToken - A JWT access token.
 * @returns The claim's array. An empty array means the token states that its user holds no grant.
 * @throws Error when the token has no decodable payload, or when the payload carries no `grants` array: a token without the claim says nothing about grants, which is not the same as stating none.
 */
export function readGrantsClaim(accessToken: string): Array<StoredGrantClaim> {
  let payload: jose.JWTPayload;
  try {
    payload = jose.decodeJwt(accessToken);
  } catch {
    throw new Error('readGrantsClaim: the access token has no decodable payload');
  }
  const grants = payload.grants;
  if (!Array.isArray(grants)) throw new Error('readGrantsClaim: the access token carries no grants array');
  return grants as Array<StoredGrantClaim>;
}
