import type { AnyQuestionVariant } from '@openvaa/data';
import type { QuestionBasicInfoProps, QuestionExtendedInfoButtonProps } from '#lib/components/questions/index.ts';

export type QuestionInfoProps = Pick<
  QuestionExtendedInfoButtonProps,
  'onOpen' | 'onSectionCollapse' | 'onSectionExpand'
> &
  Pick<QuestionBasicInfoProps, 'onCollapse' | 'onExpand'> & {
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
