import type { ColumnMapping, ListCriterion, ListTable } from '../officialList.type';

export type ListMappingProps = {
  /** The read file. */
  table: ListTable;
  /** Which column holds what. */
  mapping: ColumnMapping;
  /** What the rows are matched by. */
  criteria: Array<ListCriterion>;
  /** Whether every nomination of the election needs a party. */
  partyNeeded: boolean;
  /** Whether the election has several constituencies. */
  constituencyNeeded: boolean;
  /** Whether the comparison is being made. */
  busy: boolean;
  /** Called with the mapping and the criteria when either is changed. */
  onChange: (next: { mapping: ColumnMapping; criteria: Array<ListCriterion> }) => void;
  /** Called when the comparison is asked for with a mapping that can be compared. */
  onCompare: () => void;
};
