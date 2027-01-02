import { contestantAppClosed } from '#lib/contestant/utils/registrationOffer.ts';
import { isAdminRoute } from '#lib/routes/appGates.ts';
import { isContestantRoute, ROUTE } from '#lib/routes/route.ts';
import type { DynamicSettings } from '@openvaa/app-shared';

/** The request header in which the database is given the secret of a preview link. */
export const PREVIEW_HEADER = 'x-openvaa-preview';

/** How many days a preview link can be made to work. */
export const PREVIEW_LINK_DAYS = [1, 7, 30] as const;

/** The longest name of a preview link. */
export const MAX_PREVIEW_LINK_NAME = 80;

/** The most preview links a project holds. */
export const MAX_PREVIEW_LINKS = 10;

/** The shape of a link's secret. */
export const PREVIEW_SECRET_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;

/**
 * Why a visitor sees an app the public may not: they administer or edit the project, which opens both apps to them, or they opened a preview link of it, which opens the Voter App alone.
 */
export type AppPreview =
  | {
      /** What lets the visitor in: a grant that opens the Admin App. */
      by: 'grant';
      /** Whether the Voter App is open to everybody. */
      voterAppOpenWithoutPreview: boolean;
      /** The address of the project's Admin App home: a path, or an absolute URL when another host serves it. */
      adminHref: string;
    }
  | {
      /** What lets the visitor in: a preview link they opened. */
      by: 'link';
      voterAppOpenWithoutPreview: boolean;
    };

/**
 * The headers a database client sends for a visitor who opened a preview link.
 * @param secret - The value of `COOKIE.preview`, if the request or the document has one.
 * @returns The header with the secret, or none for no secret and for a value that cannot be one.
 */
export function previewHeaders(secret: string | null | undefined): Record<string, string> {
  return secret && PREVIEW_SECRET_PATTERN.test(secret) ? { [PREVIEW_HEADER]: secret } : {};
}

/** An app a visitor may preview. */
export type PreviewedApp = 'voter' | 'contestant';

/** Why the public does not see an app. */
export type PreviewReason = 'maintenance' | 'closed';

/**
 * Whether what lets the visitor in opens the app to them: a grant opens both apps, a preview link the Voter App alone.
 * @param preview - The request's preview fact, if it has one.
 * @param app - The app.
 */
export function previewAdmits(preview: AppPreview | null | undefined, app: PreviewedApp): preview is AppPreview {
  return !!preview && (preview.by === 'grant' || app === 'voter');
}

/**
 * The app a page outside the Admin App belongs to: the Contestant App, or else the Voter App.
 * @param routeId - The page's route id, if it has one.
 */
export function previewedAppOf(routeId: string | null | undefined): PreviewedApp {
  return isContestantRoute(routeId ?? '') ? 'contestant' : 'voter';
}

/**
 * Why the public does not see the app a previewer is shown, or `undefined` when nothing is previewed: the public sees the app too, or the preview does not open it.
 * @param preview - The request's preview fact, if it has one.
 * @param app - The app the page belongs to.
 * @param appSettings - The project's settings, as the previewer reads them.
 * @returns Maintenance before the app's own closing.
 */
export function appPreviewReason(
  preview: AppPreview | null | undefined,
  app: PreviewedApp,
  appSettings: Pick<DynamicSettings, 'access'>
): PreviewReason | undefined {
  if (!previewAdmits(preview, app)) return undefined;
  if (appSettings.access?.underMaintenance === true) return 'maintenance';
  const open = app === 'voter' ? preview.voterAppOpenWithoutPreview : !contestantAppClosed(appSettings);
  return open ? undefined : 'closed';
}

/**
 * What a visitor previews on a page: the app and why the public does not see it, or `undefined` when nothing is previewed there. A page that is open to everybody whatever is closed, one of the Admin App or the confirm page of mailed links, previews nothing.
 * @param preview - The request's preview fact, if it has one.
 * @param routeId - The page's route id, if it has one.
 * @param appSettings - The project's settings, as the previewer reads them.
 */
export function previewOfPage(
  preview: AppPreview | null | undefined,
  routeId: string | null | undefined,
  appSettings: Pick<DynamicSettings, 'access'>
): { app: PreviewedApp; reason: PreviewReason } | undefined {
  if (isAdminRoute(routeId ?? '') || routeId === ROUTE.AuthConfirm) return undefined;
  const app = previewedAppOf(routeId);
  const reason = appPreviewReason(preview, app, appSettings);
  return reason && { app, reason };
}
