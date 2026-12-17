/**
 * The refusal of a Supabase key that bypasses row-level security, shared by the hosted probe and the load check. It
 * refuses the shapes `isPrivilegedKey` of `apps/frontend/src/lib/utils/privilegedKey.ts` refuses: a secret key
 * (`sb_secret_`), a JWT whose role is `service_role`, and a JWT whose payload cannot be read, since its role cannot be
 * checked.
 *
 * Node built-ins only, no build step: the scripts that import it run before anything is built.
 */

/**
 * The refusal message for a key that bypasses row-level security, judged by its shape alone, or null for any other
 * key, the empty string included. It reads nothing but its arguments, never throws and never puts the key in the
 * message.
 *
 * @param {string} key - The key.
 * @param {string} variable - The name of the variable the key was read from, for the message.
 * @param {string} never - The caller's own clause ending the message, e.g. `the probe never takes the service-role key`.
 * @returns {string | null} The message, or null when the key may be used.
 */
export function privilegedKeyProblem(key, variable, never) {
  if (key.startsWith('sb_secret_')) return `${variable} holds a secret key, and ${never}`;
  const segments = key.split('.');
  if (segments.length !== 3) return null;
  let payload;
  try {
    payload = JSON.parse(Buffer.from(segments[1], 'base64url').toString('utf8'));
  } catch {
    payload = null;
  }
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload))
    return `${variable} is a JWT whose payload cannot be read, so its role cannot be checked, and ${never}`;
  if (payload.role === 'service_role') return `${variable} holds a JWT whose role is service_role, and ${never}`;
  return null;
}
