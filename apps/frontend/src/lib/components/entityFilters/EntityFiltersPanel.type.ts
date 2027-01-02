import type { EntityFiltersProps } from './EntityFilters.type';

export type EntityFiltersPanelProps = Pick<EntityFiltersProps, 'filterGroup' | 'targets' | 'onSet'> & {
  /**
   * The number of filters in use.
   */
  numActive: number;
  /**
   * Called when the user is done.
   */
  onClose: () => void;
  /**
   * Called when the user resets the filters.
   */
  onReset: () => void;
};
