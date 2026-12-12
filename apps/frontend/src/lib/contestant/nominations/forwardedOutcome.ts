/**
 * The outcome of a refused save of an entity's nominations, held for the editor step a re-read of the page's data forwards the user to, so that step can say what happened.
 *
 * The holder is one value of the module, which on the server would be shared by every request. It is therefore written only from the details step's click handler and read only from a step's `onMount`, both of which run in the browser alone, and each entity has its own key. `take` clears what it answers, so an outcome is shown once.
 *
 * Tested in `forwardedOutcome.test.ts`.
 */

/** What a forwarded step is told of a save that was not stored. */
export type ForwardedOutcome = 'changed';

/** The entity whose save an outcome is held for. */
export type ForwardedOutcomeEntity = { type: string; id: string };

const held = new Map<string, ForwardedOutcome>();

/** The key of an entity's held outcome. */
function keyOf(entity: ForwardedOutcomeEntity): string {
  return `${entity.type}:${entity.id}`;
}

/** Hold an outcome for an entity, before the re-read that may forward the user, and take it back on the step that shows it. */
export const forwardedOutcome = {
  /**
   * Hold an outcome for an entity, replacing any held for it.
   * @param entity - The entity whose save was not stored.
   * @param outcome - What the step the user is forwarded to says.
   */
  hold(entity: ForwardedOutcomeEntity, outcome: ForwardedOutcome): void {
    held.set(keyOf(entity), outcome);
  },
  /**
   * The outcome held for an entity, cleared by the reading.
   * @param entity - The entity the step edits.
   * @returns The held outcome, or `undefined` when none is held for that entity.
   */
  take(entity: ForwardedOutcomeEntity): ForwardedOutcome | undefined {
    const key = keyOf(entity);
    const outcome = held.get(key);
    held.delete(key);
    return outcome;
  }
};
