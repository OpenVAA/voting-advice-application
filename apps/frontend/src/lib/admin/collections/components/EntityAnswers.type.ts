import type { StoredAnswers } from '@openvaa/app-shared';
import type { EntityType } from '@openvaa/data';
import type { DPDataType } from '#lib/api/base/dataTypes.ts';

export type EntityAnswersProps = {
  /**
   * The project's questions, of which the info questions that apply to the entity's type are shown.
   */
  questions: DPDataType['questions'];
  entityType: EntityType;
  /**
   * The stored answers, by question.
   */
  answers: StoredAnswers;
  /**
   * The addresses of the stored images, by the names of their inputs.
   */
  imageUrls: Readonly<Record<string, string>>;
  /**
   * The start of the ids of the controls, which end with the question's id.
   */
  id: string;
  /**
   * The error of an image, by the name of its input.
   */
  errorOf: (name: string) => string | undefined;
  /**
   * Called after every change.
   */
  onChange: () => void;
  /**
   * The start of the `data-testid`s.
   */
  testId: string;
};
