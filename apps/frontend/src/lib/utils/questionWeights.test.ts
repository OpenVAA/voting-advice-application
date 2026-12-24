import { describe, expect, it, vi } from 'vitest';
import { formatQuestionWeight, questionWeightDescription, questionWeightLabel } from './questionWeights';
import type { LocalizedString } from '@openvaa/app-shared';
import type { I18nContext } from '#lib/contexts/i18n/index.ts';

/** An i18n context whose `t` echoes the key and the weight it gets, and whose `translate` picks the locale's string. */
function context(locale = 'en'): Pick<I18nContext, 'locale' | 't' | 'translate'> {
  return {
    locale,
    t: vi.fn((key: string, params?: Record<string, unknown>) => `${key}|${params?.weight}`) as I18nContext['t'],
    translate: (strings: LocalizedString | string | undefined | null) =>
      typeof strings === 'string' ? strings : (strings?.[locale] ?? '')
  };
}

describe('formatQuestionWeight', () => {
  it('formats with the locale and at most three significant figures', () => {
    expect(formatQuestionWeight(0.5, 'fi')).toBe('0,5');
    expect(formatQuestionWeight(0.5, 'en')).toBe('0.5');
    expect(formatQuestionWeight(1 / 3, 'en')).toBe('0.333');
    expect(formatQuestionWeight(2, 'en')).toBe('2');
    expect(formatQuestionWeight(1234.5, 'en')).toBe('1,230');
  });
});

describe('questionWeightLabel', () => {
  it('is the default label with the formatted weight when no label is configured', () => {
    const ctx = context();
    expect(questionWeightLabel({ weight: 2 }, ctx)).toBe('questions.weights.label|2');
    expect(ctx.t).toHaveBeenCalledWith('questions.weights.label', { weight: '2' });
  });

  it('formats the default label for the locale', () => {
    expect(questionWeightLabel({ weight: 0.5 }, context('fi'))).toBe('questions.weights.label|0,5');
  });

  it('is the configured label translated to the locale', () => {
    expect(questionWeightLabel({ weight: 2, label: { en: 'Double' } }, context())).toBe('Double');
  });

  it('falls back to the default label when the configured one translates to an empty string', () => {
    expect(questionWeightLabel({ weight: 2, label: { fi: 'Tupla' } }, context())).toBe('questions.weights.label|2');
  });
});

describe('questionWeightDescription', () => {
  it('names the formatted weight', () => {
    const ctx = context();
    expect(questionWeightDescription(0.5, ctx)).toBe('questions.weights.description|0.5');
    expect(ctx.t).toHaveBeenCalledWith('questions.weights.description', { weight: '0.5' });
  });
});
