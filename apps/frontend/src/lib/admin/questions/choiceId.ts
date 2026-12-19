import { randomId } from '#lib/admin/questions/externalId.ts';

/**
 * The id a choice added in the question editor is given. A stored choice keeps its id for good, because answers refer to it.
 */

/** The shape of a generated choice id: `choice-` and six base-36 characters. */
export const CHOICE_ID_PATTERN = /^choice-[0-9a-z]{6}$/;

/** The number of random characters after the prefix. */
const RANDOM_LENGTH = 6;

/**
 * A new choice id no other choice of the question has.
 * @param existing - The ids the question's choices already have, strings or numbers.
 * @returns An id matching {@link CHOICE_ID_PATTERN} that is not among `existing`; drawn again on a clash.
 */
export function newChoiceId(existing: ReadonlyArray<string | number>): string {
  const taken = new Set(existing.map(String));
  for (;;) {
    const id = randomId('choice-', RANDOM_LENGTH);
    if (!taken.has(id)) return id;
  }
}
