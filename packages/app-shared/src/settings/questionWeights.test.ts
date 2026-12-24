import { describe, expect, it } from 'vitest';
import {
  DEFAULT_QUESTION_WEIGHT,
  getQuestionWeightOptions,
  QUESTION_WEIGHT_PRESETS,
  QuestionWeightsSettingSchema,
  resolveAutoAdvance
} from './questionWeights';

describe('getQuestionWeightOptions', () => {
  it('returns no options for `none`', () => {
    expect(getQuestionWeightOptions('none')).toEqual([]);
  });

  it('returns the preset options for a preset name', () => {
    expect(getQuestionWeightOptions('half-normal-double').map((o) => o.weight)).toEqual([0.5, 1, 2]);
    expect(getQuestionWeightOptions('normal-double').map((o) => o.weight)).toEqual([1, 2]);
  });

  it('returns a custom list as given', () => {
    const custom = [{ weight: 1, label: { en: 'Normal' } }, { weight: 3 }];
    expect(getQuestionWeightOptions(custom)).toEqual(custom);
  });

  it('gives every preset exactly one default option', () => {
    for (const options of Object.values(QUESTION_WEIGHT_PRESETS))
      expect(options.filter((o) => o.weight === DEFAULT_QUESTION_WEIGHT)).toHaveLength(1);
  });
});

describe('resolveAutoAdvance', () => {
  it('is on when weights are off and off when they are on, unless set', () => {
    expect(resolveAutoAdvance({ questionWeights: 'none' })).toBe(true);
    expect(resolveAutoAdvance({ questionWeights: 'half-normal-double' })).toBe(false);
    expect(resolveAutoAdvance({ questionWeights: [{ weight: 1 }, { weight: 2 }] })).toBe(false);
  });

  it('returns an explicit value whatever the weights', () => {
    expect(resolveAutoAdvance({ autoAdvance: true, questionWeights: 'half-normal-double' })).toBe(true);
    expect(resolveAutoAdvance({ autoAdvance: false, questionWeights: 'none' })).toBe(false);
  });
});

describe('QuestionWeightsSettingSchema', () => {
  it.each([
    ['none', 'none'],
    ['the half-normal-double preset', 'half-normal-double'],
    ['the normal-double preset', 'normal-double'],
    ['a custom list with and without labels', [{ weight: 0.5 }, { weight: 1, label: { en: 'Normal' } }, { weight: 3 }]]
  ])('accepts %s', (_case, value) => {
    const result = QuestionWeightsSettingSchema.safeParse(value);
    expect(result.success === false ? result.error.issues : result.data).toEqual(value);
  });

  it.each([
    ['a list with no weight-1 option', [{ weight: 0.5 }, { weight: 2 }]],
    ['a list with two weight-1 options', [{ weight: 1 }, { weight: 1 }]],
    ['a weight of 0', [{ weight: 0 }, { weight: 1 }]],
    ['a negative weight', [{ weight: -1 }, { weight: 1 }]],
    ['a non-finite weight', [{ weight: Infinity }, { weight: 1 }]],
    ['a single option', [{ weight: 1 }]],
    ['duplicate weights', [{ weight: 1 }, { weight: 2 }, { weight: 2 }]],
    ['an unknown option key', [{ weight: 1, colour: 'red' }, { weight: 2 }]],
    ['an unknown preset', 'double']
  ])('rejects %s', (_case, value) => {
    expect(QuestionWeightsSettingSchema.safeParse(value).success).toBe(false);
  });
});
