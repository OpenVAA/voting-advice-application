import type { ThemeEvaluation } from '@openvaa/app-shared';
import type { SvelteHTMLElements } from 'svelte/elements';

export type ContrastCheckProps = SvelteHTMLElements['div'] & {
  /**
   * The evaluation of the colours being edited, from `evaluateTheme`. `undefined` while a field is in error, which shows the waiting text in place of the summary and leaves the tables as they were.
   */
  evaluation: ThemeEvaluation | undefined;
  /**
   * The id of the summary, which the colour form's Save button is described by and which takes focus when that button is pressed while blocked.
   */
  summaryId: string;
};
