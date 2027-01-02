import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';

/**
 * One part of a page shown behind a tab.
 */
export type PartTab = {
  /**
   * The part's name in the address.
   */
  id: string;
  /**
   * The text of the tab.
   */
  label: string;
  /**
   * What the part shows.
   */
  content: Snippet;
  /**
   * What the tab's dot says: the part has unsaved changes, or something to fix.
   */
  mark?: 'changed' | 'problem';
};

export type PartTabsProps = Omit<SvelteHTMLElements['div'], 'children'> & {
  /**
   * The parts, in order. The first is shown unless the address names another.
   */
  tabs: ReadonlyArray<PartTab>;
  /**
   * The name of the list of tabs for assistive technology.
   */
  label: string;
  /**
   * The start of the `data-testid`s of the parts: `-panel-<id>`. @default 'part'
   */
  testIdPrefix?: string;
};
