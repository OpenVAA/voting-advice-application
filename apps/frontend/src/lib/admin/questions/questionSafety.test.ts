import { describe, expect, it } from 'vitest';
import { boundRule, questionSafetyIssues } from './questionSafety';

describe('questionSafetyIssues', () => {
  it('refuses an empty number range on the lower bound', () => {
    expect(questionSafetyIssues({ type: 'number', settings: { min: 3, max: 3 } })).toEqual([
      { code: 'rangeEmpty', key: 'min' }
    ]);
  });

  it('refuses a number range whose lowest is above its highest', () => {
    expect(questionSafetyIssues({ type: 'number', settings: { min: 4, max: 3 } })).toEqual([
      { code: 'minAboveMax', key: 'min' }
    ]);
  });

  it('accepts a number range with one bound or none', () => {
    expect(questionSafetyIssues({ type: 'number', settings: { min: 3 } })).toEqual([]);
    expect(questionSafetyIssues({ type: 'number', settings: {} })).toEqual([]);
  });

  it('refuses lowest above highest for selections and items, but not an equal pair', () => {
    expect(
      questionSafetyIssues({ type: 'multipleChoiceCategorical', settings: { minSelections: 3, maxSelections: 2 } })
    ).toEqual([{ code: 'minAboveMax', key: 'minSelections' }]);
    expect(questionSafetyIssues({ type: 'multipleText', settings: { minItems: 2, maxItems: 2 } })).toEqual([]);
  });

  it('ignores a bound that is not a number', () => {
    expect(questionSafetyIssues({ type: 'number', settings: { min: '4', max: 3 } })).toEqual([]);
  });

  it('refuses a flat ordinal scale', () => {
    const choices = [1, 1, 1].map((value, index) => ({ id: `c${index}`, normalizableValue: value }));
    expect(questionSafetyIssues({ type: 'singleChoiceOrdinal', choices, settings: {} })).toEqual([
      { code: 'scaleFlat' }
    ]);
  });

  it('refuses an ordinal scale that neither rises nor falls throughout', () => {
    const choices = [1, 3, 2].map((value, index) => ({ id: `c${index}`, normalizableValue: value }));
    expect(questionSafetyIssues({ type: 'singleChoiceOrdinal', choices, settings: {} })).toEqual([
      { code: 'scaleNotMonotonic' }
    ]);
  });

  it('refuses a missing ordinal value with its position, and then does not judge the scale', () => {
    const choices = [{ id: 'a', normalizableValue: 1 }, { id: 'b' }, { id: 'c', normalizableValue: 1 }];
    expect(questionSafetyIssues({ type: 'singleChoiceOrdinal', choices, settings: {} })).toEqual([
      { code: 'choiceValueMissing', params: { position: 2 } }
    ]);
  });

  it('treats a non-finite ordinal value as missing', () => {
    const choices = [
      { id: 'a', normalizableValue: Number.NaN },
      { id: 'b', normalizableValue: 2 }
    ];
    expect(questionSafetyIssues({ type: 'singleChoiceOrdinal', choices, settings: {} })).toEqual([
      { code: 'choiceValueMissing', params: { position: 1 } }
    ]);
  });

  it('refuses an ordinal scale in which a value repeats', () => {
    const choices = [
      { id: 'a', normalizableValue: 1 },
      { id: 'b', normalizableValue: 2 },
      { id: 'c', normalizableValue: 2 }
    ];
    expect(questionSafetyIssues({ type: 'singleChoiceOrdinal', choices, settings: {} })).toEqual([
      { code: 'scaleNotMonotonic' }
    ]);
  });

  it('does not ask a categorical question for values', () => {
    const choices = [{ id: 'a' }, { id: 'b' }];
    expect(questionSafetyIssues({ type: 'singleChoiceCategorical', choices, settings: {} })).toEqual([]);
  });

  it('refuses numeric choice ids on a ranking question with their positions', () => {
    const choices = [{ id: 1 }, { id: 'b' }, { id: 3 }];
    expect(questionSafetyIssues({ type: 'preferenceOrder', choices, settings: {} })).toEqual([
      { code: 'rankingIdsNotText', params: { positions: [1, 3] } }
    ]);
  });

  it('accepts numeric choice ids on other types', () => {
    const choices = [{ id: 1 }, { id: 2 }];
    expect(questionSafetyIssues({ type: 'singleChoiceCategorical', choices, settings: {} })).toEqual([]);
  });
});

describe('boundRule', () => {
  it('gives the bound pair of each type that has one', () => {
    expect(boundRule('number', 0)?.lower).toBe('min');
    expect(boundRule('multipleText', 0)?.upper).toBe('maxItems');
    expect(boundRule('preferenceOrder', 4)?.upperRule).toEqual({ whole: true, min: 1, max: 4 });
    expect(boundRule('text', 0)).toBeUndefined();
  });
});
