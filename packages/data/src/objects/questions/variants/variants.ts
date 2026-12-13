import {
  BooleanQuestion,
  DateQuestion,
  ImageQuestion,
  MultipleChoiceCategoricalQuestion,
  MultipleTextQuestion,
  NumberQuestion,
  PreferenceOrderQuestion,
  QUESTION_TYPE,
  SingleChoiceCategoricalQuestion,
  SingleChoiceOrdinalQuestion,
  TextQuestion
} from '../../../internal';
import type { DataRoot, QuestionType } from '../../../internal';

/**
 * Question variants This file contains a utility function for creating question variants as well as type and class mappings for all concrete question types, i.e. those that are not abstract base classes. The type maps are derived from `QUESTION_VARIANT`, so a new variant is registered by adding its constructor there.
 */

/**
 * Create any question variant based on the `type` property of `data`.
 * @param data - Any question variant data.
 * @param root - The `DataRoot` object.
 * @returns A question variant instance.
 */
export function createQuestion<TType extends QuestionType>({
  data,
  root
}: {
  data: QuestionVariantData[TType];
  root: DataRoot;
}): QuestionVariant[TType] {
  const Constructor = QUESTION_VARIANT[data.type as TType] as unknown as new ({
    data,
    root
  }: {
    data: QuestionVariantData[TType];
    root: DataRoot;
  }) => QuestionVariant[TType];
  return new Constructor({ data, root });
}

/**
 * The constructor functions for each concrete question type, i.e., question variant.
 */
export const QUESTION_VARIANT = {
  [QUESTION_TYPE.Text]: TextQuestion,
  [QUESTION_TYPE.Number]: NumberQuestion,
  [QUESTION_TYPE.Boolean]: BooleanQuestion,
  [QUESTION_TYPE.Image]: ImageQuestion,
  [QUESTION_TYPE.Date]: DateQuestion,
  [QUESTION_TYPE.MultipleText]: MultipleTextQuestion,
  [QUESTION_TYPE.SingleChoiceOrdinal]: SingleChoiceOrdinalQuestion,
  [QUESTION_TYPE.SingleChoiceCategorical]: SingleChoiceCategoricalQuestion,
  [QUESTION_TYPE.MultipleChoiceCategorical]: MultipleChoiceCategoricalQuestion,
  [QUESTION_TYPE.PreferenceOrder]: PreferenceOrderQuestion
} as const satisfies Record<QuestionType, unknown>;

/**
 * A map of the concrete question classes by their question type.
 */
export type QuestionVariantConstructor = {
  [KType in QuestionType]: (typeof QUESTION_VARIANT)[KType];
};

/**
 * A map of the concrete question classes by their question type.
 */
export type QuestionVariant = {
  [KType in QuestionType]: InstanceType<QuestionVariantConstructor[KType]>;
};

/**
 * Any concrete question.
 */
export type AnyQuestionVariant = QuestionVariant[keyof QuestionVariant];

/**
 * A map of the concrete question constructors’ data arguments by their question type.
 */
export type QuestionVariantData = {
  [KType in QuestionType]: ConstructorParameters<QuestionVariantConstructor[KType]>[0]['data'];
};

/**
 * Any concrete question constructors’ data argument type.
 */
export type AnyQuestionVariantData = QuestionVariantData[keyof QuestionVariantData];
