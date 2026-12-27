import type { AdminDialogProps } from '#lib/admin/components/dialog/index.ts';
import type { TransferDescription } from '../importDescription.type';
import type { ImportResult } from '../importSession.svelte';

export type ImportDialogProps = Omit<
  AdminDialogProps,
  | 'title'
  | 'children'
  | 'actions'
  | 'confirmLabel'
  | 'onConfirm'
  | 'confirmDisabled'
  | 'confirmDisabledReasonId'
  | 'confirmTestId'
  | 'cancelTestId'
  | 'pending'
  | 'error'
  | 'autofocusId'
  | 'boxClass'
> & {
  /**
   * The import.
   */
  description: TransferDescription;
  /**
   * The project's locales, default first.
   */
  locales: ReadonlyArray<string>;
  /**
   * The project's default locale.
   */
  defaultLocale: string;
  /**
   * Called once an import is saved, with its counts, so the page can refresh its list.
   */
  onImported?: (result: ImportResult) => void;
};
