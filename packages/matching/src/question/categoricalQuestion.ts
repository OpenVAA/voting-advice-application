import { categoricalDimensions, MISSING_VALUE, normalizeCategorical } from '@openvaa/core';
import type { CoordinateOrMissing, Id, MatchableQuestion } from '@openvaa/core';

interface MultipleChoiceValue {
  id: Id;
}

/**
 * An example implementation for categorical single-choice questions, whose values cannot be ordered. The answers are encoded with `normalizeCategorical` from `@openvaa/core`, which documents the model and its `[0, 2/n]` distance range.
 */
export class CategoricalQuestion implements MatchableQuestion {
  readonly id: Id;
  readonly values: ReadonlyArray<MultipleChoiceValue>;
  [key: string]: unknown;

  /**
   * @param id - Unique id
   * @param values - Array of objects with an id property
   */
  constructor({ id, values }: { id: Id; values: ReadonlyArray<MultipleChoiceValue> }) {
    if (values.length < 2) throw new Error('There must be at least 2 values in the values array.');
    this.id = id;
    this.values = values;
  }

  /**
   * One dimension per choice, except a single one for two choices.
   */
  get normalizedDimensions(): number {
    return categoricalDimensions(this.values.length);
  }

  /**
   * Used to convert answers to the question into normalized distances for use in matching.
   * @param value - A question's native value
   * @returns The value in the signed normalized range (e.g. [-.5, .5])
   */
  normalizeValue(value: unknown): CoordinateOrMissing | Array<CoordinateOrMissing> {
    if (value != null && typeof value !== 'string') throw new Error(`Value must be a string! Got ${typeof value}`);
    return normalizeCategorical({ choiceIds: this.values.map((v) => v.id), value: value ?? MISSING_VALUE });
  }
}
