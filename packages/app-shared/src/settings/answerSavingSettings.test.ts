/**
 * When saved answers expire: a number of days after the last election date or the last change, and after the last change when there is no day of expiry to come.
 */

import { describe, expect, it } from 'vitest';
import { answerExpiry, FALLBACK_EXPIRY_DAYS, isAnswerExpired } from './answerSavingSettings';
import type { DynamicSettings } from './dynamicSettings.type';

const DEFAULTS: DynamicSettings['answerSaving'] = {
  prompt: 'beforeQuestions',
  saveByDefault: false,
  expireFrom: 'lastElection',
  expireAfterDays: 7
};
const DATES = ['2027-04-18', '2027-06-01', '2027-01-31'];
const FALLBACK = { type: 'afterDays', days: FALLBACK_EXPIRY_DAYS };

function at(year: number, month: number, day: number, hour = 0): number {
  return new Date(year, month - 1, day, hour).getTime();
}

describe('answerExpiry', () => {
  it('is on the day so many days after the last of the election dates', () => {
    expect(answerExpiry({ settings: DEFAULTS, electionDates: DATES, now: at(2027, 4, 1) })).toEqual({
      type: 'onDate',
      date: new Date(2027, 5, 8)
    });
  });

  it.each([
    ['no election has a date', [], at(2027, 4, 1)],
    ['the day of expiry has come', DATES, at(2027, 6, 8)]
  ])('counts from the last change when %s', (_, electionDates, now) => {
    expect(answerExpiry({ settings: DEFAULTS, electionDates, now })).toEqual(FALLBACK);
  });

  it('counts from the last change when the setting says so', () => {
    const settings = { ...DEFAULTS, expireFrom: 'lastChange' as const, expireAfterDays: 14 };
    expect(answerExpiry({ settings, electionDates: DATES, now: at(2027, 4, 1) })).toEqual({
      type: 'afterDays',
      days: 14
    });
  });

  it.each(['lastElection', 'lastChange'] as const)('is never with 0 days from %s', (expireFrom) => {
    const settings = { ...DEFAULTS, expireFrom, expireAfterDays: 0 };
    expect(answerExpiry({ settings, electionDates: DATES, now: at(2027, 4, 1) })).toEqual({ type: 'never' });
    expect(isAnswerExpired({ settings, electionDates: DATES, changedAt: at(2020, 1, 1), now: at(2027, 7, 1) })).toBe(
      false
    );
  });
});

describe('isAnswerExpired', () => {
  it.each([
    ['long before the election, the day before', at(2026, 1, 1), at(2027, 6, 7, 23), false],
    ['long before the election, on the day', at(2026, 1, 1), at(2027, 6, 8), true],
    ['the evening before the day, on the day', at(2027, 6, 7, 23), at(2027, 6, 8), true],
    ['after the day, a week later', at(2027, 6, 10), at(2027, 6, 17), false],
    ['after the day, 31 days later', at(2027, 6, 10), at(2027, 7, 11), true]
  ])('for answers changed %s: %s to %s is %s', (_, changedAt, now, due) => {
    expect(isAnswerExpired({ settings: DEFAULTS, electionDates: DATES, changedAt, now })).toBe(due);
  });
});
