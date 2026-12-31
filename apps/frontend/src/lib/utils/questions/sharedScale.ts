import { isBooleanQuestion, isSingleChoiceQuestion, QUESTION_TYPE } from '@openvaa/data';
import { choicesLayout } from './choicesLayout';
import type { Id } from '@openvaa/core';
import type { AnyQuestionVariant } from '@openvaa/data';

/**
 * A scale whose choice names can be shown once for many questions.
 */
export type SharedScale = {
  /** The names of the choices, from the first to the last. */
  names: Array<string>;
  /** The ids of the questions that use the scale. */
  questionIds: ReadonlySet<Id>;
};

/**
 * Get the side-by-side scale that at least half of the questions have in common. Scales are the same when their choices have the same names, whatever the questions' types.
 * @param questions - The questions shown together
 * @param booleanNames - The names of the choices of a yes-no question
 * @returns The scale, or `undefined` if fewer questions share one
 */
export function sharedScale(
  questions: ReadonlyArray<AnyQuestionVariant>,
  booleanNames: [no: string, yes: string]
): SharedScale | undefined {
  const scales = new Map<string, { names: Array<string>; questionIds: Set<Id> }>();
  for (const question of questions) {
    const names = scaleNames(question, booleanNames);
    if (!names) continue;
    const key = JSON.stringify(names);
    const scale = scales.get(key) ?? { names, questionIds: new Set<Id>() };
    scale.questionIds.add(question.id);
    scales.set(key, scale);
  }
  const [common] = [...scales.values()].sort((a, b) => b.questionIds.size - a.questionIds.size);
  return common && common.questionIds.size >= questions.length * MIN_SHARE ? common : undefined;
}

/** The share of the questions that have to use the scale. */
const MIN_SHARE = 0.5;

/** The names of the choices drawn side by side on every screen, or `undefined` for any other question. */
function scaleNames(question: AnyQuestionVariant, booleanNames: [no: string, yes: string]): Array<string> | undefined {
  if (choicesLayout(question) !== 'horizontal') return undefined;
  if (isBooleanQuestion(question)) return booleanNames;
  if (isSingleChoiceQuestion(question) && question.type === QUESTION_TYPE.SingleChoiceOrdinal)
    return question.choices.map(({ label }) => label);
}
