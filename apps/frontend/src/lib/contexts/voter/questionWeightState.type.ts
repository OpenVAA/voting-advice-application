import type { QuestionWeightOption } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';

/**
 * A reactive object holding the voter's question weights, persisted apart from the answers. Only non-default weights are stored, and a stored value that is not one of the current options is ignored. The weights can be read via the getters, but setting and removing them can only be done using the dedicated methods.
 *
 * `enabled`, `options` and `weights` are reactive getters: read them as `state.X` and never destructure them, or the read value stops updating.
 */
export type QuestionWeightState = {
  /**
   * Whether the project offers the voter weight options.
   */
  readonly enabled: boolean;
  /**
   * The weight options the project offers, empty when weights are off.
   */
  readonly options: ReadonlyArray<QuestionWeightOption>;
  /**
   * The voter's non-default weights by question id, holding only values that are current options. Empty when weights are off. Frozen.
   */
  readonly weights: Readonly<Record<Id, number>>;
  /**
   * The weight of a question: its stored weight when that is a current option, otherwise the default weight 1.
   */
  getWeight: (questionId: Id) => number;
  /**
   * Set the weight of a question. The default weight removes the stored weight. A weight that is not a current option is refused and logged.
   */
  setWeight: (questionId: Id, weight: number) => void;
  /**
   * Remove the stored weight of a question, returning it to the default weight.
   */
  resetWeight: (questionId: Id) => void;
  /**
   * Remove every stored weight.
   */
  reset: () => void;
};
