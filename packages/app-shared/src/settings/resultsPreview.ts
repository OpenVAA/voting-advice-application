/**
 * The parts a results preview item can show beside the entity, in display order. A stored setting may name parts a reader does not know; {@link resolveResultsPreview} drops them.
 * - `score`: the match score
 */
export const RESULTS_PREVIEW_CONTENTS = ['score'] as const;

/**
 * A part a results preview item can show, see {@link RESULTS_PREVIEW_CONTENTS}.
 */
export type ResultsPreviewContent = (typeof RESULTS_PREVIEW_CONTENTS)[number];

/**
 * The entity types a results preview can list.
 */
export const RESULTS_PREVIEW_ENTITY_TYPES = ['candidate', 'organization'] as const;

/**
 * An entity type a results preview can list, see {@link RESULTS_PREVIEW_ENTITY_TYPES}.
 */
export type ResultsPreviewEntityType = (typeof RESULTS_PREVIEW_ENTITY_TYPES)[number];

/**
 * The largest number of entities a results preview lists.
 */
export const RESULTS_PREVIEW_MAX = 10;

/**
 * The number of entities a results preview lists when its setting gives no usable number.
 */
export const RESULTS_PREVIEW_DEFAULT_NUM_RESULTS = 3;

/**
 * The results preview setting: a short list of the voter's best-matching entities shown on the question pages while they answer. Match percentages shown after only a few answers can anchor or steer the voter, which is why the preview is off by default and `contents: []` lists the entities without their scores.
 */
export type ResultsPreviewSettings = {
  /**
   * Whether the preview is shown.
   */
  enabled: boolean;
  /**
   * The entity type the preview lists.
   */
  entityType: ResultsPreviewEntityType;
  /**
   * The number of entities listed, an integer from 1 to {@link RESULTS_PREVIEW_MAX}.
   */
  numResults: number;
  /**
   * The number of answers after which the preview lists entities. It is never below `matching.minimumAnswers`, which it equals when absent.
   */
  minimumAnswers?: number;
  /**
   * The parts each listed entity shows beside its name, see {@link RESULTS_PREVIEW_CONTENTS}.
   */
  contents: Array<ResultsPreviewContent>;
  /**
   * Whether the preview starts open. An open preview lists entities once the voter has given enough answers; a closed one stays closed until the voter opens it.
   */
  initiallyOpen: boolean;
};

/**
 * A results preview setting resolved for use: enabled, with an integer number of results within bounds, a threshold no lower than `matching.minimumAnswers` and only known content parts.
 */
export type ResolvedResultsPreview = Omit<ResultsPreviewSettings, 'enabled' | 'minimumAnswers'> & {
  /**
   * The number of answers after which the preview lists entities.
   */
  minimumAnswers: number;
};

/**
 * Resolve the results preview setting for use.
 * @param resultsPreview - The `questions.resultsPreview` setting
 * @param minimumAnswers - The `matching.minimumAnswers` setting
 * @returns `undefined` when the preview is disabled or absent; otherwise the setting with `numResults` floored and clamped to 1–{@link RESULTS_PREVIEW_MAX} (a non-finite one becomes {@link RESULTS_PREVIEW_DEFAULT_NUM_RESULTS}), the preview's `minimumAnswers` lifted to `matching.minimumAnswers`, unknown content parts dropped, and the defaults `candidate`, `['score']` and initially open for absent members
 */
export function resolveResultsPreview({
  resultsPreview,
  minimumAnswers
}: {
  resultsPreview?: Partial<ResultsPreviewSettings>;
  minimumAnswers: number;
}): ResolvedResultsPreview | undefined {
  if (!resultsPreview?.enabled) return undefined;
  const requested = resultsPreview.numResults;
  const numResults =
    typeof requested === 'number' && Number.isFinite(requested)
      ? Math.min(Math.max(Math.floor(requested), 1), RESULTS_PREVIEW_MAX)
      : RESULTS_PREVIEW_DEFAULT_NUM_RESULTS;
  const contents = (resultsPreview.contents ?? ['score']).filter((part): part is ResultsPreviewContent =>
    (RESULTS_PREVIEW_CONTENTS as ReadonlyArray<string>).includes(part)
  );
  return {
    entityType: resultsPreview.entityType ?? 'candidate',
    numResults,
    minimumAnswers: Math.max(resultsPreview.minimumAnswers ?? minimumAnswers, minimumAnswers),
    contents,
    initiallyOpen: resultsPreview.initiallyOpen ?? true
  };
}
