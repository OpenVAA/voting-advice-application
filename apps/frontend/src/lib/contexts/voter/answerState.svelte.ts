import { log } from '@openvaa/app-shared';
import { deepFreeze } from '#lib/utils/freeze.ts';
import type { Answer, Answers } from '@openvaa/data';
import type { Frozen } from '#lib/utils/freeze.ts';
import type { TrackingService } from '../app/tracking';
import type { PersistedState } from '../utils/persistedState.svelte';
import type { AnswerState } from './answerState.type';

/** The storage key of the voter's answers. */
export const ANSWER_STORE_KEY = 'VoterContext-answerStore';

/**
 * A Svelte 5 class implementation of the voter's `Answer` store. The given `PersistedState` owns the storage and its reactivity.
 *
 * The answers can be read via the reactive `answers` getter, but setting and deleting them can only be done using the dedicated methods. The returned `Answers` are deep-frozen to prevent accidental modifications.
 *
 * `setAnswer`/`deleteAnswer`/`reset` are ARROW-FUNCTION FIELDS so they survive being destructured/passed by consumers as detached callbacks (they cross the context boundary). `answers` is a prototype getter read in-place (answerState is NOT spread by any consumer, so a prototype getter is safe).
 */
class AnswerStateImpl implements AnswerState {
  #store: PersistedState<Frozen<Answers>>;
  #track: TrackingService['track'];

  constructor(track: TrackingService['track'], store: PersistedState<Frozen<Answers>>) {
    this.#store = store;
    this.#track = track;
  }

  get answers(): Frozen<Answers> {
    return this.#store.current;
  }

  setAnswer = (questionId: string, value?: Answer['value']): void => {
    this.#store.update((answers) => {
      // Use JSON round-trip instead of structuredClone because Svelte 5's $state proxy objects cannot be structurally cloned
      const updated = JSON.parse(JSON.stringify(answers)) as Answers;
      if (value === undefined) {
        delete updated[questionId];
        this.#track('answer_delete', { questionId });
      } else {
        updated[questionId] = { value };
        this.#track('answer', {
          questionId,
          value: typeof value === 'number' || typeof value === 'boolean' ? value : `${value}`
        });
      }
      log.debug(`answerState.setAnswer(${questionId}, ${value})`);
      return deepFreeze(updated);
    });
  };

  deleteAnswer = (questionId: string): void => this.setAnswer(questionId);

  reset = (): void => {
    this.#store.set(Object.freeze({}));
    this.#track('answer_resetAll');
    log.debug('answerState.reset()');
  };
}

/**
 * Create an extended reactive store, kept in the given `store`, for holding the voter's `Answer`s. The answers can be read via the `answers` getter, but setting and deleting them can only be done using the dedicated methods.
 * The returned `Answers` are frozen to prevent accidental modifications.
 */
export function answerState({
  track,
  store
}: {
  track: TrackingService['track'];
  /** Where the answers are kept. */
  store: PersistedState<Frozen<Answers>>;
}): AnswerState {
  return new AnswerStateImpl(track, store);
}
