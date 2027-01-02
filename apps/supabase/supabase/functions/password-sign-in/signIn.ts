/**
 * The answer of the password-sign-in function to one request.
 *
 * No Deno imports and no URL imports, so the module can be imported by both the Edge Function and vitest: what it calls comes in as {@link SignInDeps}.
 */

import { describeFailure, say } from '../_shared/failureDetail.ts';
import { isPlainObject } from '../_shared/guards.ts';
import { presentsDerivedCredential } from '../_shared/serverCredential.ts';
import type { Log } from '../_shared/failureDetail.ts';

/** What the credential is derived for. The frontend server derives the same credential from the same text (`PASSWORD_SIGN_IN_PURPOSE` in `apps/frontend/src/lib/server/auth/visitorSignIn.ts`); the two must be identical. */
const CREDENTIAL_PURPOSE = 'openvaa/password-sign-in/credential/v1';

/** The longest address and password read. */
const MAX_FIELD_LENGTH = 1024;

/** What the auth service answered to a sign-in. */
export type AuthAnswer =
  { ok: true; accessToken: string; refreshToken: string } | { ok: false; status: number | undefined };

/** What {@link signInForVisitor} needs of the request and of the auth service. */
export interface SignInDeps {
  /** The credential the request presents, or null. */
  presented: string | null;
  /** The configured secret, undefined while it is unset. */
  secret: string | undefined;
  /** Reads the body as JSON; called only after the caller presented the credential. */
  readBody: () => Promise<unknown>;
  /** Signs in at the auth service, counted against the visitor's address when one is given. */
  signIn: (credentials: { email: string; password: string }, visitorAddress: string | undefined) => Promise<AuthAnswer>;
  log: Log;
}

/** An HTTP answer: the session's tokens, else `status` with one word. */
export type SignInAnswer =
  | { status: 200; body: { access_token: string; refresh_token: string } }
  | {
      status: 400 | 401 | 429 | 500;
      body: { status: 'bad-request' | 'invalid-credentials' | 'unauthorized' | 'rate-limited' | 'internal' };
    };

/**
 * Sign in with the address and password of the body, for the frontend server alone, counted against the visitor's address the server names.
 *
 * The address is forwarded only because the caller is the frontend server: a caller that could name any address would get a fresh allowance with each one.
 *
 * @returns The tokens of the session; `unauthorized` (401) without the server's credential, `bad-request` (400) for a body without an address and a password, `invalid-credentials` (400) when the auth service refuses them, `rate-limited` (429) when it has answered the visitor's address too often, and `internal` (500) for any other failure, which is logged without the address or the password.
 */
export async function signInForVisitor({
  presented,
  secret,
  readBody,
  signIn,
  log
}: SignInDeps): Promise<SignInAnswer> {
  try {
    if (!(await presentsDerivedCredential(presented, secret, CREDENTIAL_PURPOSE)))
      return { status: 401, body: { status: 'unauthorized' } };
    const body = await readBody().catch(() => null);
    if (!isPlainObject(body) || !isField(body.email) || !isField(body.password))
      return { status: 400, body: { status: 'bad-request' } };
    const visitorAddress = isNetworkAddress(body.visitor_address) ? body.visitor_address : undefined;
    if (!visitorAddress) say({ log }, 'no visitor address: the sign-in is counted against this function');

    const answer = await signIn({ email: body.email, password: body.password }, visitorAddress);
    if (answer.ok)
      return { status: 200, body: { access_token: answer.accessToken, refresh_token: answer.refreshToken } };
    if (answer.status === 429) return { status: 429, body: { status: 'rate-limited' } };
    if (answer.status === 400) return { status: 400, body: { status: 'invalid-credentials' } };
    say(
      { log },
      'the auth service refused the sign-in',
      answer.status === undefined ? undefined : { status: answer.status }
    );
    return { status: 500, body: { status: 'internal' } };
  } catch (error) {
    say({ log }, 'the sign-in could not be made', describeFailure(error));
    return { status: 500, body: { status: 'internal' } };
  }
}

function isField(value: unknown): value is string {
  return typeof value === 'string' && value !== '' && value.length <= MAX_FIELD_LENGTH;
}

/**
 * Whether a value is an IPv4 or IPv6 address, the only values the auth service counts a request by.
 * @param value - The value the caller named.
 */
export function isNetworkAddress(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 45) return false;
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(value);
  if (v4) return v4.slice(1).every((part) => Number(part) <= 255);
  return /^[0-9a-f:]+$/i.test(value) && value.includes(':') && (value.match(/::/g)?.length ?? 0) <= 1;
}
