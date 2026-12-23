import type { NominationActionResult, PendingTask } from '@openvaa/app-shared';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { BulkPlan } from '../bulkPlan';

export type ActionResultReportProps = Omit<SvelteHTMLElements['section'], 'results'> & {
  /**
   * One result per action, in the actions' order.
   */
  results: ReadonlyArray<NominationActionResult>;
  /**
   * The id of the row of each action, by the action's index.
   */
  rowIdOfAction: ReadonlyArray<string>;
  /**
   * The rows no action was sent for, and why. @default []
   */
  skipped?: BulkPlan['skipped'];
  /**
   * The rows as they were when the actions were sent, which name the rows of the report.
   */
  rows: ReadonlyArray<PendingTask>;
  /**
   * Whether the mail of the outcomes to the contestants failed.
   */
  noticeFailed: boolean;
  /**
   * Called when Dismiss message is pressed. Without it, the report has no Dismiss message button.
   */
  onDismiss?: () => void;
};
