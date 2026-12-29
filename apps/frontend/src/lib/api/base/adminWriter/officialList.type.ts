import type {
  OfficialListChange,
  OfficialListData,
  OfficialListMatch,
  PersonalIdentifierKind
} from '@openvaa/app-shared';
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
   * @param kind - What the identifiers are.
   * @param values - The identifiers, a birth date as `YYYY-MM-DD` or as an age in full years on election day.
   * @param electionId - The election whose date an age is counted on.
   */
  matchIdentifiers(
    kind: PersonalIdentifierKind,
    values: ReadonlyArray<string>,
    electionId?: string
  ): Promise<({ type: 'success' } & OfficialListMatch) | AdminRefusal>;
  /**
   * Write a batch of changes, all or none.
   * @param changes - At most `OFFICIAL_LIST_MAX_CHANGES`.
   */
  applyOfficialList(changes: ReadonlyArray<OfficialListChange>): Promise<ApplyOfficialListOutcome>;
}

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
