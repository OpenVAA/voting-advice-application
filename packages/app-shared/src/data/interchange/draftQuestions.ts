/**
 * The questions that take no answers yet: those that are drafts themselves or whose category is one.
 * @param categories - The question categories, as interchange items.
 * @param questions - The questions, as interchange items.
 * @returns The external ids of the draft questions.
 */
export function draftQuestionIds(
  categories: ReadonlyArray<Readonly<Record<string, unknown>>>,
  questions: ReadonlyArray<Readonly<Record<string, unknown>>>
): ReadonlySet<string> {
  const drafts = new Set(categories.filter(({ draft }) => draft === true).map(({ external_id }) => external_id));
  return new Set(
    questions
      .filter(({ draft, category }) => draft === true || drafts.has(category))
      .map(({ external_id }) => external_id as string)
  );
}
