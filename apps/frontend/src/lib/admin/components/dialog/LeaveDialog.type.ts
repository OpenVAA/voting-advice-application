import type { ConfirmDialogProps } from './ConfirmDialog.type';

export type LeaveDialogProps = Pick<ConfirmDialogProps, 'title' | 'confirmLabel' | 'confirmTestId' | 'children'> & {
  /**
   * Whether the page holds unsaved work. It runs inside other components' tracking scopes, also while a navigation is replacing the route, so it must not throw and must not write state.
   */
  isActive: () => boolean;
  /**
   * Focus the unsaved work. Called when the user chose to stay, in this dialog or in the one Log out shows.
   */
  keep: () => void;
  /**
   * Called when Log out discards the unsaved work.
   */
  onDiscard?: () => void;
};
