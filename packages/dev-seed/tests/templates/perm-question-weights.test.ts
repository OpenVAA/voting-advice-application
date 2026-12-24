/**
 * `perm-question-weights` template contract: the shape the spec's expected scores depend on, which is two Likert-5 questions in one category and two candidates who give both the neutral answer, with weights off.
 *
 * contract: pure shape assertions plus the shared settings schema. No Supabase imports.
 */

import { StoredSettingsSchema } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { fixedRows, settingsRow } from './fixedRows';
import {
  PERM_QUESTION_WEIGHTS_PREFIX,
  permQuestionWeightsTemplate
} from '../../src/templates/e2e/perm/perm-question-weights';

describe('perm-question-weights', () => {
  it('asks two five-point questions in one category', () => {
    const questions = fixedRows(permQuestionWeightsTemplate, 'questions');
    expect(questions).toHaveLength(2);
    for (const question of questions) {
      expect(question.type).toBe('singleChoiceOrdinal');
      expect(question.choices).toHaveLength(5);
    }
    expect(new Set(questions.map(({ category }) => JSON.stringify(category))).size).toBe(1);
  });

  it('gives both candidates the neutral answer to both questions', () => {
    const candidates = fixedRows(permQuestionWeightsTemplate, 'candidates');
    expect(candidates).toHaveLength(2);
    for (const candidate of candidates) {
      expect(candidate.answersByExternalId).toEqual({
        [`${PERM_QUESTION_WEIGHTS_PREFIX}qu-opin-l5-1`]: { value: '3' },
        [`${PERM_QUESTION_WEIGHTS_PREFIX}qu-opin-l5-2`]: { value: '3' }
      });
    }
  });

  it('leaves weights and the advance setting at their defaults, in settings the stored schema accepts', () => {
    const result = StoredSettingsSchema.safeParse(settingsRow(permQuestionWeightsTemplate).settings);
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    expect(result.data?.matching?.questionWeights).toBeUndefined();
    expect(result.data?.questions?.autoAdvance).toBeUndefined();
  });
});
