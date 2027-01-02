import type { ScaleQuestion } from '#lib/admin/questions/choiceScale.ts';

export type OtherChoicesDialogProps = {
  /**
   * The project's other scale questions.
   */
  scaleQuestions: ReadonlyArray<ScaleQuestion>;
  /**
   * The project's default locale, which a label stored as plain text is read in.
   */
  defaultLocale: string;
  /**
   * Called with a question that has the chosen choices, once the dialog has closed.
   */
  onChoose: (question: ScaleQuestion) => void;
};
