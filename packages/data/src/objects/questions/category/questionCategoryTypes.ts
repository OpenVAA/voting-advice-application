/**
 * The types of question categories.
 */
export const QUESTION_CATEGORY_TYPE = {
  /**
   * A background question that is not normally used for matching.
   */
  Info: 'info',
  /**
   * An opinion question that is normally used for matching. The type of a category that does not specify one.
   */
  Opinion: 'opinion'
} as const;

/**
 * The types of question categories.
 */
export type QuestionCategoryType = (typeof QUESTION_CATEGORY_TYPE)[keyof typeof QUESTION_CATEGORY_TYPE];
