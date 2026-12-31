import { DataRoot, QUESTION_TYPE } from '@openvaa/data';
import { describe, expect, it } from 'vitest';
import { sharedScale } from './sharedScale';
import type { AnyQuestionVariant } from '@openvaa/data';

type Spec = { type?: 'boolean' | 'categorical'; labels?: Array<string>; vertical?: boolean };

const AGREE = ['Disagree', 'Neutral', 'Agree'];

function questionsOf(specs: Array<Spec>): Array<AnyQuestionVariant> {
  const root = new DataRoot();
  root.provideQuestionData({
    categories: [{ id: 'c', name: 'C', type: 'opinion' }],
    questions: specs.map(({ type, labels = AGREE, vertical }, i) => {
      const base = { id: `q${i}`, name: `Q${i}`, categoryId: 'c', customData: { vertical } };
      if (type === 'boolean') return { ...base, type: QUESTION_TYPE.Boolean };
      const choices = labels.map((label, j) => ({ id: `${j}`, label, normalizableValue: j }));
      return type === 'categorical'
        ? {
            ...base,
            type: QUESTION_TYPE.SingleChoiceCategorical,
            choices: choices.map(({ id, label }) => ({ id, label }))
          }
        : { ...base, type: QUESTION_TYPE.SingleChoiceOrdinal, choices };
    })
  });
  return specs.map((_, i) => root.getQuestion(`q${i}`));
}

function shared(specs: Array<Spec>) {
  const scale = sharedScale(questionsOf(specs), ['No', 'Yes']);
  return scale && { names: scale.names, ids: [...scale.questionIds] };
}

describe('sharedScale', () => {
  it('gives the scale half of the questions use', () => {
    expect(shared([{}, { type: 'categorical' }, {}, { type: 'categorical' }])).toEqual({
      names: AGREE,
      ids: ['q0', 'q2']
    });
  });

  it('gives none below half', () => {
    expect(shared([{}, { type: 'categorical' }, { type: 'categorical' }])).toBeUndefined();
  });

  it('compares the names and not the types', () => {
    expect(shared([{ type: 'boolean' }, { labels: ['No', 'Yes'] }, {}])).toEqual({
      names: ['No', 'Yes'],
      ids: ['q0', 'q1']
    });
    expect(shared([{}, { labels: ['Bad', 'Neutral', 'Good'] }, { type: 'categorical' }])).toBeUndefined();
  });

  it('leaves out the scales that are not side by side on every screen', () => {
    expect(shared([{ vertical: true }])).toBeUndefined();
    expect(shared([{ labels: ['1', '2', '3', '4', '5', '6'] }])).toBeUndefined();
  });

  it('gives none for no questions', () => {
    expect(shared([])).toBeUndefined();
  });
});
