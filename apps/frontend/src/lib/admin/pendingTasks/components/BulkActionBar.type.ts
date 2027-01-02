import type { PendingTask } from '@openvaa/app-shared';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { BulkPlan } from '../bulkPlan';

export type BulkActionBarProps = Omit<SvelteHTMLElements['div'], 'children'> & {
  /**
   * The selected rows, in the order they are shown.
   */
  rows: ReadonlyArray<PendingTask>;
  /**
   * Called with the plan the admin confirmed, which holds at least one action.
   */
  onApply: (plan: BulkPlan) => void | Promise<void>;
  /**
   * Called to clear the selection.
   */
  onClear: () => void;
  /**
   * Whether an earlier plan is still being applied, which disables both actions. @default false
   */
  pending?: boolean;
};
