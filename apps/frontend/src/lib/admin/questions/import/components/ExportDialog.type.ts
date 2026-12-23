import type { ExportDialogProps as CollectionExportDialogProps } from '#lib/admin/collections/import/components/index.ts';

/** What an export saved: the file's name, the counts it holds and the number of images it leaves out. */
export type ExportOutcome = { fileName: string; categories: number; questions: number; imageCount: number };

export type ExportDialogProps = Omit<CollectionExportDialogProps, 'description' | 'counts' | 'onExported'> & {
  /**
   * The project's numbers of categories and questions, which the scope sentence states.
   */
  counts: { categories: number; questions: number };
  /**
   * Called once the download has started, before the dialog closes.
   */
  onExported?: (outcome: ExportOutcome) => void;
};
