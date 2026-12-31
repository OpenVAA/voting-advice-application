import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';

export type LayoutProps = {
  /**
   * The id of the navigation menu in the `menu` slot.
   */
  menuId: string;
  /**
   * Whether the app offers drawers, opened through `drawerHost`. @default false
   */
  drawers?: boolean;
  /**
   * A bindable boolean indicating whether the navigation menu is open or not. NB. To close the menu, use the method in `LayoutContext.navigation`.
   */
  isMenuOpen?: boolean;
  /**
   * Optional properties to be passed to the `<main>` element into which the components default slot is inserted.
   */
  mainProps?: Omit<SvelteHTMLElements['main'], 'id'>;
  /**
   * The navigation menu snippet, normally a `VoterNav` or `ContestantNav` component.
   */
  menu?: Snippet;
  /**
   * The app's top-bar actions, rendered in the header's `Banner`, normally a `VoterTopBarActions`, `ContestantTopBarActions` or `AdminTopBarActions` component.
   */
  actions?: Snippet;
  /**
   * The main content of the page, normally a `MainContent` component.
   */
  children?: Snippet;
};
