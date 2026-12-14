import type { TaskState } from './taskState';

/**
 * Why an entity's closed entries are closed, as the entity's home and the Contestant App's menu both say it.
 *
 * Pure, and structural like `taskState.ts`: the caller reads the task state and the entity's type in its own tracking scope and hands them over, and renders the sentence of the returned key itself.
 *
 * Tested in `closedReason.test.ts`.
 */

/** The entity types whose texts carry their own no-nomination reason. */
export type ClosedReasonEntityType = 'candidate' | 'organization';

/** The message keys of the reason sentences. Structural, so the caller's translation function accepts them. */
export type ClosedReasonKey =
  | `contestantApp.common.closedReason.noNomination.${ClosedReasonEntityType}`
  | 'contestantApp.common.closedReason.preview'
  | 'contestantApp.common.closedReason.previewNoQuestions';

/** A reason entries are closed: which one, and the key of the sentence that says it. */
export type ClosedReason =
  | { reason: 'noNomination'; key: `contestantApp.common.closedReason.noNomination.${ClosedReasonEntityType}` }
  | {
      reason: 'previewNotReady';
      key: 'contestantApp.common.closedReason.preview' | 'contestantApp.common.closedReason.previewNoQuestions';
    };

/**
 * The reason an entity's closed entries are closed. While the entity has no nomination every entry but the nomination is closed for that; otherwise, once the state is known, only the preview can be, and its sentence names the opinion questions only for an entity that has a questions task.
 * @param state - The entity's task state.
 * @param entityType - The type whose no-nomination sentence is given.
 * @returns The reason, or `undefined` when no sentence applies: nothing is closed, or the state is not known.
 */
export function closedReasonOf(state: TaskState, entityType: ClosedReasonEntityType): ClosedReason | undefined {
  if (state.tasks.some((task) => task.id === 'nomination' && task.status === 'incomplete'))
    return { reason: 'noNomination', key: `contestantApp.common.closedReason.noNomination.${entityType}` };
  if (state.known && !state.previewOpen)
    return {
      reason: 'previewNotReady',
      key: state.tasks.some((task) => task.id === 'questions')
        ? 'contestantApp.common.closedReason.preview'
        : 'contestantApp.common.closedReason.previewNoQuestions'
    };
  return undefined;
}
