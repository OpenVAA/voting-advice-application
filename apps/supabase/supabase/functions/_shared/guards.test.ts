/**
 * The shared type guards, over the values a request, a stored record or the configuration can hold.
 */

import { describe, expect, it } from 'vitest';
import {
  bearerToken,
  EMAIL_MAX_LENGTH,
  isAbsent,
  isBareAddress,
  isPlainObject,
  isProgramToken,
  isUuid,
  MALFORMED,
  normalizedEmail,
  optional,
  parseBareOrigin
} from './guards.ts';

describe('isUuid', () => {
  it.each([
    ['00000000-0000-0000-0000-000000000001'],
    ['a1b2c3d4-e5f6-4789-abcd-ef0123456789'],
    ['A1B2C3D4-E5F6-4789-ABCD-EF0123456789']
  ])('accepts %j', (value) => {
    expect(isUuid(value)).toBe(true);
  });

  it.each([
    [''],
    ['00000000-0000-0000-0000-00000000000'],
    ['00000000-0000-0000-0000-0000000000011'],
    ['00000000000000000000000000000001'],
    ['g0000000-0000-0000-0000-000000000001'],
    [' 00000000-0000-0000-0000-000000000001'],
    ['00000000-0000-0000-0000-000000000001\n'],
    [null],
    [undefined],
    [42],
    [{}]
  ])('refuses %j', (value) => {
    expect(isUuid(value)).toBe(false);
  });
});

describe('isPlainObject', () => {
  it.each([[{}], [{ a: 1 }], [Object.create(null)], [new Date()]])('accepts %j', (value) => {
    expect(isPlainObject(value)).toBe(true);
  });

  it.each([[null], [undefined], [[]], [[1]], ['object'], [0], [true]])('refuses %j', (value) => {
    expect(isPlainObject(value)).toBe(false);
  });
});

describe('isAbsent', () => {
  it.each([[undefined], [null]])('accepts %j', (value) => {
    expect(isAbsent(value)).toBe(true);
  });

  it.each([[''], [0], [false], [{}], [[]], ['null']])('refuses %j', (value) => {
    expect(isAbsent(value)).toBe(false);
  });
});

describe('optional', () => {
  it.each([[undefined], [null]])('answers null for an absent %j', (value) => {
    expect(optional(value, isUuid)).toBeNull();
  });

  it('answers the value when the guard admits it', () => {
    expect(optional('00000000-0000-0000-0000-000000000001', isUuid)).toBe('00000000-0000-0000-0000-000000000001');
  });

  it.each([[''], ['not-a-uuid'], [42], [{}], [false]])('answers the malformed marker for %j', (value) => {
    expect(optional(value, isUuid)).toBe(MALFORMED);
  });
});

describe('normalizedEmail', () => {
  it.each([
    ['person@example.org', 'person@example.org'],
    ['  Person@Example.ORG  ', 'person@example.org'],
    ['a@b', 'a@b'],
    [`${'a'.repeat(EMAIL_MAX_LENGTH - 2)}@b`, `${'a'.repeat(EMAIL_MAX_LENGTH - 2)}@b`]
  ])('accepts %j as %j', (value, expected) => {
    expect(normalizedEmail(value)).toBe(expected);
  });

  it.each([
    [''],
    ['   '],
    ['person.example.org'],
    ['@example.org'],
    ['person@'],
    ['a@b@c'],
    ['per son@example.org'],
    [`${'a'.repeat(EMAIL_MAX_LENGTH - 1)}@b`],
    [null],
    [undefined],
    [42],
    [['person@example.org']]
  ])('refuses %j', (value) => {
    expect(normalizedEmail(value)).toBeNull();
  });
});

describe('isBareAddress', () => {
  it.each([['contact@example.org'], ['a@b']])('accepts %j', (value) => {
    expect(isBareAddress(value)).toBe(true);
  });

  it.each([[''], ['contact.example.org'], ['a@b@c'], ['a b@c'], ['Name <a@b>'], ['"a"@b'], ['a@b,c'], [null], [7]])(
    'refuses %j',
    (value) => {
      expect(isBareAddress(value)).toBe(false);
    }
  );
});

describe('parseBareOrigin', () => {
  it.each([
    ['https://vaa.example', 'https://vaa.example'],
    ['http://localhost:5173/', 'http://localhost:5173']
  ])('reads the origin of %j', (value, origin) => {
    expect(parseBareOrigin(value)?.origin).toBe(origin);
  });

  it.each([
    [''],
    ['vaa.example'],
    ['ftp://vaa.example'],
    ['https://user@vaa.example'],
    ['https://vaa.example/app'],
    ['https://vaa.example/?a=b'],
    ['https://vaa.example/#a']
  ])('answers null for %j', (value) => {
    expect(parseBareOrigin(value)).toBeNull();
  });
});

describe('bearerToken', () => {
  it('reads the token of a bearer header, whatever the case of the scheme', () => {
    expect(bearerToken('Bearer abc.def.ghi')).toBe('abc.def.ghi');
    expect(bearerToken('bearer abc.def.ghi')).toBe('abc.def.ghi');
  });

  it.each([[null], [undefined], [''], ['Bearer'], ['Bearer '], ['Basic abc'], ['abc.def.ghi'], ['Bearer a b']])(
    'reads no token from %j',
    (header) => {
      expect(bearerToken(header)).toBeNull();
    }
  );
});

describe('isProgramToken', () => {
  function token(claims: unknown) {
    return `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;
  }

  it('tells a program’s token from one of a user’s own sign-in', () => {
    // The non-ASCII name makes the payload use the URL-safe alphabet.
    expect(isProgramToken(token({ sub: 'u', name: 'ÿþ?~ÿ', client_id: 'c-1' }))).toBe(true);
    expect(isProgramToken(token({ sub: 'u' }))).toBe(false);
  });

  it.each([[''], ['abc'], ['a.b.c'], [token(null)]])('is false for %j', (value) => {
    expect(isProgramToken(value)).toBe(false);
  });
});
