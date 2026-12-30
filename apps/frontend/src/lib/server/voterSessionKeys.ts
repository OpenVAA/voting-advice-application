import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * The credential this server presents to the `voter-session` function. It is derived from the server's secret, so the function that completes a bank sign-in does not accept it.
 * @param secret - `IDENTITY_CALLBACK_SERVER_SECRET`.
 */
export function voterSessionCredential(secret: string): string {
  return mac(secret, CREDENTIAL_PURPOSE);
}

/**
 * The value of the cookie that remembers a counted visit to a project. Only this server can make one.
 * @param secret - `IDENTITY_CALLBACK_SERVER_SECRET`.
 * @param projectId - The project the visit was to.
 */
export function signVisit(secret: string, projectId: string): string {
  return `${projectId}.${mac(secret, `${COOKIE_PURPOSE}:${projectId}`)}`;
}

/**
 * Whether a cookie's value is one {@link signVisit} made for the project.
 * @param secret - `IDENTITY_CALLBACK_SERVER_SECRET`.
 * @param value - The cookie's value, if the request carries one.
 * @param projectId - The request's project.
 */
export function isSignedVisit(secret: string, value: string | undefined, projectId: string): boolean {
  if (value === undefined) return false;
  const presented = Buffer.from(value);
  const expected = Buffer.from(signVisit(secret, projectId));
  return presented.length === expected.length && timingSafeEqual(presented, expected);
}

function mac(secret: string, message: string): string {
  return createHmac('sha256', secret).update(message).digest('base64url');
}

/** The HMAC message the credential is derived with. The `voter-session` Edge Function derives the same value from the same text (`CREDENTIAL_PURPOSE` in `apps/supabase/supabase/functions/voter-session/credential.ts`); the two must be identical, and change together. */
const CREDENTIAL_PURPOSE = 'openvaa/voter-session/credential/v1';

/** The prefix of the HMAC message a visit cookie is signed with. */
const COOKIE_PURPOSE = 'openvaa/voter-session/cookie/v1';
