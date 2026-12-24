import type { LocalizedString } from '@openvaa/app-shared';

/** A contestant that an action on many is done to: what names it in the file the action makes. */
export type ContestantTarget = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  name: LocalizedString | null;
  short_name: LocalizedString | null;
  external_id: string | null;
};

/**
 * The target a list row is.
 * @param row - The row, or anything with a target's members.
 */
export function targetOf({
  id,
  first_name,
  last_name,
  name,
  short_name,
  external_id
}: ContestantTarget): ContestantTarget {
  return { id, first_name, last_name, name, short_name, external_id };
}

/** The most contestants asked for codes in one request, so that a failure on the way leaves the codes made before it. */
export const CODES_BATCH_SIZE = 200;
