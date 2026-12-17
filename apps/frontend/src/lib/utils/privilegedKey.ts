/**
 * The one shape test for a Supabase key that must never be served, shared by the client factories' `resolvePublishableKey` and the server's start-up check.
 */

import { decodeJwtPayload } from './jwtPayload.ts';

/**
 * Whether a Supabase key bypasses row-level security, judged by its shape alone: a secret key (`sb_secret_`), a JWT whose role is `service_role`, or a JWT whose payload cannot be read, since its role cannot be checked. Its infra twin is `privilegedKeyProblem` of `scripts/lib/privileged-key.mjs`, which the hosted probe and the load check apply to the key they are given and which refuses the same shapes. It reads nothing but its argument and never throws.
 * @param key - The key, already trimmed.
 * @returns `true` when the key must not be used as a publishable key.
 */
export function isPrivilegedKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;
  if (key.split('.').length !== 3) return false;
  const payload = decodeJwtPayload(key);
  return payload === undefined || payload.role === 'service_role';
}
