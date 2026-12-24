import type { Id } from '@openvaa/core';
import type { EntityType } from '@openvaa/data';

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
export const RESULTS_PREVIEW_ENTITY_TYPES = ['candidate', 'organization'] as const satisfies ReadonlyArray<EntityType>;

/**
 * An entity type a results preview can list, see {@link RESULTS_PREVIEW_ENTITY_TYPES}.
 */
export type ResultsPreviewEntityType = (typeof RESULTS_PREVIEW_ENTITY_TYPES)[number];

/**
 * The largest number of entities a results preview lists.
 */
export const RESULTS_PREVIEW_MAX = 10;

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
   * The id of the election whose matches the preview shows when the voter has several. When it is unset, or the voter has not selected that election or it has no nominations of `entityType`, the preview shows the election whose results are in view, or else the first selected election with such nominations.
   */
  electionId?: Id;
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
 * A results preview setting resolved for use: enabled, with a number of results no larger than {@link RESULTS_PREVIEW_MAX}, a threshold no lower than `matching.minimumAnswers`, no empty election id and only known content parts.
 */
export type ResolvedResultsPreview = Omit<ResultsPreviewSettings, 'enabled' | 'minimumAnswers'> & {
  /**
   * The number of answers after which the preview lists entities.
   */
  minimumAnswers: number;
};

/**
 * Resolve the results preview setting for use.
 * @param resultsPreview - The `questions.resultsPreview` setting, merged over the shipped defaults
 * @param minimumAnswers - The `matching.minimumAnswers` setting
 * @returns `undefined` when the preview is disabled; otherwise the setting with `numResults` capped at {@link RESULTS_PREVIEW_MAX}, the preview's `minimumAnswers` lifted to `matching.minimumAnswers`, and an empty `electionId` and unknown content parts dropped
 */
export function resolveResultsPreview({
  resultsPreview,
  minimumAnswers
}: {
  resultsPreview: ResultsPreviewSettings;
  minimumAnswers: number;
}): ResolvedResultsPreview | undefined {
  const { enabled, electionId, ...preview } = resultsPreview;
  if (!enabled) return undefined;
  return {
    ...preview,
    ...(electionId ? { electionId } : {}),
    numResults: Math.min(preview.numResults, RESULTS_PREVIEW_MAX),
    minimumAnswers: Math.max(preview.minimumAnswers ?? minimumAnswers, minimumAnswers),
    contents: preview.contents.filter((part) => RESULTS_PREVIEW_CONTENTS.includes(part))
  };
}
