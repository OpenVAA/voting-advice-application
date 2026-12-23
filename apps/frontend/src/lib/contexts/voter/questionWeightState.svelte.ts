import { DEFAULT_QUESTION_WEIGHT, log } from '@openvaa/app-shared';
import { localStorageState } from '../utils/persistedState.svelte';
import type { QuestionWeightOption } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
import type { TrackingService } from '../app/tracking';
import type { QuestionWeightState } from './questionWeightState.type';

type QuestionWeightStateDeps = {
  /** The tracking function, which receives `answer_setWeight` and `answer_resetWeight`. */
  track: TrackingService['track'];
  /** A getter returning the weight options the project offers, empty when weights are off. */
  options: () => ReadonlyArray<QuestionWeightOption>;
};

type StoredWeights = Readonly<Record<Id, number>>;

/**
 * A Svelte 5 class implementation of `QuestionWeightState`. The stored weights are read through the current options, so a tampered or stale value, or any value while weights are off, never reaches matching.
 *
 * The methods are arrow-function fields so that they survive being passed on as detached callbacks.
 */
class QuestionWeightStateImpl implements QuestionWeightState {
  #store = localStorageState('VoterContext-questionWeights', Object.freeze({}) as StoredWeights);
  #deps: QuestionWeightStateDeps;

  constructor(deps: QuestionWeightStateDeps) {
    this.#deps = deps;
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
    this.#write((weights) => {
      weights[questionId] = weight;
    });
    this.#deps.track('answer_setWeight', { questionId, weight });
  };

  resetWeight = (questionId: Id): void => {
    if (!Object.hasOwn(this.#stored, questionId)) return;
    const wasWeighted = Object.hasOwn(this.#weights, questionId);
    this.#write((weights) => {
      delete weights[questionId];
    });
    // A stored value that is not a current option is removed without an event, because the voter never saw it.
    if (wasWeighted) this.#deps.track('answer_resetWeight', { questionId });
  };

  reset = (): void => {
    this.#store.set(Object.freeze({}));
  };

  /**
   * Update the stored weights through a copy.
   */
  #write(edit: (weights: Record<Id, number>) => void): void {
    this.#store.update(() => {
      // A JSON round-trip, because a `$state` proxy cannot be structurally cloned.
      const updated = JSON.parse(JSON.stringify(this.#stored)) as Record<Id, number>;
      edit(updated);
      return Object.freeze(updated);
    });
  }
}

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

/**
 * Create a reactive object saved in `localStorage` under its own key for holding the voter's question weights. See `QuestionWeightState`.
 */
export function questionWeightState(deps: QuestionWeightStateDeps): QuestionWeightState {
  return new QuestionWeightStateImpl(deps);
}
