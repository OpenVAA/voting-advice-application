/**
 * The credential the voter-session function accepts: one derived from the server's secret, so that what opens this function does not open `identity-callback`.
 *
 * No Deno imports and no URL imports, so the module can be imported by both the Edge Function and vitest.
 */

import { constantTimeEqual } from '../_shared/constantTimeEqual.ts';
import { requireEnv } from '../_shared/envConfig.ts';

/**
 * Whether the presented header carries the credential derived from the configured secret.
 *
 * @param presented - The header's value, or null when the request carries none.
 * @param secret - `IDENTITY_CALLBACK_SERVER_SECRET` as the caller read it.
 * @returns True only for a non-empty header equal to the derived credential.
 * @throws {Error & { code: string; variable: string }} `ERR_ENV_UNCONFIGURED` when a header is presented and the secret is unset or empty.
 */
export async function presentsVoterSessionCredential(
  presented: string | null,
  secret: string | undefined
): Promise<boolean> {
  if (typeof presented !== 'string' || presented === '') return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(requireEnv('IDENTITY_CALLBACK_SERVER_SECRET', secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(CREDENTIAL_PURPOSE)));
  return constantTimeEqual(presented, base64Url(mac));
}

/** What the credential is derived for. The frontend server derives the same credential from the same text (`CREDENTIAL_PURPOSE` in `apps/frontend/src/lib/server/voterSessionKeys.ts`); the two must be identical, and change together. */
const CREDENTIAL_PURPOSE = 'openvaa/voter-session/credential/v1';

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
