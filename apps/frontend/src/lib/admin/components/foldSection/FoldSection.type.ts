import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';

export type FoldSectionProps = Omit<SvelteHTMLElements['section'], 'title' | 'children'> & {
  /**
   * The section's title, which names its button.
   */
  title: string;
  /**
   * A sentence below the title while the section is folded.
   */
  summary?: string;
  /**
   * Whether the section shows its contents.
   */
  open: boolean;
  /**
   * Called when the button is pressed, with the state asked for.
   */
  onToggle: (open: boolean) => void;
  /**
   * The id of the button, which an address can name.
   */
  headingId: string;
  /**
   * What stands before the title, such as a number or a tick. Phrasing content only: it is rendered inside the button.
   */
  lead?: Snippet;
  /**
   * What stands at the end of the heading, before the arrow. Phrasing content only: it is rendered inside the button.
   */
  marks?: Snippet;
  /**
   * The contents, rendered only while the section is open.
   */
  children: Snippet;
  /**
   * The test id of the section; its button has it with `-toggle`.
   */
  testId?: string;
};
