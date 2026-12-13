import {
  effectiveFiltersApplyTo,
  OBJECT_TYPE,
  order,
  QUESTION_CATEGORY_TYPE,
  QuestionAndCategoryBase
} from '../../../internal';
import type {
  AnyQuestionVariant,
  Collection,
  DataAccessor,
  FilterTargets,
  QuestionCategoryData,
  QuestionCategoryType
} from '../../../internal';

/**
 * A collection of questions. All questions must have an associated category but may belong to many categories.
 */
export class QuestionCategory
  extends QuestionAndCategoryBase<QuestionCategoryData>
  implements DataAccessor<QuestionCategoryData>
{
  readonly objectType = OBJECT_TYPE.QuestionCategory;

  /**
   * The type of the question category. @defaultValue QUESTION_CATEGORY_TYPE.Opinion
   */
  get type(): QuestionCategoryType {
    return this.data.type ?? QUESTION_CATEGORY_TYPE.Opinion;
  }

  /**
   * Whether this is a category of background questions.
   */
  get isInfo(): boolean {
    return this.type === QUESTION_CATEGORY_TYPE.Info;
  }

  /**
   * Whether this is a category of opinion questions.
   */
  get isOpinion(): boolean {
    return this.type === QUESTION_CATEGORY_TYPE.Opinion;
  }

  /**
   * Get the questions in this category.
   */
  get questions(): Collection<AnyQuestionVariant> {
    return this.root.questions.filter((q) => q.category.id === this.id).sort(order);
  }

  /**
   * Get the questions in this category that match the given filter targets. A question matches when the intersection of this category's filters and its own matches the targets (see `effectiveFiltersApplyTo`), so a question whose filters contradict the category's matches nothing.
   * @param targets - The targets to check for
   * @param options.dontInherit - If set to true, only check the question's own filters, not the category's.
   */
  getApplicableQuestions(targets: FilterTargets, options?: { dontInherit?: boolean }): Collection<AnyQuestionVariant> {
    if (options?.dontInherit) return this.questions.filter((q) => q.appliesTo(targets, { dontInherit: true }));
    return this.questions.filter((q) => effectiveFiltersApplyTo({ category: this.data, question: q.data }, targets));
  }
}
