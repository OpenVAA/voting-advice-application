import type { AnyQuestionVariant } from '@openvaa/data';
import type { QuestionOrder } from '#lib/utils/questions/index.ts';
import type { OpinionQuestionListProps } from '../opinionQuestions';

export type EntityComparisonProps = Omit<OpinionQuestionListProps, 'entities' | 'categories' | 'variant'> & {
  /**
   * The entities to compare, of one type and election, each possibly wrapped in its nomination or match. One alone is compared with the user.
   */
  entities: Array<MaybeWrappedEntityVariant>;
  /**
   * The info questions whose answers to show. Those none of the entities has answered are left out. @default []
   */
  infoQuestions?: Array<AnyQuestionVariant>;
  /**
   * The order the questions are given in. In any other than `'category'` they stand without the names of their categories, each with the tag of its own. @default 'category'
   */
  order?: QuestionOrder;
  /**
   * The orders the user can choose from. With fewer than two, or fewer than two questions, there is no choice. @default []
   */
  orders?: ReadonlyArray<QuestionOrder>;
  /**
   * Callback for when the user chooses an order.
   */
  onOrder?: (order: QuestionOrder) => void;
  /**
   * Callback for when the user presses the marker of an entity. @default undefined
   */
  onOpenEntity?: (entity: MaybeWrappedEntityVariant) => void;
};
