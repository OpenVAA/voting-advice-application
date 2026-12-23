import { describe, expect, test } from 'vitest';
import { formatAllianceName, formatInitials } from '../utils/format';
import type { Alliance, Candidate } from '../internal';

describe('formatInitials', () => {
  test('Should return "JDS" when the candidate\'s name is "John Doe Smith"', () => {
    const candidate = { firstName: 'John', lastName: 'Doe Smith' };
    const result = formatInitials({ object: candidate as Candidate });
    expect(result).toBe('JDS');
  });
});

describe('formatAllianceName', () => {
  test('Should join the names with the locale’s list conjunction', () => {
    expect(formatAllianceName({ object: alliance('A', 'B', 'C'), locale: 'fi' })).toBe('A, B ja C');
    expect(formatAllianceName({ object: alliance('A', 'B'), locale: 'en-US' })).toBe('A & B');
  });

  test('Should default to DEFAULT_LOCALE', () => {
    expect(formatAllianceName({ object: alliance('A', 'B') })).toBe(
      formatAllianceName({ object: alliance('A', 'B'), locale: 'en-US' })
    );
  });

  test('Should return a single name as is and an em dash for none', () => {
    expect(formatAllianceName({ object: alliance('A', ''), locale: 'fi' })).toBe('A');
    expect(formatAllianceName({ object: alliance(), locale: 'fi' })).toBe('—');
  });
});

function alliance(...names: Array<string>): Alliance {
  return { organizations: names.map((name) => ({ name })) } as unknown as Alliance;
}
