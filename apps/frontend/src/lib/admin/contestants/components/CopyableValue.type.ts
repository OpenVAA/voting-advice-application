import type { SvelteHTMLElements } from 'svelte/elements';

export type CopyableValueProps = Omit<SvelteHTMLElements['div'], 'id' | 'aria-describedby' | 'data-testid'> & {
  /** The label of the read-only field that shows the value. */
  label: string;
  /** The value to show and copy. */
  value: string;
  /** What the status says once the value is copied. */
  copiedText: string;
  /** The id of the read-only field. @default an id of the component's own */
  id?: string;
  /** The ids of the elements that describe the field, besides its label. */
  'aria-describedby'?: string;
  /** The prefix of the parts' test ids: the field carries it with `-value`, the copy button with `-copy` and the status with `-status`. */
  'data-testid'?: string;
};
