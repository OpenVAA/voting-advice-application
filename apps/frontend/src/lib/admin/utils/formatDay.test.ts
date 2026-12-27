import { describe, expect, it } from 'vitest';
import { formatDay } from './formatDay';

describe('formatDay', () => {
  it('writes the stored day in the language of the interface', () => {
    expect(formatDay('2027-04-18', 'en')).toBe('Apr 18, 2027');
    expect(formatDay('2027-04-18', 'en', 'long')).toBe('April 18, 2027');
    expect(formatDay('2027-04-18', 'fi', 'long')).toBe('18. huhtikuuta 2027');
  });
});
