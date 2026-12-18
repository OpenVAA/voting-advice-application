import { describe, expect, it } from 'vitest';
import { toQuestionBlocks } from './questionBlocks';
import type { AnyQuestionVariant, QuestionCategory } from '@openvaa/data';
import type { QuestionBlock } from './questionBlocks';

/** A question carrying only the members the lookups read. */
function question(id: string, categoryId: string): AnyQuestionVariant {
  return { id, category: { id: categoryId } } as unknown as AnyQuestionVariant;
}

/** A category carrying only its id, which `getByCategory` reads. */
function category(id: string): QuestionCategory {
  return { id } as unknown as QuestionCategory;
}

describe('toQuestionBlocks', () => {
  const q1 = question('q1', 'c1');
  const q2 = question('q2', 'c1');
  const q3 = question('q3', 'c2');
  const blocks: Array<QuestionBlock> = [[q1, q2], [q3]];

  it('flattens the blocks into the questions in order', () => {
    expect(toQuestionBlocks(blocks).questions).toStrictEqual([q1, q2, q3]);
  });

  it('finds a block by its category', () => {
    const qb = toQuestionBlocks(blocks);
    expect(qb.getByCategory(category('c2'))).toStrictEqual({ block: [q3], index: 1 });
    expect(qb.getByCategory(category('none'))).toBeUndefined();
  });

  it('finds a block by a question in it, with the question’s indices', () => {
    const qb = toQuestionBlocks(blocks);
    expect(qb.getByQuestion(q2)).toStrictEqual({ block: [q1, q2], index: 1, indexInBlock: 1, indexOfBlock: 0 });
    expect(qb.getByQuestion(q3)).toStrictEqual({ block: [q3], index: 2, indexInBlock: 0, indexOfBlock: 1 });
    expect(qb.getByQuestion(question('none', 'c1'))).toBeUndefined();
  });

  it('answers every lookup with nothing for no blocks', () => {
    const qb = toQuestionBlocks([]);
    expect(qb.blocks).toStrictEqual([]);
    expect(qb.questions).toStrictEqual([]);
    expect(qb.getByQuestion(q1)).toBeUndefined();
  });
});
