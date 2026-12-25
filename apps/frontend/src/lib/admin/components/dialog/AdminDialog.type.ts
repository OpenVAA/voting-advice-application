import type { Snippet } from 'svelte';
import type { ModalProps } from '#lib/components/modal/index.ts';

/**
 * What a dialog's confirm returns: a refusal message, which keeps the dialog open and shows it, `false`, which keeps it open for what the caller's body then shows, or nothing, which closes the dialog. A promise holds the dialog open until it settles.
 */
export type AdminDialogConfirmResult = void | string | false | Promise<void | string | false>;

export type AdminDialogProps = Omit<ModalProps, 'children' | 'actions' | 'holdOpen' | 'closeOnBackdropClick'> & {
  /**
   * The body of the dialog.
   */
  children?: Snippet;
  /**
   * An action row replacing the default primary and Cancel buttons.
   */
  actions?: Snippet;
  /**
   * The text of the default primary button.
   */
  confirmLabel?: string;
  /**
   * Called when the default primary button is pressed. A returned or resolved string is a refusal: it is shown in an error banner at the top of the body and the dialog stays open. `false` keeps the dialog open without one. Anything else closes the dialog. While a returned promise is pending the dialog holds open, the primary button shows loading and Cancel is disabled.
   */
  onConfirm?: () => AdminDialogConfirmResult;
  /**
   * The colour of the primary button, `warning` for a destructive action.
   */
  confirmColor?: 'warning';
  /**
   * Whether the primary button is disabled. @default false
   */
  confirmDisabled?: boolean;
  /**
   * The id of the visible sentence saying why the primary button is disabled. With it the button stays focusable and is described by the sentence.
   */
  confirmDisabledReasonId?: string;
  /**
   * Whether an action the caller runs is pending, which holds the dialog open as a pending confirm does. @default false
   */
  pending?: boolean;
  /**
   * A refusal the caller reports, shown in the error banner at the top of the body.
   */
  error?: string;
  /**
   * The id of the primary button.
   */
  confirmId?: string;
  /**
   * The id of the Cancel button.
   */
  cancelId?: string;
  /**
   * The test id of the primary button.
   */
  confirmTestId?: string;
  /**
   * The test id of the Cancel button.
   */
  cancelTestId?: string;
};
