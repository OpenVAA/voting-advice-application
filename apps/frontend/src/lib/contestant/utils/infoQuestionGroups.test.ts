import { describe, expect, it } from 'vitest';
import { infoQuestionGroups } from './infoQuestionGroups';
import type { AnyQuestionVariant, QuestionCategory } from '@openvaa/data';

function category(id: string): QuestionCategory {
  return { id, name: `Category ${id}` } as unknown as QuestionCategory;
}

function question(id: string, of: QuestionCategory): AnyQuestionVariant {
  return { id, category: of } as unknown as AnyQuestionVariant;
}

describe('infoQuestionGroups', () => {
  const a = category('a');
  const b = category('b');

  it('groups the questions in the order of the categories and keeps the order of the questions', () => {
    const b1 = question('b1', b);
    const a1 = question('a1', a);
    const b2 = question('b2', b);
    const groups = infoQuestionGroups({ categories: [a, b], questions: [b1, a1, b2] });
    expect(groups).toEqual([
      { category: a, questions: [a1] },
      { category: b, questions: [b1, b2] }
    ]);
  });

  it('leaves out a category with no question', () => {
    const c = category('c');
    const a1 = question('a1', a);
    expect(infoQuestionGroups({ categories: [a, c], questions: [a1] })).toEqual([{ category: a, questions: [a1] }]);
  });

  it('puts a question whose category is not listed into a trailing group of its own category', () => {
    const x = category('x');
    const a1 = question('a1', a);
    const x1 = question('x1', x);
    const x2 = question('x2', x);
    expect(infoQuestionGroups({ categories: [a], questions: [x1, a1, x2] })).toEqual([
      { category: a, questions: [a1] },
      { category: x, questions: [x1, x2] }
    ]);
  });

  it('returns no group for no question', () => {
    expect(infoQuestionGroups({ categories: [a, b], questions: [] })).toEqual([]);
  });
});
