/**
 * Decode a JWT's payload segment without verifying anything about it.
 *
 * JWT segments use the base64url alphabet and carry no padding, and `atob` accepts neither, so both are normalised before decoding. The bytes are read as UTF-8 through `TextDecoder`. `atob` and `TextDecoder` exist in both the browser and the server, so this runs in either.
 * @param token - The raw token.
 * @returns The payload when it is a JSON object, or `undefined` for anything else: a missing or malformed segment, a payload that is not JSON, or JSON that is not an object (an array included).
 */
export function decodeJwtPayload(token: string): Record<string, unknown> | undefined {
  if (typeof token !== 'string') return undefined;
  const segment = token.split('.')[1];
  if (!segment) return undefined;
  try {
    const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
    const parsed: unknown = JSON.parse(
      new TextDecoder().decode(Uint8Array.from(binary, (character) => character.charCodeAt(0)))
    );
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}
