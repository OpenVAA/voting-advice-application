import { expect, it } from 'vitest';
import { answerCountsText } from './semanticText';
import type { t as TranslateMessage } from '#lib/i18n/wrapper.ts';

const t = ((key: string, params?: object) =>
  `${key.split('.').at(-1)}${params ? JSON.stringify(params) : ''}`) as typeof TranslateMessage;

it('answerCountsText tells candidates from parties for one question and sums the answers of several', () => {
  const counts = { candidates: 3, organizations: 2 };
  expect(answerCountsText(counts, t)).toBe('counts{"candidates":3,"parties":2}');
  expect(answerCountsText(null, t)).toBe('countsUnknown');
  expect(answerCountsText(counts, t, 4)).toBe('sharedCounts{"questions":4,"total":5}');
  expect(answerCountsText(null, t, 4)).toBe('sharedCountsUnknown{"questions":4}');
});
