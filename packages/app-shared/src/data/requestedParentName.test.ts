import { describe, expect, test } from 'vitest';
import { requestedParentName } from './requestedParentName';

describe('requestedParentName', () => {
  test('returns the requested name, trimmed', () => {
    expect(requestedParentName({ requestedParentOrganization: '  Uusi puolue ' })).toBe('Uusi puolue');
  });

  test('returns an empty string when the custom data holds no name', () => {
    expect(requestedParentName({})).toBe('');
    expect(requestedParentName({ unconfirmed: true })).toBe('');
    expect(requestedParentName({ requestedParentOrganization: 42 })).toBe('');
  });

  test('returns an empty string when the custom data is not a plain object', () => {
    expect(requestedParentName(null)).toBe('');
    expect(requestedParentName(undefined)).toBe('');
    expect(requestedParentName('Puolue')).toBe('');
    expect(requestedParentName(['Puolue'])).toBe('');
  });
});
