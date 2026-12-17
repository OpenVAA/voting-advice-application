import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';

/**
 * How a `StatusBanner` is announced: `live` politely, `alert` at once, `static` not at all.
 */
export type StatusBannerMode = 'live' | 'alert' | 'static';

/**
 * The tone of a `StatusBanner`, told by its icon and border.
 */
export type StatusBannerTone = 'info' | 'success' | 'warning' | 'error';

export type StatusBannerProps = Omit<SvelteHTMLElements['div'], 'children' | 'role'> & {
  /**
   * How the banner is announced. @default 'live'
   */
  mode?: StatusBannerMode;
  /**
   * The tone of the message. @default 'info'
   */
  tone?: StatusBannerTone;
  /**
   * The message. While it is empty and no `children` are given, the outer element stays mounted and empty.
   */
  message?: string;
  /**
   * A link or a short list shown after the message.
   */
  children?: Snippet;
  /**
   * Whether the box ends with a Dismiss message button that hides it. @default `true` for a `success` or `error` banner whose mode is not `static`, else `false`
   */
  dismissible?: boolean;
  /**
   * What a dismissal hides: the box stays hidden while this value is the one it had when Dismiss message was pressed. A caller whose identical text can recur from a new event, such as a failed retry or a second save, passes something new per event, such as the action's reply object. @default `message`
   */
  dismissKey?: unknown;
  /**
   * Called when Dismiss message is pressed.
   */
  onDismiss?: () => void;
  /**
   * The element to focus after a dismissal. When it returns nothing, focus goes inside a dialog to the dialog's first focusable control after the banner, else to the page's `h1`.
   */
  focusAfterDismiss?: () => HTMLElement | null | undefined;
  /**
   * The id of the message `span`, so that a control's `aria-describedby` names the message text only, never the dismiss button. While the box is hidden, an empty element keeps the id.
   */
  messageId?: string;
};
