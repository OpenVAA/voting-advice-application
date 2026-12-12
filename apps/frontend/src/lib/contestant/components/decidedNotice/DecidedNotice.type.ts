import type { SvelteHTMLElements } from 'svelte/elements';

export type DecidedNoticeProps = SvelteHTMLElements['div'] & {
  /**
   * The sentence that says what the administrators decided.
   */
  message: string;
  /**
   * The administrator's reason, shown as text under `reasonLabel`. Nothing is shown while it is empty. @default undefined
   */
  reason?: string | null;
  /**
   * The label of the reason.
   */
  reasonLabel: string;
  /**
   * The text of the Dismiss button.
   */
  dismissText: string;
  /**
   * Whether the user may dismiss the notice. Dismiss is not rendered otherwise.
   */
  canDismiss: boolean;
  /**
   * Whether any dismissal is running, under which Dismiss is disabled.
   */
  dismissing: boolean;
  /**
   * Whether the dismissal of this notice is running, under which Dismiss shows that it is loading.
   */
  loading: boolean;
  /**
   * Called on a press of Dismiss.
   */
  onDismiss: () => void;
  /**
   * The sentence that says the dismissal of this notice failed. It is shown in an assertive live region rendered throughout, so a failure is announced. @default undefined
   */
  failure?: string;
  /**
   * The prefix of the test ids of the reason, `-reason`, Dismiss, `-dismiss`, and the failure, `-dismiss-failed`.
   */
  testIdPrefix: string;
};
