import type { AnyQuestionVariant, QuestionCategory } from '@openvaa/data';

/**
 * One category and the questions shown under it.
 */
export interface InfoQuestionGroup {
  category: QuestionCategory;
  questions: Array<AnyQuestionVariant>;
}

/**
 * Group questions under their categories.
 *
 * The groups follow the order of `categories`, and the questions in each group keep their order in `questions`. A category with no question has no group. A question whose category is not in `categories` is never dropped: it goes into a group of its own category, after the listed ones.
 * @param categories - The categories in the order their groups are shown.
 * @param questions - The questions to group.
 * @returns The non-empty groups.
 */
export function infoQuestionGroups({
  categories,
  questions
}: {
  categories: ReadonlyArray<QuestionCategory>;
  questions: ReadonlyArray<AnyQuestionVariant>;
}): Array<InfoQuestionGroup> {
  const groups = new Map<string, InfoQuestionGroup>();
  for (const category of categories) groups.set(category.id, { category, questions: [] });
  for (const question of questions) {
    const category = question.category;
    let group = groups.get(category.id);
    if (!group) {
      group = { category, questions: [] };
      groups.set(category.id, group);
    }
    group.questions.push(question);
  }
  return [...groups.values()].filter((group) => group.questions.length > 0);
}
