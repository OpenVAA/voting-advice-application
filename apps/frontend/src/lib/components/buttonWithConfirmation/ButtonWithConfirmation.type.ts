import type { Snippet } from 'svelte';
import type { ButtonProps } from '#lib/components/button/index.ts';

export type ButtonWithConfirmationProps = Omit<
  ButtonProps,
  'href' | 'on:click' | 'disabledReason' | 'disabledReasonId' | 'onDisabledPress'
> & {
  /**
   * The question the confirmation asks, shown in place of the button.
   */
  modalTitle: string;
  /**
   * The id of the visible sentence that says why the button is disabled, as `Button` takes it.
   */
  disabledReasonId?: string | null;
  /**
   * What the prompt shows under its question.
   */
  children?: Snippet;
  /**
   * The action to perform when the user confirms.
   */
  onConfirm: () => unknown;
  /**
   * The action to perform when the user cancels.
   */
  onCancel?: () => unknown;
  /**
   * The label for the confirm button. @default t('common.continue')
   */
  confirmLabel?: string;
  /**
   * The label for the cancel button. @default t('common.cancel')
   */
  cancelLabel?: string;
  /**
   * Whether the prompt is shown in place of the button. Bind it to change what surrounds the button while the question is asked. @default false
   */
  open?: boolean;
};
