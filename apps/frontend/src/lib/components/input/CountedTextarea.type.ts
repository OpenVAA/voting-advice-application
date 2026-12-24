import type { SvelteHTMLElements } from 'svelte/elements';

export type CountedTextareaProps = Omit<SvelteHTMLElements['textarea'], 'children' | 'value'> & {
  /**
   * The visible label of the textarea.
   */
  label: string;
  /**
   * Bindable: The text, updated on every keystroke. @default ''
   */
  value?: string;
  /**
   * The most characters the textarea takes.
   */
  maxlength: number;
  /**
   * The text of the counter.
   * @param remaining - The number of characters left.
   */
  counterText: (remaining: number) => string;
  /**
   * The id of the textarea. The counter takes the id `<id>-counter`. @default a generated id
   */
  id?: string;
  /**
   * Bindable: The textarea element, e.g. for moving focus to it.
   */
  element?: HTMLTextAreaElement;
};
