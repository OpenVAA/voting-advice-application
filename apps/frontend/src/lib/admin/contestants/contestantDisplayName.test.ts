import { describe, expect, test } from 'vitest';
import { contestantDisplayName, contestantRowName } from './contestantDisplayName';

const NO_NAME = 'No name';

describe('contestantDisplayName', () => {
  test('a candidate is named by the first and last name, whichever have text', () => {
    expect(contestantDisplayName('candidate', { firstName: 'Alpha', lastName: 'Listed' }, 'en', NO_NAME)).toBe(
      'Alpha Listed'
    );
    expect(contestantDisplayName('candidate', { firstName: ' ', lastName: 'Listed' }, 'en', NO_NAME)).toBe('Listed');
  });

  test('a candidate without names is given the text for no name', () => {
    expect(contestantDisplayName('candidate', { firstName: '', lastName: null }, 'en', NO_NAME)).toBe(NO_NAME);
  });

  test('an organization is named in the locale, or in another locale when it has no name in this one', () => {
    expect(contestantDisplayName('organization', { name: { fi: 'Puolue', en: 'Party' } }, 'en', NO_NAME)).toBe('Party');
    expect(contestantDisplayName('organization', { name: { fi: 'Puolue', en: '' } }, 'en', NO_NAME)).toBe('Puolue');
  });

  test('an organization without a name is named by its short name', () => {
    expect(contestantDisplayName('organization', { name: null, shortName: { en: 'TP' } }, 'en', NO_NAME)).toBe('TP');
  });

  test('an organization with neither a name nor a short name is given the text for no name', () => {
    expect(contestantDisplayName('organization', { name: null, shortName: null }, 'en', NO_NAME)).toBe(NO_NAME);
    expect(contestantDisplayName('organization', { name: { en: '  ' } }, 'en', NO_NAME)).toBe(NO_NAME);
  });
});

describe('contestantRowName', () => {
  test('names a row by the names of its type', () => {
    const row = { first_name: 'Alpha', last_name: 'Listed', name: { en: 'Party' }, short_name: null };
    expect(contestantRowName('candidate', row, 'en', NO_NAME)).toBe('Alpha Listed');
    expect(contestantRowName('organization', row, 'en', NO_NAME)).toBe('Party');
  });
});
