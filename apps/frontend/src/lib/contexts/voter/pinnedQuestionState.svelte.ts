import type { Id } from '@openvaa/core';
import type { TrackingService } from '../app/tracking';
import type { PersistedState } from '../utils/persistedState.svelte';
import type { PinnedQuestionState } from './pinnedQuestionState.type';

/** The storage key of the voter's pinned questions. */
export const PINNED_QUESTIONS_KEY = 'VoterContext-pinnedQuestions';

type PinnedQuestionStateDeps = {
  /** The tracking function, which receives `question_pin`. */
  track: TrackingService['track'];
  /** A getter returning whether the project lets the voter pin questions. */
  isEnabled: () => boolean;
  /** Where the ids are kept. */
  store: PersistedState<ReadonlyArray<Id>>;
};

/**
 * Create a reactive object, kept in the given `store`, for holding the voter's pinned questions. See `PinnedQuestionState`.
 */
export function pinnedQuestionState(deps: PinnedQuestionStateDeps): PinnedQuestionState {
  return new PinnedQuestionStateImpl(deps);
}

/**
 * A Svelte 5 class implementation of `PinnedQuestionState`. What is stored stays while pinning is off, but is not read.
 *
 * The methods are arrow-function fields so that they survive being passed on as detached callbacks.
 */
class PinnedQuestionStateImpl implements PinnedQuestionState {
  #deps: PinnedQuestionStateDeps;

  constructor(deps: PinnedQuestionStateDeps) {
    this.#deps = deps;
  }

  #ids = $derived.by((): ReadonlyArray<Id> => {
    const stored: unknown = this.#deps.store.current;
    if (!this.enabled || !Array.isArray(stored)) return Object.freeze([]);
    return Object.freeze([...new Set(stored.filter((id) => typeof id === 'string'))]);
  });

  get enabled(): boolean {
    return this.#deps.isEnabled();
  }

  get ids(): ReadonlyArray<Id> {
    return this.#ids;
  }

  isPinned = (questionId: Id): boolean => this.#ids.includes(questionId);

  toggle = (questionId: Id): void => {
    if (!this.enabled) return;
    const pinned = !this.isPinned(questionId);
    this.#deps.store.set(
      Object.freeze(pinned ? [...this.#ids, questionId] : this.#ids.filter((id) => id !== questionId))
    );
    this.#deps.track('question_pin', { questionId, pinned });
  };
}
