import type { IconName } from '#lib/components/icon/index.ts';

/**
 * An action of a menu, or one of a page's secondary actions: a link with `href`, else a button calling `onSelect`.
 */
export type ActionItem = {
  /**
   * What the action does, unique among its neighbours.
   */
  label: string;
  /**
   * The icon before the label.
   */
  icon?: IconName;
  /**
   * Where the action leads.
   */
  href?: string;
  /**
   * Whether the link loads its page as a new document, as one that may be on another host does. @default false
   */
  reload?: boolean;
  /**
   * Called when the action is chosen.
   */
  onSelect?: () => void;
  /**
   * Whether the action cannot be chosen now. @default false
   */
  disabled?: boolean;
  /**
   * The sentence saying why the action is disabled.
   */
  disabledReason?: string;
  /**
   * Whether the action removes something, and so is in the warning colour. @default false
   */
  danger?: boolean;
  /**
   * Whether a line parts the action from the one before it. @default false
   */
  separated?: boolean;
  /**
   * The test id of the action.
   */
  testId?: string;
};

export type ActionMenuProps = {
  /**
   * The name of the button that opens the menu.
   */
  label: string;
  /**
   * The actions, in order.
   */
  items: ReadonlyArray<ActionItem>;
  /**
   * Whether the button shows its label instead of the “…”. @default false
   */
  showLabel?: boolean;
  /**
   * The id of the button that opens the menu.
   */
  id?: string;
  /**
   * The test id of the button that opens the menu.
   */
  'data-testid'?: string;
};
