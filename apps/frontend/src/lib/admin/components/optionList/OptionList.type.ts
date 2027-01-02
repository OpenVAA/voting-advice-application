import type { SvelteHTMLElements } from 'svelte/elements';

export type OptionListProps = Omit<SvelteHTMLElements['ul'], 'children'> & {
  /**
   * The things to choose from, each with its label and an optional description below it.
   */
  options: ReadonlyArray<{ id: string; label: string; description?: string }>;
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
