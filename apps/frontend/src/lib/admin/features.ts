import type { IconName } from '#lib/components/icon/index.ts';
import type { Route } from '#lib/routes/index.ts';
import type { TranslationKey } from '#types/index.ts';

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
    route: 'AdminAppQuestionInfoGeneration'
  }
} as const;

/**
 * A utility const of just the names of all available features.
 */
export const ADMIN_FEATURES = Object.keys(ADMIN_FEATURE) as ReadonlyArray<AdminFeature>;

/**
 * The pages of the Admin App's features, in the order the navigation menu and the landing page list them.
 */
export const ADMIN_FEATURE_PAGES: ReadonlyArray<{ route: Route; titleKey: TranslationKey; icon: IconName }> = [
  { route: 'AdminAppContestants', titleKey: 'adminApp.contestants.title', icon: 'list' },
  { route: 'AdminAppPendingTasks', titleKey: 'adminApp.pendingTasks.title', icon: 'list' },
  { route: 'AdminAppSupport', titleKey: 'adminApp.support.title', icon: 'feedback' },
  { route: 'AdminAppQuestions', titleKey: 'adminApp.questions.title', icon: 'list' },
  { route: 'AdminAppBranding', titleKey: 'adminApp.branding.title', icon: 'settings' },
  { route: 'AdminAppJobs', titleKey: 'adminApp.jobs.title', icon: 'list' },
  { route: 'AdminAppQuestionInfoGeneration', titleKey: 'adminApp.questionInfo.title', icon: 'create' },
  { route: 'AdminAppArgumentCondensation', titleKey: 'adminApp.argumentCondensation.title', icon: 'create' }
];
