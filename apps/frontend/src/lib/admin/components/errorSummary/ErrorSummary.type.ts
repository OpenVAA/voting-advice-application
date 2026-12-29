import type { SvelteHTMLElements } from 'svelte/elements';

/**
 * One field error an `ErrorSummary` lists.
 */
export type ErrorSummaryItem = {
  /**
   * The id of the field's control, which the item's link moves focus to.
   */
  fieldId: string;
  /**
   * The field's error.
   */
  message: string;
};

export type ErrorSummaryProps = Omit<SvelteHTMLElements['div'], 'id' | 'children'> & {
  /**
   * The field errors, in the order of the fields in the form. With none, nothing is rendered.
   */
  errors: ReadonlyArray<ErrorSummaryItem>;
  /**
   * The base of the heading's id, `{id}-heading`. @default $props.id()
   */
  id?: string;
  /**
   * Whether the summary takes focus when it is mounted. @default true
   */
  focusOnMount?: boolean;
  /**
   * Whether the summary is one line, with several errors folded behind a button, as in a save bar. @default false
   */
  folded?: boolean;
};
