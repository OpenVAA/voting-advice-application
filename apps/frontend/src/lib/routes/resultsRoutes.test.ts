import { describe, expect, it } from 'vitest';
import { entityTypeForPlural, narrowEntityPlural, pluralForEntityType } from './resultsRoutes';

describe('narrowEntityPlural', () => {
  it.each(['candidates', 'organizations', 'alliances'])('admits %s', (plural) => {
    expect(narrowEntityPlural(plural)).toBe(plural);
  });

  it.each([undefined, '', 'candidate', 'parties'])('rejects %s', (raw) => {
    expect(narrowEntityPlural(raw)).toBeUndefined();
  });
});

describe('pluralForEntityType', () => {
  it('maps each list entity type to its plural and anything else to undefined', () => {
    expect(pluralForEntityType('candidate')).toBe('candidates');
    expect(pluralForEntityType('organization')).toBe('organizations');
    expect(pluralForEntityType('alliance')).toBe('alliances');
    expect(pluralForEntityType('faction')).toBeUndefined();
    expect(pluralForEntityType(undefined)).toBeUndefined();
  });
});

describe('entityTypeForPlural', () => {
  it('maps each plural to its entity type and anything else to undefined', () => {
    expect(entityTypeForPlural('candidates')).toBe('candidate');
    expect(entityTypeForPlural('organizations')).toBe('organization');
    expect(entityTypeForPlural('alliances')).toBe('alliance');
    expect(entityTypeForPlural('parties')).toBeUndefined();
    expect(entityTypeForPlural(undefined)).toBeUndefined();
  });
});
