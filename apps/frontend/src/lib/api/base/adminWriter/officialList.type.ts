import type { OfficialListChange, OfficialListData, OfficialListMatch } from '@openvaa/app-shared';
import type { AdminRefusal } from './outcomes.type';

/** Comparing the candidates of this writer's project with an official list and taking its changes over. */
export interface OfficialListAdminWriter {
  /**
   * What an official list of an election's candidates is compared with.
   * @param electionId - The election; the project's first when left out.
   */
  getOfficialListData(
    electionId?: string
  ): Promise<{ type: 'success'; data: OfficialListData } | { type: 'not-found' } | { type: 'failure' }>;
  /**
   * The candidates a list's personal identifiers name.
   * @param lookup - The identifiers and what they are.
   */
  matchIdentifiers(lookup: IdentifierLookup): Promise<({ type: 'success' } & OfficialListMatch) | AdminRefusal>;
  /**
   * Write a batch of changes, all or none.
   * @param changes - At most `OFFICIAL_LIST_MAX_CHANGES`.
   */
  applyOfficialList(changes: ReadonlyArray<OfficialListChange>): Promise<ApplyOfficialListOutcome>;
}

/**
 * The personal identifiers of a list to look up, by kind.
 * - `birth_date`: each value a birth date as `YYYY-MM-DD` or an age in full years, counted on the day of the election `electionId` names.
 * - `other`: identifiers of any other kind.
 */
export type IdentifierLookup =
  | { kind: 'birth_date'; electionId: string; values: ReadonlyArray<string> }
  | { kind: 'other'; values: ReadonlyArray<string> };

/** The outcome of a batch of changes. `refused`: nothing was written, for the change at `index`. */
export type ApplyOfficialListOutcome =
  | { type: 'success'; written: number; created: Array<string> }
  | { type: 'refused'; index: number; reason: OfficialListRefusal }
  | AdminRefusal;

/** Why one change kept its batch from being written. */
export type OfficialListRefusal =
  | 'changed'
  | 'not-found'
  | 'parent-required'
  | 'shape'
  | 'parent-unconfirmed'
  | 'listed'
  | 'duplicate'
  | 'contestant-limit'
  | 'invalid'
  | 'forbidden'
  | 'failure';
