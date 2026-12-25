import { describe, expect, it } from 'vitest';
import { normalizeDates, textKey } from './normalize';

const YEAR = 2026;

describe('normalizeDates', () => {
  it.each([
    '15.1.1990',
    '15.01.1990',
    '15/1/1990',
    '15-01-90',
    '1990-01-15',
    '1990/1/15',
    '19900115',
    '15011990',
    '150190',
    '1990-01-15T00:00:00.000Z',
    ' 15. 1. 1990 '
  ])('reads %s', (text) => {
    expect(normalizeDates([text], YEAR)).toEqual(['1990-01-15']);
  });

  it('reads a date whose leading zero a spreadsheet dropped', () => {
    expect(normalizeDates(['5011990'], YEAR)).toEqual(['1990-01-05']);
  });

  it('reads a whole column month first when one of its dates can be read no other way', () => {
    expect(normalizeDates(['1/5/1990', '1/25/1990', ''], YEAR)).toEqual(['1990-01-05', '1990-01-25', undefined]);
  });

  it.each(['', '31.2.1990', 'unknown', '150190-999X', '12', '1.2.3.4'])('answers nothing for %j', (text) => {
    expect(normalizeDates([text], YEAR)).toEqual([undefined]);
  });

  it('takes two digits as the latest year that makes nobody under ten', () => {
    expect(normalizeDates(['1.1.05', '1.1.30'], YEAR)).toEqual(['2005-01-01', '1930-01-01']);
  });
});

describe('textKey', () => {
  it('makes notations of a text equal', () => {
    expect(new Set(['Äijälä, Anna-Liisa', 'ÄIJÄLÄ  ANNA LIISA', 'Äijälä Anna–Liisa'].map(textKey))).toEqual(
      new Set(['aijala anna liisa'])
    );
    expect(textKey("Søren O'Brien")).toBe('soren obrien');
  });
});
