import type { Snippet } from 'svelte';
import type { AdminDialogConfirmResult, AdminDialogProps } from './AdminDialog.type';

export type ConfirmDialogProps = Omit<
  AdminDialogProps,
  | 'children'
  | 'actions'
  | 'confirmLabel'
  | 'onConfirm'
  | 'confirmColor'
  | 'confirmDisabled'
  | 'confirmDisabledReasonId'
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
   * Whether the action destroys something or cannot be undone: the confirm is then coloured as a warning and Cancel has focus when the dialog opens. @default false
   */
  destructive?: boolean;
  /**
   * A phrase from the data, such as a name or an external id, that must be typed before the confirm is enabled. The typed text must equal it after trimming, case-sensitive.
   */
  typeToConfirm?: string;
  /**
   * Called when the confirm button is pressed. A returned or resolved string is a refusal, which keeps the dialog open and shows it; anything else closes the dialog.
   */
  onConfirm: () => AdminDialogConfirmResult;
};
