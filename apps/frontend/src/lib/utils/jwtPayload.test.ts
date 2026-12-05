import { describe, expect, it } from 'vitest';
import { decodeJwtPayload } from './jwtPayload.ts';

/**
 * A JWT-shaped string with the given payload and a placeholder header and signature.
 * @param payload - The payload's JSON text.
 * @returns The three dot-separated segments, the payload base64url-encoded without padding.
 */
function jwtWithPayload(payload: string): string {
  return ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(payload, 'utf8').toString('base64url'), 'signature'].join('.');
}

describe('decodeJwtPayload', () => {
  it('decodes a payload segment whose length needs padding', () => {
    const token = jwtWithPayload('{"sub":"a"}');
    expect(token.split('.')[1].length % 4).not.toBe(0);
    expect(decodeJwtPayload(token)).toEqual({ sub: 'a' });
  });

  it('reads the payload as UTF-8', () => {
    expect(decodeJwtPayload(jwtWithPayload('{"name":"Äänestäjä ✓"}'))).toEqual({ name: 'Äänestäjä ✓' });
  });

  it('decodes the base64url alphabet', () => {
    // '???' encodes to a segment holding '_' where base64 would hold '/'.
    const token = jwtWithPayload('{"a":"???"}');
    expect(token.split('.')[1]).toContain('_');
    expect(decodeJwtPayload(token)).toEqual({ a: '???' });
  });

  it.each([
    ['an array payload', jwtWithPayload('["role"]')],
    ['a null payload', jwtWithPayload('null')],
    ['a string payload', jwtWithPayload('"role"')],
    ['a segment that is not base64url', 'eyJhbGciOiJIUzI1NiJ9.not*base64.signature'],
    ['a segment that is not JSON', 'eyJhbGciOiJIUzI1NiJ9.not-json.signature'],
    ['a token without a payload segment', 'value-of-some-key'],
    ['an empty payload segment', 'header..signature']
  ])('returns undefined for %s', (_label, token) => {
    expect(decodeJwtPayload(token)).toBeUndefined();
  });
});
