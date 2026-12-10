import type { MultipleChoiceQuestionData, QUESTION_TYPE } from '../../../internal';

/**
 * The data of a `PreferenceOrderQuestion`, whose answer ranks some or all of its choices in order of preference.
 */
export interface PreferenceOrderQuestionData extends MultipleChoiceQuestionData<
  typeof QUESTION_TYPE.PreferenceOrder,
  undefined
> {
  // From HasId
  // - id: Id;
  //
  // From DataObjectData
  // - color?: Colors | null;
  // - image?: Image | null;
  // - name?: string;
  // - shortName?: string;
  // - info?: string;
  // - order?: number;
  // - customData?: object;
  // - subtype?: string;
  // - isGenerated?: boolean;
  //
  // From QuestionAndCategoryBaseData
  // - info?: string;
  // - electionIds?: FilterValue<Id>;
  // - electionRounds?: FilterValue<number>;
  // - constituencyIds?: FilterValue<Id>;
  // - entityType?: FilterValue<EntityType>;
  //
  // From QuestionData<TType>
  // - type: TType;
  // - name: string;
  // - categoryId: Id;
  //
  // From ChoiceQuestionData<TType, TValue>
  // - choices: Array<Choice<TValue>>;
  //
  // From MultipleChoiceQuestionData<TType, TValue>
  // - allowDuplicates?: boolean | null;
  // - ordered?: boolean | null;

  /**
   * The least number of choices a valid answer ranks. When neither `min` nor `max` is set, a valid answer ranks every choice.
   */
  min?: number | null;
  /**
   * The most number of choices a valid answer ranks. When neither `min` nor `max` is set, a valid answer ranks every choice.
   */
  max?: number | null;
}
