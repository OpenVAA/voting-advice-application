import { describe, expect, it } from 'vitest';
import { isPrivilegedKey } from './privilegedKey.ts';

/**
 * A JWT-shaped string with the given payload and a placeholder header and signature.
 * @param payload - The payload's JSON text.
 * @returns The three dot-separated segments, the payload base64url-encoded.
 */
function jwtWithPayload(payload: string): string {
  return ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(payload, 'utf8').toString('base64url'), 'signature'].join('.');
}

describe('isPrivilegedKey', () => {
  it.each([
    ['a secret key', 'sb_secret_' + 'value-of-secret-key'],
    ['a JWT whose role is service_role', jwtWithPayload('{"role":"service_role"}')],
    ['a JWT whose payload cannot be read', 'eyJhbGciOiJIUzI1NiJ9.not-json.signature'],
    ['a JWT whose payload is not an object', jwtWithPayload('["service_role"]')]
  ])('is true for %s', (_label, key) => {
    expect(isPrivilegedKey(key)).toBe(true);
  });

  it.each([
    ['a publishable key', 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH'],
    ['a JWT whose role is anon', jwtWithPayload('{"role":"anon"}')],
    ['a string that is not a JWT', 'value-of-some-key']
  ])('is false for %s', (_label, key) => {
    expect(isPrivilegedKey(key)).toBe(false);
  });
});
