import type { ColumnMapping, ListCriterion, ListTable } from '../officialList.type';

export type ListMappingProps = {
  /** The read file. */
  table: ListTable;
  /** Which column holds what, bindable. */
  mapping: ColumnMapping;
  /** What the rows are matched by, bindable. */
  criteria: Array<ListCriterion>;
  /** Whether every nomination of the election needs a party. */
  partyNeeded: boolean;
  /** Whether the election has several constituencies. */
  constituencyNeeded: boolean;
  /** Whether the comparison is being made. */
  busy: boolean;
  /** Called when the comparison is asked for with a mapping that can be compared. */
  onCompare: () => void;
};
