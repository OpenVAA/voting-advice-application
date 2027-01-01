import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';

/**
 * One part of a page shown behind a tab.
 */
export type SectionTab = {
  /**
   * The part's name in the address and in the ids of its tab and panel.
   */
  id: string;
  label: string;
  content: Snippet;
  /**
   * What the tab's dot says: the part has unsaved changes, or something to fix.
   */
  mark?: 'changed' | 'problem';
};

export type SectionTabsProps = Omit<SvelteHTMLElements['div'], 'children'> & {
  /**
   * The parts, in order. The first is shown unless the address names another.
   */
  tabs: ReadonlyArray<SectionTab>;
  /**
   * The name of the list of tabs for assistive technology.
   */
  label: string;
  /**
   * The search parameter that keeps the part shown in the address. @default 'part'
   */
  param?: string;
  /**
   * The start of the `data-testid`s: `-tab-<id>` and `-panel-<id>`. @default 'section'
   */
  testIdPrefix?: string;
};
