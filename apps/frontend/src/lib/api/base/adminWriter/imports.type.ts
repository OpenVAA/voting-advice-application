import type { LocalizedString, ServedEntityType } from '@openvaa/app-shared';
import type { ImportCommit, ImportRowVersion } from '#lib/admin/collections/import/importPlan.type.ts';
import type { InvitationMode } from '#lib/admin/contestants/invitationModes.ts';
import type { NominationsRefusal } from './collections.type';
import type { AdminRefusal } from './outcomes.type';

/** Committing imports into this writer's project, and the reads an import or an export is made from. */
export interface ImportAdminWriter {
  /**
   * Commit an import of the structure in one transaction.
   * @param items - The rows to write by collection, referencing each other by external id.
   * @param versions - The version of every row the import touches, exactly as it was read.
   */
  importStructure(
    items: ImportCommit['items'],
    versions: ReadonlyArray<ImportRowVersion>
  ): Promise<ImportStructureOutcome>;
  /**
   * Read who is nominated and where, for the nominations of the project among the given ones that the admin can see.
   * @param ids - The nominations.
   */
  listNominationNames(ids: ReadonlyArray<string>): Promise<NominationNamesOutcome>;
  /** Read every nomination of the project that the admin can see. */
  listNominationRows(): Promise<NominationRowsOutcome>;
  /** Read which candidates and organizations have an account or an open invitation, and the ways of inviting that the project allows. */
  getEntityReach(): Promise<EntityReachOutcome>;
  /**
   * Commit an import of entities with their answers, nominations and invitations in one transaction. Nothing is mailed. The codes are in the answer alone and are never logged.
   * @param commit - The items, referencing each other by external id, and the version of every row the import touches.
   */
  importEntities(commit: Pick<ImportCommit, 'items' | 'versions'>): Promise<ImportEntitiesOutcome>;
  /**
   * Commit an import of the electoral structure, the questions and the entities in one transaction, as {@link importEntities} does the entities.
   * @param commit - The items of all their collections, the versions, and the confirmed questions: when there is any, the write states that the person confirmed them.
   */
  importProject(commit: ImportCommit): Promise<ImportEntitiesOutcome>;
}

/** The outcome of an import of the structure. `changed`: a row was written, or an external id taken, since the plan's versions were read. `cycle`: a constituency would be nested in itself. */
export type ImportStructureOutcome =
  | { type: 'imported'; created: number; updated: number }
  | { type: 'changed' }
  | { type: 'cycle' }
  | NominationsRefusal
  | AdminRefusal;

/** The outcome of reading the names of nominations. */
export type NominationNamesOutcome =
  { type: 'success'; nominations: ReadonlyArray<NominationName> } | { type: 'failure' };

/** Who is nominated and where. */
export type NominationName = {
  id: string;
  name: string | LocalizedString | null;
  constituency: LocalizedString | null;
};

/** The outcome of reading every nomination. */
export type NominationRowsOutcome = { type: 'success'; rows: Array<NominationRow> } | { type: 'failure' };

/** A nomination as an export and an import read it, `updated_at` its version, exactly as it was read. */
export type NominationRow = {
  id: string;
  updated_at: string;
  candidate_id: string | null;
  organization_id: string | null;
  faction_id: string | null;
  alliance_id: string | null;
  election_id: string;
  constituency_id: string;
  election_round: number | null;
  election_symbol: string | null;
  confirmed: boolean;
  parent_nomination_id: string | null;
  /** The name of a parent it asks for that is not in the system. */
  requests_parent: string | null;
};

/** The outcome of reading who can be reached. */
export type EntityReachOutcome = { type: 'success'; reach: EntityReach } | { type: 'forbidden' | 'failure' };

/** Who of the contestants has an account or an open invitation, with the address it goes to, and the ways of inviting others that the project allows. */
export type EntityReach = {
  modes: Record<ServedEntityType, Array<InvitationMode>>;
  reached: Array<{ type: ServedEntityType; external_id: string; account: boolean; email: string | null }>;
};

/** The outcome of an import of entities or of a whole project. `changed`: a row was written, or an external id taken, since the plan's versions were read. `answersInvalidated`: a stored answer would no longer fit its question. `parent-unconfirmed`: a nomination is confirmed under a parent that is not. `contestant-limit`: the project would have more contestants than it may. */
export type ImportEntitiesOutcome =
  | ({ type: 'imported' } & EntityImportResult)
  | { type: 'changed' | 'cycle' | 'answersInvalidated' | 'incomplete' | 'parent-unconfirmed' | 'contestant-limit' }
  | NominationsRefusal
  | AdminRefusal;

/** What an import of entities did. */
export type EntityImportResult = {
  created: number;
  updated: number;
  nominations: number;
  /** How many invitations were made to an address. */
  invited: number;
  /** The registration codes made, which can be read nowhere else. */
  codes: Array<{ type: ServedEntityType; external_id: string; code: string }>;
};
