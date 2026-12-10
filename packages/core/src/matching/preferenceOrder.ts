import { COORDINATE } from './distance';
import { MISSING_VALUE } from './missingValue';
import type { Id } from '../id/id.type';
import type { CoordinateOrMissing } from './distance.type';
import type { MissingValue } from './missingValue.type';

/**
 * The number of matching dimensions a preference-order question with `choiceCount` choices occupies: one per pair of choices, except a single dimension for two choices.
 * @param choiceCount - The number of the question's choices
 * @returns 1 for two choices, otherwise `choiceCount * (choiceCount - 1) / 2`
 */
export function preferenceOrderDimensions(choiceCount: number): number {
  return choiceCount === 2 ? 1 : (choiceCount * (choiceCount - 1)) / 2;
}

/**
 * Encode a ranking of a question's choices as one coordinate per pair of choices, the pairs taken `i < j` in row-major order of `choiceIds`.
 * A pair gets `COORDINATE.Max` when its first choice is ranked above its second, `COORDINATE.Min` for the reverse and `COORDINATE.Neutral` when neither is ranked. Choices not in the ranking tie below every ranked choice. Ids in the ranking that are not among `choiceIds` are ignored.
 * The caller guarantees that the ranking's ids are unique: a repeated id would silently change the encoding. Bounds on the number of ranked choices are not checked here.
 * A missing or empty ranking gives all-missing coordinates.
 * @param choiceIds - The ids of the question's choices in their order on the question
 * @param ranking - The ranked choice ids, best first, or `MISSING_VALUE`
 * @returns A single coordinate for two choices, otherwise an array of `preferenceOrderDimensions(choiceIds.length)` coordinates
 */
export function normalizePreferenceOrder({
  choiceIds,
  ranking
}: {
  choiceIds: ReadonlyArray<Id>;
  ranking: ReadonlyArray<Id> | MissingValue;
}): CoordinateOrMissing | Array<CoordinateOrMissing> {
  const isPair = choiceIds.length === 2;
  if (ranking === MISSING_VALUE || ranking.length === 0)
    return isPair
      ? MISSING_VALUE
      : Array.from({ length: preferenceOrderDimensions(choiceIds.length) }, () => MISSING_VALUE);
  const position = new Map<Id, number>();
  ranking.forEach((id, index) => position.set(id, index));
  const coordinates = new Array<CoordinateOrMissing>();
  for (let i = 0; i < choiceIds.length; i++) {
    const first = position.get(choiceIds[i]);
    for (let j = i + 1; j < choiceIds.length; j++) {
      const second = position.get(choiceIds[j]);
      if (first === undefined && second === undefined) coordinates.push(COORDINATE.Neutral);
      else if (second === undefined || (first !== undefined && first < second)) coordinates.push(COORDINATE.Max);
      else coordinates.push(COORDINATE.Min);
    }
  }
  return isPair ? coordinates[0] : coordinates;
}
