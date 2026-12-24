import { describe, expect, it } from 'vitest';
import { shownRangeLabels } from './rangeLabels';

describe('shownRangeLabels', () => {
  it('trims both labels', () => {
    expect(shownRangeLabels({ top: ' Most important ', bottom: 'Least important\n' })).toEqual({
      top: 'Most important',
      bottom: 'Least important'
    });
  });

  it('leaves out a blank or missing label and keeps the other', () => {
    expect(Object.keys(shownRangeLabels({ top: '  ', bottom: 'Least important' }))).toEqual(['bottom']);
    expect(Object.keys(shownRangeLabels({ top: 'Most important' }))).toEqual(['top']);
  });

  it('answers no labels when none are given', () => {
    expect(shownRangeLabels()).toEqual({});
  });
});
