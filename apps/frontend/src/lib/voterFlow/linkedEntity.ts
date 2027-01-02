import type { Id } from '@openvaa/core';
import type { EntityType } from '@openvaa/data';
import type { NominationPlace } from '#lib/api/base/dataTypes.ts';

/** A candidate or party that an address names. */
export type LinkedEntity = { type: EntityType; id: Id };

/**
 * What to tell a voter who opened a link to a candidate or party that their selection does not hold.
 * - `elsewhere`: it is nominated, but not in the voter's selection.
 * - `missing`: it is nominated nowhere.
 * - `suggestsSelection`: nothing is chosen yet, and where it is nominated is known.
 */
export type LinkedNotice = 'elsewhere' | 'missing' | 'suggestsSelection';

/**
 * The notice for a named candidate or party that is not shown.
 * @param at - Where the voter is: at the results, where its details did not open, or at a selection step on the way to them.
 * @param places - Where it is nominated.
 */
export function linkedNoticeOf(
  at: 'results' | 'step',
  places: ReadonlyArray<NominationPlace>
): LinkedNotice | undefined {
  if (at === 'step') return places.length ? 'suggestsSelection' : undefined;
  return places.length ? 'elsewhere' : 'missing';
}

/** The selection that holds a place: its constituency, and its election beside those already chosen. */
export function selectionWithPlace(
  chosenElections: ReadonlyArray<Id>,
  { electionId, constituencyId }: NominationPlace
): { electionId: Array<Id>; constituencyId: Array<Id> } {
  return { electionId: [...new Set([...chosenElections, electionId])], constituencyId: [constituencyId] };
}
