import { ROUTE } from '#lib/routes/index.ts';
import type { FeatureKeyword, GrantPermission, PlanFeature } from '@openvaa/app-shared';
import type { IconName } from '#lib/components/icon/index.ts';
import type { Route, RouteOptions } from '#lib/routes/index.ts';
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

/** The groups the Admin App's pages are listed under, in their order. */
export const ADMIN_PAGE_GROUPS = ['support', 'contestants', 'configuration', 'content', 'tools'] as const;

/** One of `ADMIN_PAGE_GROUPS`. */
export type AdminPageGroup = (typeof ADMIN_PAGE_GROUPS)[number];

/** A page of one of the Admin App's features. */
export type AdminFeaturePage = {
  route: Route;
  /** The route's params that tell the page from another of the same route. */
  params?: Readonly<Record<string, string>>;
  titleKey: TranslationKey;
  icon: IconName;
  group: AdminPageGroup;
  /** The permission on the project without which the page shows nothing. */
  permission: GrantPermission;
  /** The project feature the page needs. Unset for a page every project has. */
  feature?: PlanFeature;
  /** Whether Home and the menu leave the page out. It is reached from another page. */
  unlisted?: true;
};

/** What decides which pages are listed, as the protected load answers it. */
export type AdminPageAccess = {
  /** The feature keywords known to be disabled for the project. One whose state could not be read is not among them, so its pages stay listed. */
  disabledFeatures?: ReadonlyArray<FeatureKeyword>;
  /** The features the project's plan leaves out. */
  withheldFeatures?: ReadonlyArray<PlanFeature>;
  /** The caller's permissions on the project. When they could not be read, no page is left out for want of one: the database decides the access. */
  permissions?: ReadonlyArray<GrantPermission> | null;
};

/**
 * The pages of the Admin App's features, in the order they are listed in within their group.
 */
export const ADMIN_FEATURE_PAGES: ReadonlyArray<AdminFeaturePage> = [
  {
    route: 'AdminAppPendingTasks',
    titleKey: 'adminApp.pendingTasks.title',
    icon: 'info',
    group: 'support',
    permission: 'project.edit_entities'
  },
  {
    route: 'AdminAppSupport',
    titleKey: 'adminApp.support.title',
    icon: 'feedback',
    group: 'support',
    permission: 'feedback.read'
  },
  {
    route: 'AdminAppMailings',
    titleKey: 'adminApp.mailings.title',
    icon: 'mail',
    group: 'support',
    permission: 'project.edit_entities'
  },
  {
    route: 'AdminAppContestantList',
    params: { entityType: 'candidate' },
    titleKey: 'adminApp.contestants.lists.candidate.title',
    icon: 'candidates',
    group: 'contestants',
    permission: 'project.edit_entities'
  },
  {
    route: 'AdminAppContestantList',
    params: { entityType: 'organization' },
    titleKey: 'adminApp.contestants.lists.organization.title',
    icon: 'organization',
    group: 'contestants',
    permission: 'project.edit_entities'
  },
  {
    route: 'AdminAppAlliances',
    titleKey: 'adminApp.entities.alliances.title',
    icon: 'alliance',
    group: 'contestants',
    permission: 'project.edit_entities'
  },
  {
    route: 'AdminAppFactions',
    titleKey: 'adminApp.entities.factions.title',
    icon: 'list',
    group: 'contestants',
    permission: 'project.edit_entities',
    unlisted: true
  },
  {
    route: 'AdminAppOfficialList',
    titleKey: 'adminApp.officialList.title',
    icon: 'checkAll',
    group: 'contestants',
    permission: 'nomination.confirm',
    unlisted: true
  },
  {
    route: 'AdminAppSettings',
    titleKey: 'adminApp.settings.title',
    icon: 'settings',
    group: 'configuration',
    permission: 'project.edit_app_settings'
  },
  {
    route: 'AdminAppElections',
    titleKey: 'adminApp.structure.elections.title',
    icon: 'election',
    group: 'configuration',
    permission: 'project.edit_structure'
  },
  {
    route: 'AdminAppConstituencyGroups',
    titleKey: 'adminApp.structure.constituencyGroups.title',
    icon: 'constituency',
    group: 'configuration',
    permission: 'project.edit_structure',
    unlisted: true
  },
  {
    route: 'AdminAppConstituencies',
    titleKey: 'adminApp.structure.constituencies.title',
    icon: 'constituency',
    group: 'configuration',
    permission: 'project.edit_structure'
  },
  {
    route: 'AdminAppQuestions',
    titleKey: 'adminApp.questions.title',
    icon: 'opinion',
    group: 'content',
    permission: 'project.edit_questions'
  },
  {
    route: 'AdminAppTexts',
    titleKey: 'adminApp.texts.title',
    icon: 'language',
    group: 'content',
    permission: 'project.edit_app_settings'
  },
  {
    route: 'AdminAppBranding',
    titleKey: 'adminApp.branding.title',
    icon: 'photo',
    group: 'content',
    permission: 'project.edit_app_settings'
  },
  {
    route: 'AdminAppTryApps',
    titleKey: 'adminApp.tryApps.title',
    icon: 'show',
    group: 'tools',
    permission: 'project.edit_entities'
  },
  {
    route: 'AdminAppProjectFile',
    titleKey: 'adminApp.project.transfer.title',
    icon: 'download',
    group: 'tools',
    permission: 'project.edit_structure'
  },
  {
    route: 'AdminAppJobs',
    titleKey: 'adminApp.jobs.title',
    icon: 'replay',
    group: 'tools',
    permission: 'project.edit_questions'
  },
  {
    route: 'AdminAppQuestionInfoGeneration',
    titleKey: 'adminApp.questionInfo.title',
    icon: 'create',
    group: 'tools',
    permission: 'project.edit_questions',
    feature: 'llm'
  },
  {
    route: 'AdminAppArgumentCondensation',
    titleKey: 'adminApp.argumentCondensation.title',
    icon: 'create',
    group: 'tools',
    permission: 'project.edit_questions',
    feature: 'llm'
  }
];

/**
 * The permission a page of the Admin App needs, for a server load that checks it.
 * @param route - The page's route.
 * @returns The `permission` of its entry in `ADMIN_FEATURE_PAGES`.
 * @throws For a route that is not in the list.
 */
export function pagePermission(route: Route): GrantPermission {
  const page = ADMIN_FEATURE_PAGES.find((candidate) => candidate.route === route);
  if (!page) throw new Error(`Not a page of ADMIN_FEATURE_PAGES: ${route}`);
  return page.permission;
}

/**
 * The address of a page of `ADMIN_FEATURE_PAGES`, as `getRoute` and `buildRoute` take it.
 * @param page - The page.
 */
export function pageRoute({ route, params }: Pick<AdminFeaturePage, 'route' | 'params'>): RouteOptions {
  return params ? { route, ...params } : route;
}

/**
 * The section a page of the Admin App belongs to.
 * @param routeId - The page's route id, as `page.route.id` gives it.
 * @param params - The page's params, as `page.params` gives them, which tell apart the sections of one route.
 * @returns The entry of `ADMIN_FEATURE_PAGES` whose route the page is or stands below; `undefined` for a page of no section.
 */
export function pageSection(
  routeId: string | null | undefined,
  params: Record<string, string | undefined> = {}
): AdminFeaturePage | undefined {
  if (!routeId) return undefined;
  let found: AdminFeaturePage | undefined;
  for (const candidate of ADMIN_FEATURE_PAGES) {
    const root = ROUTE[candidate.route];
    if (routeId !== root && !routeId.startsWith(`${root}/`)) continue;
    if (Object.entries(candidate.params ?? {}).some(([name, value]) => params[name] !== value)) continue;
    if (!found || root.length > ROUTE[found.route].length) found = candidate;
  }
  return found;
}

/**
 * The icon of the section a page of the Admin App belongs to.
 * @param routeId - The page's route id, as `page.route.id` gives it.
 * @param params - The page's params.
 * @returns The `icon` of the page's section; `undefined` for a page of no section.
 */
export function pageIcon(
  routeId: string | null | undefined,
  params?: Record<string, string | undefined>
): IconName | undefined {
  return pageSection(routeId, params)?.icon;
}

/**
 * The page above a page of the Admin App.
 * @param routeId - The page's route id, as `page.route.id` gives it.
 * @param params - The page's params.
 * @returns Home for a section's own page, the section for a page below it; `undefined` for a page of no section.
 */
export function pageAbove(
  routeId: string | null | undefined,
  params?: Record<string, string | undefined>
): { route: RouteOptions; titleKey: TranslationKey } | undefined {
  const section = pageSection(routeId, params);
  if (!section) return undefined;
  return routeId === ROUTE[section.route]
    ? { route: 'AdminAppHome', titleKey: 'adminApp.common.home' }
    : { route: pageRoute(section), titleKey: section.titleKey };
}

/**
 * The entries of `ADMIN_FEATURE_PAGES` offered to the caller.
 * @param access - The protected load's answer, usually `page.data`.
 * @returns The pages that need no disabled feature and no permission the caller is known to lack, in the same order.
 */
export function getOfferedFeaturePages({
  disabledFeatures = [],
  withheldFeatures = [],
  permissions
}: AdminPageAccess): ReadonlyArray<AdminFeaturePage> {
  const missing: ReadonlyArray<PlanFeature> = [...disabledFeatures, ...withheldFeatures];
  return ADMIN_FEATURE_PAGES.filter(
    ({ feature, permission }) =>
      (!feature || !missing.includes(feature)) && (!permissions || permissions.includes(permission))
  );
}

/**
 * The offered pages by group.
 * @param access - The protected load's answer, usually `page.data`.
 * @returns Each group with an offered, listed page, in the order of `ADMIN_PAGE_GROUPS`, with its heading's translation key.
 */
export function getOfferedPageGroups(
  access: AdminPageAccess
): Array<{ group: AdminPageGroup; titleKey: TranslationKey; pages: ReadonlyArray<AdminFeaturePage> }> {
  const offered = getOfferedFeaturePages(access);
  return ADMIN_PAGE_GROUPS.map((group) => ({
    group,
    titleKey: `adminApp.common.groups.${group}` as const,
    pages: offered.filter((page) => page.group === group && !page.unlisted)
  })).filter(({ pages }) => pages.length > 0);
}
