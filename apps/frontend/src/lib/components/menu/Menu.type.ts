import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { IconName } from '#lib/components/icon/index.ts';

export type MenuProps<TItem extends MenuItem = MenuItem> = Omit<SvelteHTMLElements['div'], 'children'> & {
  /**
   * What the menu is for, as its accessible name.
   */
  label: string;
  /**
   * The items, in order.
   */
  items: ReadonlyArray<TItem>;
  /**
   * The `id` of the item in effect, which makes the menu a choice of one with that item checked. Without it, the items are actions. @default undefined
   */
  selected?: TItem['id'];
  /**
   * Where the menu hangs below its button. @default 'start'
   */
  align?: 'center' | 'end' | 'start';
  /**
   * The button that opens the menu, which must be given all of the snippet's attributes.
   */
  trigger: Snippet<[MenuTriggerAttributes]>;
  /**
   * Callback for when an item is pressed. A link is followed too.
   */
  onSelect?: (item: TItem) => void;
};

export interface MenuItem {
  id: string;
  text: string;
  icon?: IconName;
  /** Makes the item a link. */
  href?: string;
}

export interface MenuTriggerAttributes {
  id: string;
  'aria-haspopup': 'menu';
  'aria-expanded': boolean;
  'aria-controls': string | undefined;
  onclick: () => void;
}
