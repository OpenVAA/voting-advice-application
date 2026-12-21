import { describe, expect, it } from 'vitest';
import { fewNominationsWarningOn, fewNominationTypes, isFewNominations } from './fewNominationsWarning';

describe('isFewNominations', () => {
  it('is true when the count is below the threshold', () => {
    expect(isFewNominations(3, 6)).toBe(true);
  });

  it('is false when the count reaches the threshold', () => {
    expect(isFewNominations(6, 6)).toBe(false);
  });

  it('is false for zero nominations', () => {
    expect(isFewNominations(0, 6)).toBe(false);
  });

  it('is false when no threshold is set', () => {
    expect(isFewNominations(3, undefined)).toBe(false);
  });
});

describe('fewNominationTypes', () => {
  const setting = { thresholds: { candidate: 6, organization: 3 }, showIn: ['results' as const] };

  it('lists the warned types in a fixed order', () => {
    expect(fewNominationTypes({ counts: { organization: 1, candidate: 2 }, setting, place: 'results' })).toEqual([
      'candidate',
      'organization'
    ]);
  });

  it('lists nothing for a place the setting does not show the warning in', () => {
    expect(fewNominationTypes({ counts: { candidate: 2, organization: 1 }, setting, place: 'picker' })).toEqual([]);
  });

  it('warns only for types with a threshold', () => {
    const candidateOnly = { thresholds: { candidate: 6 }, showIn: ['results' as const] };
    expect(
      fewNominationTypes({ counts: { candidate: 7, organization: 1 }, setting: candidateOnly, place: 'results' })
    ).toEqual([]);
    expect(fewNominationTypes({ counts: { candidate: 5 }, setting: candidateOnly, place: 'results' })).toEqual([
      'candidate'
    ]);
  });

  it('never warns for a type missing from the counts', () => {
    expect(fewNominationTypes({ counts: { candidate: 2 }, setting, place: 'results' })).toEqual(['candidate']);
  });
});

describe('fewNominationsWarningOn', () => {
  it('is off with the shipped default, which sets no threshold', () => {
    expect(
      fewNominationsWarningOn({ setting: { thresholds: {}, showIn: ['results', 'picker'] }, place: 'picker' })
    ).toBe(false);
  });

  it('is on when the place is listed and a threshold is set', () => {
    expect(
      fewNominationsWarningOn({
        setting: { thresholds: { organization: 2 }, showIn: ['results', 'picker'] },
        place: 'picker'
      })
    ).toBe(true);
  });

  it('is off when no place is listed', () => {
    expect(fewNominationsWarningOn({ setting: { thresholds: { organization: 2 }, showIn: [] }, place: 'picker' })).toBe(
      false
    );
  });
});
