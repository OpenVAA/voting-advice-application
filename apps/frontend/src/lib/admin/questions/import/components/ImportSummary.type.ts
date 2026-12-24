import type { SvelteHTMLElements } from 'svelte/elements';
import type { ImportPlan } from '../importPlan.type';

export type ImportSummaryProps = SvelteHTMLElements['div'] & {
  /**
   * The counts of the plan's summary band.
   */
  summary: ImportPlan['summary'];
  /**
   * The number of stored categories and questions the file does not name, which the import leaves unchanged.
   */
  absentCount: number;
  /**
   * Whether the file is compared with the stored questions only once its errors are fixed. @default false
   */
  serverCheckPending?: boolean;
};
