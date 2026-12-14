import type { MultipleChoiceQuestionData, QUESTION_TYPE } from '../../../internal';

/**
 * The data of a `PreferenceOrderQuestion`, whose answer ranks some or all of its choices in order of preference. When neither `minSelections` nor `maxSelections` is set, a valid answer ranks every choice.
 */
export type PreferenceOrderQuestionData = Omit<
  MultipleChoiceQuestionData<typeof QUESTION_TYPE.PreferenceOrder, undefined>,
  'allowDuplicates' | 'ordered'
>;
