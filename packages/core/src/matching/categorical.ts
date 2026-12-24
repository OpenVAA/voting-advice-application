import { COORDINATE } from './distance';
import { MISSING_VALUE } from './missingValue';
import type { Id } from '../id/id.type';
import type { CoordinateOrMissing } from './distance.type';
import type { MissingValue } from './missingValue.type';

/**
 * Encode an answer to a categorical single-choice question, whose choices cannot be ordered: for example, if the question and answering choices are "Favourite color?" and red, blue or green, the matching distance between "red" and "blue" is the same as between "red" and "green".
 * The question is treated as a combination of `n` binary choices or dimensions, where `n` is the number of choices, unless `n` is 2, in which case a single dimension suffices. The chosen choice gets `COORDINATE.Max` and every other choice `COORDINATE.Min`; for two choices the first gives `COORDINATE.Min` and the second `COORDINATE.Max`.
 * Because of this, categorical questions only **yield distances of `[0, 2/n]`**, i.e., for the favourite color example, the match score can only be 100% in case of agreement or ~33% for disagreement. For binary questions, the range is 0–100%.
 * This behaviour is semantically motivated by the treatment of the questions as binary choices. In the example, A answering "red" and B "blue" maps to:
 * - Red is favoured?:   A yes, B no  => disagree
 * - Blue is favoured?:  A no,  B yes => disagree
 * - Green is favoured?: A no,  B no  => agree
 *
 * Thus, the respondents disagree on two counts but agree on one. Had they given the same answer, agreement would be perfect regardless of the number of choices.
 * If such limited disagreement is not what you want, it can be partially remedied by increasing the question weight to `n/2`. This corrects its weighting relative to other questions, but it does not yield full disagreement when looking at the question in isolation, because the matching algorithm normalises the distance using the maximum possible distance after computing it.
 * @param choiceIds - The ids of the question's choices in their order on the question
 * @param value - The id of the chosen choice, or `MISSING_VALUE`
 * @returns A single coordinate for two choices, otherwise an array of `categoricalDimensions(choiceIds.length)` coordinates. A missing value gives all-missing coordinates.
 * @throws If `value` is not among `choiceIds`
 */
export function normalizeCategorical({
  choiceIds,
  value
}: {
  choiceIds: ReadonlyArray<Id>;
  value: Id | MissingValue;
}): CoordinateOrMissing | Array<CoordinateOrMissing> {
  const isPair = choiceIds.length === 2;
  if (value === MISSING_VALUE) return isPair ? MISSING_VALUE : choiceIds.map(() => MISSING_VALUE);
  const index = choiceIds.indexOf(value);
  if (index === -1) throw new Error(`Choice with id ${value} not found in question.`);
  if (isPair) return index === 0 ? COORDINATE.Min : COORDINATE.Max;
  return choiceIds.map((_, i) => (i === index ? COORDINATE.Max : COORDINATE.Min));
}

/**
 * The number of matching dimensions a categorical question with `choiceCount` choices occupies: one per choice, except a single dimension for two choices.
 * @param choiceCount - The number of the question's choices
 * @returns 1 for two choices, otherwise `choiceCount`
 */
export function categoricalDimensions(choiceCount: number): number {
  return choiceCount === 2 ? 1 : choiceCount;
}
