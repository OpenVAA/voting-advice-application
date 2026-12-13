import type { Snippet } from 'svelte';
import type { AdminDialogConfirmResult, AdminDialogProps } from './AdminDialog.type';

/**
 * The tone of a `ConfirmDialog`: `danger` for an action that destroys or cannot be undone.
 */
export type ConfirmDialogTone = 'default' | 'danger';

export type ConfirmDialogProps = Omit<
  AdminDialogProps,
  | 'children'
  | 'actions'
  | 'confirmLabel'
  | 'onConfirm'
  | 'confirmColor'
  | 'confirmDisabled'
  | 'confirmDisabledReasonId'
  | 'confirmType'
  | 'confirmForm'
  | 'confirmId'
  | 'cancelId'
  | 'autofocusId'
> & {
  /**
   * The consequence: a sentence saying what will happen and to whom.
   */
  children?: Snippet;
  /**
   * The text of the confirm button.
   */
  confirmLabel: string;
  /**
   * The tone of the confirmation. `danger` colours the confirm as a warning and focuses Cancel when the dialog opens. @default 'default'
   */
  tone?: ConfirmDialogTone;
  /**
   * A phrase from the data, such as a name or an external id, that must be typed before the confirm is enabled. The typed text must equal it after trimming, case-sensitive.
   */
  typeToConfirm?: string;
  /**
   * Called when the confirm button is pressed. A returned or resolved string is a refusal, which keeps the dialog open and shows it; anything else closes the dialog.
   */
  onConfirm: () => AdminDialogConfirmResult;
};
