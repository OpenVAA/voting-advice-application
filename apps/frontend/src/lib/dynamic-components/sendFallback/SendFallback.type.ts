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
   * The caller's own field holding `text`, when the caller shows the text itself, e.g. a form whose message stays editable. The block then shows no field of its own and selects this one when the clipboard is refused.
   */
  textField?: HTMLTextAreaElement;
  /**
   * Whether the alert takes focus when the block appears. Pass `false` where the block is shown with the page rather than in answer to the user's action. @default true
   */
  focusOnMount?: boolean;
  /**
   * The visible label of the readonly field holding `text`. @default t('components.sendFallback.messageLabel')
   */
  messageLabel?: string;
};
