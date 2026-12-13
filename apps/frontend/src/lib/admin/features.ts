import type { Route } from '#lib/routes/index.ts';

/**
 * A type that lists all features that are available in the Admin App
 */
export type AdminFeature = 'ArgumentCondensation' | 'QuestionInfoGeneration';

/**
 * Central registry for all feature-related info. Its keys are the `AdminFeature` names, which also identify a feature's jobs (`JobInfo.jobType`, `admin_jobs.job_type`).
 *
 * @example
 * ```ts
 * import { ADMIN_FEATURE } from '#lib/admin/features.ts';
 *
 * const argCondRoute = ADMIN_FEATURE.ArgumentCondensation.route; // used to navigate to the feature in the Admin App
 * ```
 */
export const ADMIN_FEATURE: Record<AdminFeature, { route: Route }> = {
  ArgumentCondensation: {
    route: 'AdminAppArgumentCondensation'
  },
  QuestionInfoGeneration: {
    route: 'AdminAppQuestionInfo'
  }
} as const;

/**
 * A utility const of just the names of all available features.
 */
export const ADMIN_FEATURES = Object.keys(ADMIN_FEATURE) as ReadonlyArray<AdminFeature>;
