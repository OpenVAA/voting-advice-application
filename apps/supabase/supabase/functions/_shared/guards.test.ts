/**
 * The shared type guards, over the values a request body or a stored record can hold.
 */

import { describe, expect, it } from 'vitest';
import { EMAIL_MAX_LENGTH, isAbsent, isPlainObject, isUuid, MALFORMED, normalizedEmail, optional } from './guards.ts';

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
