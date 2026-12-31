import { DataRoot, QUESTION_TYPE } from '@openvaa/data';
import { describe, expect, it } from 'vitest';
import { choicesLayout } from './choicesLayout';
import type { AnyQuestionVariant } from '@openvaa/data';

function questionOf(
  type: 'Boolean' | 'SingleChoiceOrdinal' | 'SingleChoiceCategorical' | 'MultipleChoiceCategorical',
  { count = 3, vertical }: { count?: number; vertical?: boolean } = {}
): AnyQuestionVariant {
  const root = new DataRoot();
  const choices = Array.from({ length: count }, (_, i) => ({ id: `${i}`, label: `${i}`, normalizableValue: i }));
  const base = { id: 'q', name: 'Q', categoryId: 'c', customData: { vertical } };
  root.provideQuestionData({
    categories: [{ id: 'c', name: 'C', type: 'opinion' }],
    questions: [
      type === 'Boolean'
        ? { ...base, type: QUESTION_TYPE.Boolean }
        : type === 'SingleChoiceOrdinal'
          ? { ...base, type: QUESTION_TYPE.SingleChoiceOrdinal, choices }
          : { ...base, type: QUESTION_TYPE[type], choices: choices.map(({ id, label }) => ({ id, label })) }
    ]
  });
  return root.getQuestion('q');
}

describe('choicesLayout', () => {
  it('puts up to five ordered choices, or yes and no, side by side', () => {
    expect(choicesLayout(questionOf('SingleChoiceOrdinal', { count: 5 }))).toBe('horizontal');
    expect(choicesLayout(questionOf('Boolean'))).toBe('horizontal');
  });

  it('makes more ordered choices responsive', () => {
    expect(choicesLayout(questionOf('SingleChoiceOrdinal', { count: 6 }))).toBe('responsive');
  });

  it('lists categorical choices, however few', () => {
    expect(choicesLayout(questionOf('SingleChoiceCategorical'))).toBe('vertical');
    expect(choicesLayout(questionOf('MultipleChoiceCategorical'))).toBe('vertical');
  });

  it('lists the choices where the custom data asks for it', () => {
    expect(choicesLayout(questionOf('SingleChoiceOrdinal', { vertical: true }))).toBe('vertical');
    expect(choicesLayout(questionOf('Boolean', { vertical: true }))).toBe('vertical');
  });
});
