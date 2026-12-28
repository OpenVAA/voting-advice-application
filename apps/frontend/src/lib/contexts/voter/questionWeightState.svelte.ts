import { DEFAULT_QUESTION_WEIGHT, log } from '@openvaa/app-shared';
import type { QuestionWeightOption } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
import type { TrackingService } from '../app/tracking';
import type { PersistedState } from '../utils/persistedState.svelte';
import type { QuestionWeightState } from './questionWeightState.type';

/** The storage key of the voter's question weights. */
export const QUESTION_WEIGHTS_KEY = 'VoterContext-questionWeights';

type QuestionWeightStateDeps = {
  /** The tracking function, which receives `answer_setWeight` and `answer_resetWeight`. */
  track: TrackingService['track'];
  /** A getter returning the weight options the project offers, empty when weights are off. */
  options: () => ReadonlyArray<QuestionWeightOption>;
  /** Where the weights are kept. */
  store: PersistedState<StoredWeights>;
};

/**
 * Create a reactive object, kept in the given `store`, for holding the voter's question weights. See `QuestionWeightState`.
 */
export function questionWeightState(deps: QuestionWeightStateDeps): QuestionWeightState {
  return new QuestionWeightStateImpl(deps);
}

/**
 * A Svelte 5 class implementation of `QuestionWeightState`. The stored weights are read through the current options, so a tampered or stale value, or any value while weights are off, never reaches matching.
 *
 * The methods are arrow-function fields so that they survive being passed on as detached callbacks.
 */
class QuestionWeightStateImpl implements QuestionWeightState {
  #store: PersistedState<StoredWeights>;
  #deps: QuestionWeightStateDeps;

  constructor(deps: QuestionWeightStateDeps) {
    this.#deps = deps;
    this.#store = deps.store;
  }

  #options = $derived.by(() => this.#deps.options());

  /** The stored weights, or none when the stored value is not an object of weights. */
  get #stored(): StoredWeights {
    const current: unknown = this.#store.current;
    return current && typeof current === 'object' && !Array.isArray(current) ? (current as StoredWeights) : {};
  }

  #weights = $derived.by(() => {
    const allowed = this.#options.map((option) => option.weight);
    const valid: Record<Id, number> = {};
    for (const [id, weight] of Object.entries(this.#stored)) {
      if (isAllowedWeight(weight, allowed)) valid[id] = weight;
    }
    return Object.freeze(valid) as StoredWeights;
  });

  get enabled(): boolean {
    return this.#options.length > 0;
  }

  get options(): ReadonlyArray<QuestionWeightOption> {
    return this.#options;
  }

  get weights(): StoredWeights {
    return this.#weights;
  }

  getWeight = (questionId: Id): number => this.#weights[questionId] ?? DEFAULT_QUESTION_WEIGHT;

  setWeight = (questionId: Id, weight: number): void => {
    if (weight === DEFAULT_QUESTION_WEIGHT) return this.resetWeight(questionId);
    if (
      !isAllowedWeight(
        weight,
        this.#options.map((option) => option.weight)
      )
    ) {
      log.error(`questionWeightState.setWeight: ${weight} is not a weight option`);
      return;
    }
    this.#store.set(Object.freeze({ ...this.#stored, [questionId]: weight }));
    this.#deps.track('answer_setWeight', { questionId, weight });
  };

  resetWeight = (questionId: Id): void => {
    if (!Object.hasOwn(this.#stored, questionId)) return;
    const wasWeighted = Object.hasOwn(this.#weights, questionId);
    const rest: Record<Id, number> = { ...this.#stored };
    delete rest[questionId];
    this.#store.set(Object.freeze(rest));
    // A stored value that is not a current option is removed without an event, because the voter never saw it.
    if (wasWeighted) this.#deps.track('answer_resetWeight', { questionId });
  };
}

/** The voter's non-default weights by question id. */
export type StoredWeights = Readonly<Record<Id, number>>;

/**
 * Whether `weight` is a non-default weight among `allowed`.
 */
function isAllowedWeight(weight: unknown, allowed: ReadonlyArray<number>): weight is number {
  return (
    typeof weight === 'number' &&
    Number.isFinite(weight) &&
    weight !== DEFAULT_QUESTION_WEIGHT &&
    allowed.includes(weight)
  );
}
