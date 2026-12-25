import type { SvelteHTMLElements } from 'svelte/elements';
import type { TransferTexts } from '../importDescription.type';
import type { ImportPlan } from '../importPlan.type';

export type ImportSummaryProps = SvelteHTMLElements['div'] & {
  /**
   * The words of the import.
   */
  texts: TransferTexts;
  /**
   * The counts of the plan's summary band.
   */
  summary: ImportPlan['summary'] & Partial<Record<string, number>>;
  /**
   * The number of stored rows the file does not name, which the import leaves unchanged.
   */
  absentCount: number;
  /**
   * The number of stored links the file's lists leave out. @default 0
   */
  leftOutLinks?: number;
  /**
   * Whether the file is compared with the stored rows only once its errors are fixed. @default false
   */
  serverCheckPending?: boolean;
};
