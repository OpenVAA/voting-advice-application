import type { IconName } from '#lib/components/icon/index.ts';
import type { PopupTriggerProps } from '../popup';

/**
 * One item of an `ActionsMenu`: an action, or a link when it has an `href`.
 */
export type ActionsMenuItem = {
  /**
   * The item's key, unique in the menu.
   */
  id: string;
  /**
   * The item's text.
   */
  label: string;
  /**
   * The icon before the text.
   */
  icon?: IconName;
  /**
   * The page the item leads to.
   */
  href?: string;
  /**
   * Called when the item is chosen. The menu has closed and focus is back on its button.
   */
  onSelect?: () => void;
  /**
   * Whether the action removes something, which shows it in the error colour. @default false
   */
  destructive?: boolean;
  /**
   * The sentence that says why the item cannot be chosen now, shown below its text. An item with a reason stays reachable by keyboard and does nothing.
   */
  disabledReason?: string;
  /**
   * The `data-testid` of the item.
   */
  testId?: string;
};

export type ActionsMenuProps = PopupTriggerProps & {
  /**
   * The name of the menu and its button, which says what the actions apply to.
   */
  label: string;
  /**
   * The items, in the order they are shown. Without any, nothing is rendered.
   */
  items: ReadonlyArray<ActionsMenuItem>;
};
