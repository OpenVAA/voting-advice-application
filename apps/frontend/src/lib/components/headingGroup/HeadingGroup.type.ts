import type { Snippet } from 'svelte';
import type { AriaRole, SvelteHTMLElements } from 'svelte/elements';

export type HeadingGroupProps = SvelteHTMLElements['hgroup'] & {
  /**
   * The contents of the heading group.
   */
  children?: Snippet;
  /**
   * The Aria role description of the `<hgroup>` element.
   *
   * @default t('components.headingGroup.roleDescription')
   */
  'aria-roledescription'?: string | null;
  /**
   * The Aria role of the `<hgroup>` element.
   *
   * @default 'group'
   */
  role?: AriaRole | null;
};
