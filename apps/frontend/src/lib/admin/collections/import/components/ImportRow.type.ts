import type { SvelteHTMLElements } from 'svelte/elements';
import type { TransferDescription } from '../importDescription.type';
import type { ImportPlanRow } from '../importPlan.type';

export type ImportRowProps = SvelteHTMLElements['li'] & {
  /**
   * The plan row to show.
   */
  row: ImportPlanRow;
  /**
   * Whether to show only the title and the meta line, as an unchanged row without notices is shown. @default false
   */
  compact?: boolean;
  /**
   * The display name of the row an updated row refers to, added to its meta line; by default that row's external id.
   */
  referenceName?: string;
  /**
   * The import.
   */
  description: TransferDescription;
};
