import type { QuestionInterchange } from '@openvaa/app-shared';
import type { AdminDialogProps } from '#lib/admin/components/dialog/index.ts';
import type { ImportPostAction } from '../importSession.svelte';

/** A file format the export writes. */
export type ExportFormat = 'xlsx' | 'csv' | 'json';

/** What an export saved: the file's name, the counts it holds and the number of images it leaves out. */
export type ExportOutcome = { fileName: string; categories: number; questions: number; imageCount: number };

/** The data of an `exportQuestions` reply. */
export type ExportedQuestions = {
  document: QuestionInterchange;
  imageCount: number;
  /** The locales of stored text the document leaves out because the project does not serve them. */
  unservedLocales: Array<string>;
  projectName: string | null;
  categories: number;
  questions: number;
};

export type ExportDialogProps = Omit<
  AdminDialogProps,
  'title' | 'children' | 'actions' | 'confirmLabel' | 'onConfirm' | 'confirmTestId' | 'autofocusId'
> & {
  /**
   * Posts a form action of the questions page; the dialog posts `exportQuestions` when it opens.
   */
  postAction: ImportPostAction;
  /**
   * The project's locales, default first: a CSV or XLSX file has a column per locale for each localized field.
   */
  locales: ReadonlyArray<string>;
  /**
   * The project's numbers of categories and questions, which the scope sentence states.
   */
  counts: { categories: number; questions: number };
  /**
   * Called once the download has started, before the dialog closes.
   */
  onExported?: (outcome: ExportOutcome) => void;
};
