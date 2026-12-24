/**
 * perm-question-weights minimal-data template: the E2E dataset of the voter's question weights.
 *
 * Topology: `buildMinimal`'s default shape with 2 candidates and 2 opinion (Likert-5) questions in one category, in 1 election, 1 CG with 1 CO, and 2 organisations.
 *
 * Both candidates give both questions the helper's default answer, the neutral `3`. The spec's expected scores depend on that and on the number of questions: a voter who answers `3` and `5` is at distance 0 and one half, so the match is 75 % at equal weights, 67 % with the second question at 2× and 83 % with it at 0.5×.
 *
 * Settings: the minimal ones, so weights are off until the spec turns them on.
 *
 * Prefix discipline: `externalIdPrefix: 'e2e-perm-weights-'`.
 */

import { buildMinimal } from '../../_helpers/buildMinimal';
import type { Template } from '../../../template/types';

/**
 * The external-id prefix of the dataset.
 */
export const PERM_QUESTION_WEIGHTS_PREFIX = 'e2e-perm-weights-';

export const permQuestionWeightsTemplate: Template = buildMinimal({
  externalIdPrefix: PERM_QUESTION_WEIGHTS_PREFIX,
  candidates: 2,
  opinionQuestions: 2
});

export default permQuestionWeightsTemplate;
