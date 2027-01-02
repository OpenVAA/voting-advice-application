/**
 * The state of the bookmarks page's comparison, over real entities and questions and a fake voter context.
 */

import { DataRoot, QUESTION_TYPE } from '@openvaa/data';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QUESTION_ORDER } from '#lib/utils/questions/index.ts';
import { withFlow } from '#lib/voterFlow/voterFlow.testUtils.svelte.ts';
import type { HasAnswers } from '@openvaa/core';

const root = new DataRoot();
root.provideQuestionData({
  categories: [{ id: 'views', name: 'Views', type: 'opinion' }],
  questions: ['tax', 'war', 'unanswered'].map((id, order) => ({
    id,
    name: id,
    order,
    type: QUESTION_TYPE.Boolean,
    categoryId: 'views'
  }))
});
root.provideEntityData([
  {
    type: 'candidate',
    id: 'bo',
    firstName: 'Bo',
    lastName: 'Beta',
    answers: { tax: { value: true }, war: { value: true } }
  },
  {
    type: 'candidate',
    id: 'ada',
    firstName: 'Ada',
    lastName: 'Alpha',
    answers: { tax: { value: true }, war: { value: false } }
  }
]);

const voter = $state<HasAnswers>({ answers: {} });
const page = $state({ ids: ['bo', 'ada'], isComparing: true });

const context = withFlow({
  locale: 'en',
  appSettings: { matching: { distanceMetric: 'manhattan' } },
  answers: voter,
  getOpinionQuestions: () => root.questions,
  questionWeights: { enabled: false, getWeight: () => 1 }
});
vi.mock('#lib/contexts/voter/index.ts', () => ({ getVoterContext: () => context }));

const { createComparison } = await import('./comparison.svelte');

let cleanup: (() => void) | undefined;
beforeEach(() => {
  voter.answers = {};
  Object.assign(page, { ids: ['bo', 'ada'], isComparing: true });
});
afterEach(() => cleanup?.());

function create() {
  let comparison!: ReturnType<typeof createComparison>;
  cleanup = $effect.root(() => {
    comparison = createComparison({
      bookmarked: () => page.ids.map((id) => root.getEntity('candidate', id)),
      electionId: () => 'e',
      entityType: () => 'candidate',
      isComparing: () => page.isComparing
    });
    // Keeps the state alive between the reads, as the page does.
    $effect(() => void [comparison.questions, comparison.compared]);
  });
  flushSync();
  return {
    comparison,
    questionIds: () => comparison.questions.map(({ id }) => id),
    comparedIds: () => comparison.compared.map((item) => ('id' in item ? item.id : undefined))
  };
}

describe('createComparison', () => {
  it('keeps the order of the questions while an answer is edited', () => {
    voter.answers = { tax: { value: true }, war: { value: true } };
    const { comparison, questionIds } = create();
    expect(questionIds()).toEqual(['tax', 'war']);
    comparison.order = QUESTION_ORDER.Distance;
    comparison.toggleLeftOut('bo');
    flushSync();
    expect(questionIds()).toEqual(['war', 'tax']);

    voter.answers = { tax: { value: false }, war: { value: false } };
    flushSync();
    expect(questionIds()).toEqual(['war', 'tax']);

    // Ordered anew once the order is chosen again
    comparison.order = QUESTION_ORDER.Category;
    flushSync();
    comparison.order = QUESTION_ORDER.Distance;
    flushSync();
    expect(questionIds()).toEqual(['tax', 'war']);
  });

  it('leaves entities out and takes them back, in the order of the columns', () => {
    const { comparison, comparedIds } = create();
    const all = comparedIds();
    expect(new Set(all)).toEqual(new Set(['ada', 'bo']));
    comparison.toggleLeftOut('bo');
    expect(comparedIds()).toEqual(['ada']);
    expect(comparison.comparable).toHaveLength(2);
    comparison.toggleLeftOut('bo');
    expect(comparedIds()).toEqual(all);
  });

  it('offers the order by difference only for several entities, and otherwise goes back to that by category', () => {
    voter.answers = { tax: { value: true } };
    const { comparison } = create();
    comparison.order = QUESTION_ORDER.Difference;
    expect(comparison.order).toBe('difference');
    comparison.toggleLeftOut('bo');
    expect(comparison.orders).toEqual(['category', 'distance']);
    expect(comparison.order).toBe('category');
  });

  it('has no questions while the comparison is out of view', () => {
    page.isComparing = false;
    expect(create().questionIds()).toEqual([]);
  });

  it('is acted on by the Commands only while it is in view', async () => {
    const { commands } = context;
    const { comparison, comparedIds } = create();
    expect(await commands.compareEntity({ nominationId: 'bo', compared: false })).toMatchObject({ type: 'success' });
    expect(comparedIds()).toEqual(['ada']);
    expect(await commands.compareEntity({ nominationId: 'nobody', compared: false })).toMatchObject({
      data: { type: 'unknown' }
    });
    await commands.compareEntity({ nominationId: 'bo', compared: true });
    await commands.orderQuestions({ of: 'comparison', order: 'difference' });
    expect(comparison.order).toBe('difference');

    page.isComparing = false;
    flushSync();
    const gone = { type: 'failure', data: { type: 'notShown' } };
    expect(await commands.compareEntity({ nominationId: 'bo', compared: false })).toMatchObject(gone);
    expect(await commands.orderQuestions({ of: 'comparison', order: 'category' })).toMatchObject(gone);
  });
});
