import type { Id } from '@openvaa/core';

/**
 * A reactive object holding the questions the voter has pinned to the top of the opinions, persisted apart from the answers.
 *
 * `enabled` and `ids` are reactive getters: read them as `state.X` and never destructure them, or the read value stops updating.
 */
export type PinnedQuestionState = {
  /**
   * Whether the project lets the voter pin questions.
   */
  readonly enabled: boolean;
  /**
   * The ids of the pinned questions in the order they were pinned. Empty when pinning is off. Frozen.
   */
  readonly ids: ReadonlyArray<Id>;
  /**
   * Whether a question is pinned.
   */
  isPinned: (questionId: Id) => boolean;
  /**
   * Pin a question as the last of the pinned ones, or unpin it. Does nothing when pinning is off.
   */
  toggle: (questionId: Id) => void;
};
