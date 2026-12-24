import type { AnyQuestionVariant } from '@openvaa/data';
import type { ExpanderProps } from '#lib/components/expander/index.ts';

export type QuestionBasicInfoProps = Partial<ExpanderProps> & {
  /**
   * The info content to show as a plain or HTML string.
   */
  info: string;
  /**
   * When given, the question's pros and cons are shown after the info.
   */
  question?: AnyQuestionVariant;
  /**
   * A callback triggered when the info content is collapsed. Mostly used for tracking.
   */
  onCollapse?: () => void;
  /**
   * A callback triggered when the info content is expanded.  Mostly used for tracking.
   */
  onExpand?: () => void;
};
