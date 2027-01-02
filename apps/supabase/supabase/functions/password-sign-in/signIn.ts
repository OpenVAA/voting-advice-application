/**
 * The answer of the password-sign-in function to one request.
 *
 * No Deno imports and no URL imports, so the module can be imported by both the Edge Function and vitest: what it calls comes in as {@link SignInDeps}.
 */

import { describeFailure, say } from '../_shared/failureDetail.ts';
import { isPlainObject } from '../_shared/guards.ts';
import { presentsDerivedCredential } from '../_shared/serverCredential.ts';
import type { BotCheck } from '../_shared/botCheck.ts';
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
  /** The bot check of the body's `bot_check_token`, absent while the check is off. */
  botCheck?: BotCheck;
  /** Signs in at the auth service, counted against the visitor's address when one is given. */
  signIn: (credentials: { email: string; password: string }, visitorAddress: string | undefined) => Promise<AuthAnswer>;
  log: Log;
}

/** An HTTP answer: the session's tokens, else `status` with one word. */
export type SignInAnswer =
  | { status: 200; body: { access_token: string; refresh_token: string } }
  | {
      status: 400 | 401 | 422 | 429 | 500 | 503;
      body: {
        status:
          | 'bad-request'
          | 'bot-check-failed'
          | 'bot-check-unavailable'
          | 'invalid-credentials'
          | 'unauthorized'
          | 'rate-limited'
          | 'internal';
      };
    };

/**
 * Sign in with the address and password of the body, for the frontend server alone, counted against the visitor's address the server names.
 *
 * The address is forwarded only because the caller is the frontend server: a caller that could name any address would get a fresh allowance with each one.
 *
 * @returns The tokens of the session; `unauthorized` (401) without the server's credential, `bad-request` (400) for a body without an address and a password, `bot-check-failed` (422) when the check is on and the body's token does not pass it, `bot-check-unavailable` (503) when the provider could not be asked, `invalid-credentials` (400) when the auth service refuses them, `rate-limited` (429) when it has answered the visitor's address too often, and `internal` (500) for any other failure, which is logged without the address or the password.
 */
export async function signInForVisitor({
  presented,
  secret,
  readBody,
  botCheck,
  signIn,
  log
}: SignInDeps): Promise<SignInAnswer> {
  try {
    if (!(await presentsDerivedCredential(presented, secret, CREDENTIAL_PURPOSE)))
      return { status: 401, body: { status: 'unauthorized' } };
    const body = await readBody().catch(() => null);
    if (!isPlainObject(body) || !isField(body.email) || !isField(body.password))
      return { status: 400, body: { status: 'bad-request' } };
    const visitorAddress = networkAddressOf(body.visitor_address);
    if (!visitorAddress) say({ log }, 'no visitor address: the sign-in is counted against this function');

    const checked = botCheck ? await botCheck(body.bot_check_token, visitorAddress) : 'passed';
    if (checked === 'failed') return { status: 422, body: { status: 'bot-check-failed' } };
    if (checked === 'unavailable') return { status: 503, body: { status: 'bot-check-unavailable' } };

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

// Written out rather than asked of `node:net`: a `node:` import makes the edge runtime fetch its types from the npm registry at every start.
const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
const IPV4_MAPPED = /^::ffff:([\d.]+)$/i;
const IPV6_GROUP = /^[0-9a-f]{1,4}$/i;

function isIpv6(value: string): boolean {
  let text = value;
  if (text.includes('.')) {
    const tail = text.lastIndexOf(':') + 1;
    if (!IPV4.test(text.slice(tail))) return false;
    text = `${text.slice(0, tail)}0:0`;
  }
  const halves = text.split('::');
  if (halves.length > 2) return false;
  const groups = halves.flatMap((half) => (half === '' ? [] : half.split(':')));
  if (!groups.every((group) => IPV6_GROUP.test(group))) return false;
  return halves.length === 2 ? groups.length <= 7 : groups.length === 8;
}

/**
 * The IPv4 or IPv6 address a value is, the only values the auth service counts a request by. An IPv4 address mapped into IPv6 is given in its IPv4 form, so that one visitor is counted under one address.
 * @param value - The value the caller named.
 * @returns The address, or `undefined` for any other value, an address with a zone included.
 */
export function networkAddressOf(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 45) return undefined;
  const address = IPV4_MAPPED.exec(value)?.[1] ?? value;
  return IPV4.test(address) || (address === value && isIpv6(value)) ? address : undefined;
}

/**
 * The client options with which the auth service counts a sign-in against the visitor's address.
 * @param address - The visitor's address, or `undefined` when it is not known.
 * @returns The header that names the address, or no options without one.
 */
export function visitorClientOptions(address: string | undefined): { global?: { headers: Record<string, string> } } {
  return address ? { global: { headers: { 'Sb-Forwarded-For': address } } } : {};
}
