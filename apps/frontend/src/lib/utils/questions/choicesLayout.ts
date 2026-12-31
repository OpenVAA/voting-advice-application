import { getCustomData } from '@openvaa/app-shared';
import { isObjectType, OBJECT_TYPE } from '@openvaa/data';
import type { AnyQuestionVariant } from '@openvaa/data';

/**
 * How the choices of a question are laid out: side by side, in a list, or `'responsive'`: side by side where there is room for them and in a list elsewhere.
 */
export type ChoicesLayout = 'horizontal' | 'vertical' | 'responsive';

/**
 * Get the default layout of the choices of a question. Those of a categorical question, and of one whose custom data has `vertical`, are a list, and the others are side by side, as long as they are few enough for a phone.
 * @param question - A question answered by picking from choices
 */
export function choicesLayout(question: AnyQuestionVariant): ChoicesLayout {
  if (
    isObjectType(question, OBJECT_TYPE.SingleChoiceCategoricalQuestion) ||
    isObjectType(question, OBJECT_TYPE.MultipleChoiceCategoricalQuestion) ||
    getCustomData(question).vertical
  )
    return 'vertical';
  // A yes-no question has no choices of its own.
  const numChoices = 'choices' in question ? question.choices.length : 0;
  return numChoices <= MAX_CHOICES_IN_PHONE_ROW ? 'horizontal' : 'responsive';
}

/** The most choices a phone has room for side by side. */
const MAX_CHOICES_IN_PHONE_ROW = 5;
