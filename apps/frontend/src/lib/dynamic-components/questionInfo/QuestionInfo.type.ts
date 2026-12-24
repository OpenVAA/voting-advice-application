import type { AnyQuestionVariant } from '@openvaa/data';

export type QuestionInfoProps = {
  /**
   * The question whose info to show.
   */
  question: AnyQuestionVariant;
  /**
   * Whether the basic info expander also shows the question's pros and cons. @default false
   */
  showArguments?: boolean;
  /**
   * The test id of the basic info expander.
   */
  'data-testid'?: string;
};
