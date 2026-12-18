import type { SvelteHTMLElements } from 'svelte/elements';

export type SendFallbackProps = SvelteHTMLElements['div'] & {
  /**
   * The sentence that says what failed and what the user can do, shown in the alert that takes focus when the block appears.
   */
  message: string;
  /**
   * The user's message: shown in a readonly field, copied by the Copy button and put first in the email after `extra`.
   */
  text: string;
  /**
   * Lines put first in the email's body, before `text`, e.g. the rating the user gave.
   */
  extra?: Array<string>;
  /**
   * The address the email is written to. Without one no email link is shown.
   */
  to?: string;
  /**
   * The subject of the email.
   */
  subject: string;
  /**
   * Compact context lines appended after the message in the email while they fit; never the page's address.
   */
  context?: Record<string, string | undefined>;
  /**
   * The visible label of the readonly field holding `text`. @default t('components.sendFallback.messageLabel')
   */
  messageLabel?: string;
};
