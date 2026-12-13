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
};
