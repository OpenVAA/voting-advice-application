/**
 * The steadiness of `questionOrdering`, over real questions and entities: new arrays of the same ones move no question.
 */

import { DataRoot, QUESTION_TYPE } from '@openvaa/data';
import { DISTANCE_METRIC } from '@openvaa/matching';
import { flushSync } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { QUESTION_ORDER } from './orderQuestions';
import { questionOrdering } from './questionOrdering.svelte';
import type { HasAnswers, Id } from '@openvaa/core';
import type { AnyEntityVariant, AnyQuestionVariant } from '@openvaa/data';
import type { QuestionOrdering } from './questionOrdering.svelte';

const root = new DataRoot();
root.provideQuestionData({
  categories: [{ id: 'views', name: 'Views', type: 'opinion' }],
  questions: ['tax', 'war'].map((id, order) => ({
    id,
    name: id,
    order,
    type: QUESTION_TYPE.Boolean,
    categoryId: 'views'
  }))
});
root.provideEntityData(
  ['ada', 'bo'].map((id) => ({
    type: 'candidate',
    id,
    firstName: id,
    lastName: id,
    answers: { tax: { value: true }, war: { value: false } }
  }))
);

let cleanup: (() => void) | undefined;
afterEach(() => cleanup?.());

describe('questionOrdering', () => {
  it('keeps the order for new arrays of the same questions and entities, and works it out anew for another entity', () => {
    let questions = $state.raw<Array<AnyQuestionVariant>>(root.questions);
    let entities = $state.raw<Array<AnyEntityVariant>>([root.getEntity('candidate', 'ada')]);
    let voter = $state.raw<HasAnswers>({ answers: { tax: { value: true }, war: { value: true } } });
    let ordering!: QuestionOrdering;
    cleanup = $effect.root(() => {
      ordering = questionOrdering({
        picked: () => QUESTION_ORDER.Distance,
        questions: () => questions,
        entities: () => entities,
        voter: () => voter,
        questionWeights: () => undefined,
        distanceMetric: () => DISTANCE_METRIC.Manhattan
      });
      // Keeps the order alive between the reads, as a component does.
      $effect(() => void ordering.questions);
    });
    flushSync();
    function ids(): Array<Id> {
      return ordering.questions.map(({ id }) => id);
    }
    expect(ids()).toEqual(['war', 'tax']);

    questions = [...root.questions];
    entities = [root.getEntity('candidate', 'ada')];
    voter = { answers: { tax: { value: false }, war: { value: false } } };
    flushSync();
    expect(ids()).toEqual(['war', 'tax']);

    entities = [root.getEntity('candidate', 'bo')];
    flushSync();
    expect(ids()).toEqual(['tax', 'war']);
  });
});
