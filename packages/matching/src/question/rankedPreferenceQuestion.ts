import { MISSING_VALUE, normalizePreferenceOrder, preferenceOrderDimensions } from '@openvaa/core';
import type { CoordinateOrMissing, Id, MatchableQuestion } from '@openvaa/core';

interface RankedPreferenceValue {
  id: Id;
}

/**
 * An example implementation of a ranked preference question.
 * A value lists choice ids best first and may rank only some of the choices; unlisted choices tie below every listed one.
 * The ranking is encoded by `normalizePreferenceOrder` from `@openvaa/core` as one coordinate per pair of choices, so Manhattan distance between two complete rankings equals their normalised Kendall tau distance.
 */
export class RankedPreferenceQuestion implements MatchableQuestion {
  readonly id: Id;
  readonly values: ReadonlyArray<RankedPreferenceValue>;
  [key: string]: unknown;

  /**
   * @param id - Unique id
   * @param values - The choices, each with a unique id
   */
  constructor({ id, values }: { id: Id; values: ReadonlyArray<RankedPreferenceValue> }) {
    if (values.length < 2) throw new Error('There must be at least 2 values in the values array.');
    this.id = id;
    this.values = values;
  }

  /**
   * One dimension per pair of choices, or a single one for two choices.
   */
  get normalizedDimensions(): number {
    return preferenceOrderDimensions(this.values.length);
  }

  /**
   * Convert a ranking into one coordinate per pair of choices.
   * @param value - The ranked choice ids, best first
   * @returns A single coordinate for two choices, otherwise an array of coordinates; all missing for a missing or empty ranking
   */
  normalizeValue(value: unknown): CoordinateOrMissing | Array<CoordinateOrMissing> {
    const choiceIds = this.values.map((v) => v.id);
    if (value == null) return normalizePreferenceOrder({ choiceIds, ranking: MISSING_VALUE });
    if (!Array.isArray(value)) throw new Error(`Value must be an array! Got ${typeof value}`);
    const seen = new Set<Id>();
    for (const id of value) {
      if (typeof id !== 'string') throw new Error(`Ranked choice ids must be strings! Got ${typeof id}`);
      if (!choiceIds.includes(id)) throw new Error(`Choice with id ${id} not found in question.`);
      if (seen.has(id)) throw new Error(`Choice with id ${id} is ranked more than once.`);
      seen.add(id);
    }
    return normalizePreferenceOrder({ choiceIds, ranking: value });
  }
}
