/**
 * The one shape test for a Supabase key that must never be served, shared by the client factories' `resolvePublishableKey` and the server's start-up check.
 */

/**
 * Whether a Supabase key bypasses row-level security, judged by its shape alone: a secret key (`sb_secret_`), a JWT whose role is `service_role`, or a JWT whose payload cannot be read, since its role cannot be checked. It is the test the hosted probe and the load check apply to the key they are given. It reads nothing but its argument and never throws.
 * @param key - The key, already trimmed.
 * @returns `true` when the key must not be used as a publishable key.
 */
export function isPrivilegedKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;
  const segments = key.split('.');
  if (segments.length !== 3) return false;
  const payload = jwtPayload(segments[1]);
  if (payload === null) return true;
  return payload.role === 'service_role';
}

/**
 * The payload of a JWT, decoded from its base64url segment. It uses `atob` and `TextDecoder`, which the browser and the server both have, because the client factories run in both.
 * @param segment - The middle segment of the JWT.
 * @returns The payload when it is a JSON object, else `null`.
 */
function jwtPayload(segment: string): Record<string, unknown> | null {
  try {
    const binary = atob(segment.replace(/-/g, '+').replace(/_/g, '/'));
    const parsed: unknown = JSON.parse(
      new TextDecoder().decode(Uint8Array.from(binary, (character) => character.charCodeAt(0)))
    );
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}
