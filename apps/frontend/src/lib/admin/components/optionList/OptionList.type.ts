import type { SvelteHTMLElements } from 'svelte/elements';

export type OptionListProps = Omit<SvelteHTMLElements['ul'], 'children'> & {
  /**
   * The things to choose from, each with its text and an optional line below it.
   */
  options: ReadonlyArray<{ id: string; text: string; detail?: string }>;
  /**
   * Whether nothing can be chosen for now. @default false
   */
  disabled?: boolean;
  /**
   * Called with the `id` of the pressed one.
   */
  onChoose: (id: string) => void;
  /**
   * The test id of every button.
   */
  itemTestId?: string;
};
