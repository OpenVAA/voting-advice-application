import type { PendingTask } from '@openvaa/app-shared';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { BulkPlan } from '../bulkPlan';
import type { ResolveRights } from '../resolveRights';

export type BulkActionBarProps = SvelteHTMLElements['div'] & {
  /**
   * The rows of the page, in the order they are shown.
   */
  rows: ReadonlyArray<PendingTask>;
  /**
   * The ids of the selected rows. An id of a row not on the page is ignored.
   */
  selected: ReadonlySet<string>;
  /**
   * Which kinds of row the user may resolve. A selected row of another kind is left out of both actions.
   */
  mayResolve: ResolveRights;
  /**
   * Called with the plan the admin confirmed, which holds at least one action.
   */
  onApply: (plan: BulkPlan) => void | Promise<void>;
  /**
   * Whether an earlier plan is still being applied, which disables both actions. @default false
   */
  pending?: boolean;
};
