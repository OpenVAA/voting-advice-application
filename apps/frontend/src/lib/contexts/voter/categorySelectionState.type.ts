import type { Id } from '@openvaa/core';

/**
 * The voter's choice of the opinion question categories to answer.
 */
export interface CategorySelectionState {
  /** The ids of the selected categories among those that apply now, in their order. */
  readonly selected: Array<Id>;
  /** Select exactly these of the categories that apply now. What the voter chose for other categories stays. */
  select: (ids: ReadonlyArray<Id>) => void;
}
