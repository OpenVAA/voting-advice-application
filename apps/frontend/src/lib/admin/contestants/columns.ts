import type { ContestantListPage, LocalizedString, ServedEntityType } from '@openvaa/app-shared';
import type { EntityType } from '@openvaa/data';
import type { TranslationKey } from '#types/index.ts';

/** The kinds of column the contestant list shows. Every kind but `nomination` appears at most once. */
export type ContestantColumnKind =
  'name' | 'state' | 'confirmed' | 'email' | 'identifier' | 'externalId' | 'nomination';

/** A column whose content is one field of the row. */
export interface ContestantFieldColumn {
  kind: Exclude<ContestantColumnKind, 'nomination'>;
  /** The column header. */
  label: TranslationKey;
}

/** The column of the row's nomination in one election, headed by the election's name. */
export interface ContestantNominationColumn {
  kind: 'nomination';
  electionId: string;
  /** The election's name by locale, its header. */
  electionName: LocalizedString | null;
  /** What the nomination's parent is to this entity type: a candidate's party, an organization's alliance. */
  parentLabel: TranslationKey;
}

/** One column of the contestant list. */
export type ContestantColumn = ContestantFieldColumn | ContestantNominationColumn;

/** An election as the list page delivers it. */
export type ContestantListElection = ContestantListPage['elections'][number];

/**
 * The columns of one page of the contestant list.
 * @param type - The entity type listed.
 * @param options.elections - The elections the page delivers, in any order.
 * @param options.electionFilter - The election the list is filtered by, if any; then only its column is shown.
 * @param options.anyExternalId - Whether any row of the page has an external id.
 * @returns The fixed columns, the external id column when a row has one, then one nomination column per election by sort order, an election without one last. Empty for a type the admin pages do not serve.
 */
export function contestantColumns(
  type: EntityType,
  {
    elections,
    electionFilter,
    anyExternalId
  }: {
    elections: ReadonlyArray<ContestantListElection>;
    electionFilter: string | undefined;
    anyExternalId: boolean;
  }
): ReadonlyArray<ContestantColumn> {
  if (type !== 'candidate' && type !== 'organization') return [];
  const parentLabel = NOMINATION_PARENT_LABEL[type];
  const nominationColumns = [...elections]
    .filter((election) => electionFilter === undefined || election.id === electionFilter)
    .sort(bySortOrder)
    .map((election): ContestantNominationColumn => ({
      kind: 'nomination',
      electionId: election.id,
      electionName: election.name,
      parentLabel
    }));
  return [...CONTESTANT_COLUMNS[type], ...(anyExternalId ? [EXTERNAL_ID_COLUMN] : []), ...nominationColumns];
}

/** The fixed columns every served entity type shows, before the external id and the nominations. */
const FIELD_COLUMNS: ReadonlyArray<ContestantFieldColumn> = [
  { kind: 'name', label: 'adminApp.contestants.columns.name' },
  { kind: 'state', label: 'adminApp.contestants.columns.state' },
  { kind: 'confirmed', label: 'adminApp.contestants.columns.confirmed' },
  { kind: 'email', label: 'adminApp.contestants.columns.email' },
  { kind: 'identifier', label: 'adminApp.contestants.columns.identifier' }
];

/** The external id column, shown only when a row of the page has one. */
const EXTERNAL_ID_COLUMN: ContestantFieldColumn = {
  kind: 'externalId',
  label: 'adminApp.contestants.columns.externalId'
};

/**
 * The fixed columns of each entity type.
 *
 * Alliances and factions are typed with no column: the admin pages do not serve them, and serving one later fills its entry without changing this map's shape.
 */
export const CONTESTANT_COLUMNS: Record<EntityType, ReadonlyArray<ContestantFieldColumn>> = {
  candidate: FIELD_COLUMNS,
  organization: FIELD_COLUMNS,
  alliance: [],
  faction: []
};

/** What the parent of a nomination is called, by the nominated entity's type. */
export const NOMINATION_PARENT_LABEL: Readonly<Record<ServedEntityType, TranslationKey>> = {
  candidate: 'adminApp.contestants.columns.party',
  organization: 'adminApp.contestants.columns.alliance'
};

/** Order elections by sort order, one without a sort order last, ties by id. */
function bySortOrder(a: ContestantListElection, b: ContestantListElection): number {
  const left = a.sort_order ?? Number.POSITIVE_INFINITY;
  const right = b.sort_order ?? Number.POSITIVE_INFINITY;
  if (left !== right) return left < right ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
