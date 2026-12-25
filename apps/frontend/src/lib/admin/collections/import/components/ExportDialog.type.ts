import type { AdminDialogProps } from '#lib/admin/components/dialog/index.ts';
import type { TransferDescription, TransferFileFormat } from '../importDescription.type';
import type { ExportedReply } from '../importPlan.type';
import type { ImportPostAction } from '../importSession.svelte';

/** What an export saved: the file's name and file format, and the reply it was made from. */
export type ExportOutcome = { fileName: string; fileFormat: TransferFileFormat; reply: ExportedReply };

export type ExportDialogProps = Omit<
  AdminDialogProps,
  | 'title'
  | 'children'
  | 'actions'
  | 'confirmLabel'
  | 'onConfirm'
  | 'confirmDisabled'
  | 'confirmDisabledReasonId'
  | 'confirmTestId'
  | 'autofocusId'
> & {
  /**
   * The export.
   */
  description: TransferDescription;
  /**
   * Posts a form action of the page; the dialog posts the description's export action when it opens.
   */
  postAction: ImportPostAction;
  /**
   * The project's locales, default first: a CSV or XLSX file has a column per locale for each localized field.
   */
  locales: ReadonlyArray<string>;
  /**
   * The numbers of rows that the scope sentence states, by the name of its message parameter.
   */
  counts: Readonly<Record<string, number>>;
  /**
   * Called once the download has started, before the dialog closes, or stays open to say that the file is too large to import.
   */
  onExported?: (outcome: ExportOutcome) => void;
};
