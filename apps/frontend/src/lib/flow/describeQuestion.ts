import {
  isChoiceQuestion,
  isMultipleChoiceCategoricalQuestion,
  isNumberQuestion,
  isPreferenceOrderQuestion
} from '@openvaa/data';
import type { Id } from '@openvaa/core';
import type { AnyQuestionVariant } from '@openvaa/data';

/** A question as a program reads it: what is asked, and what an answer to it can be. */
export type DescribedQuestion = {
  id: Id;
  text: string;
  type: string;
  category: string;
  choices?: Array<{ id: Id; label: string }>;
  /** For an answer of several choices: the least and the most it may hold. */
  choose?: { min: number; max: number };
  /** For a number: the range, where the question sets one. */
  range?: { min: number | null; max: number | null };
};

export function describeQuestion(question: AnyQuestionVariant): DescribedQuestion {
  const { id, text, type, category } = question;
  return {
    id,
    text,
    type,
    category: category.name,
    ...(isChoiceQuestion(question) && { choices: question.choices.map(({ id, label }) => ({ id, label })) }),
    ...((isMultipleChoiceCategoricalQuestion(question) || isPreferenceOrderQuestion(question)) && {
      // An answer holds one choice at the least: none at all is no answer.
      choose: { min: Math.max(1, question.effectiveMinSelections), max: question.effectiveMaxSelections }
    }),
    ...(isNumberQuestion(question) && { range: { min: question.min, max: question.max } })
  };
}
