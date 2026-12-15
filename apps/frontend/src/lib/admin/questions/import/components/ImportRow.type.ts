import type { SvelteHTMLElements } from 'svelte/elements';
import type { ImportPlanRow } from '../importPlan.type';

export type ImportRowProps = SvelteHTMLElements['li'] & {
  /**
   * The plan row to show.
   */
  row: ImportPlanRow;
  /**
   * The project's default locale, the title's first fallback after the UI locale.
   */
  defaultLocale: string;
  /**
   * Whether to show only the title and the meta line, as an unchanged row without notices is shown. @default false
   */
  compact?: boolean;
  /**
   * The display name of an updated question's category, added to its meta line; by default the category's external id.
   */
  categoryName?: string;
};
