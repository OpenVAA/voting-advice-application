import type { DynamicSettings } from '@openvaa/app-shared';

/** The cookie that holds the secret of the preview link a visitor opened. Scripts read it: the browser's own requests to the database carry the secret. */
export const PREVIEW_COOKIE = 'openvaa-preview';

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
 * Why a visitor sees an app the public may not: they administer or edit the project, or they opened a preview link of it. `null` for everybody else.
 */
export type Preview =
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
    }
  | null;

/**
 * The headers a database client sends for a visitor who opened a preview link.
 * @param secret - The value of {@link PREVIEW_COOKIE}, if the request or the document has one.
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
 * Why the public does not see the app a previewer is shown, or `undefined` when the public sees it too and nothing is previewed.
 * @param preview - The request's preview fact.
 * @param app - The app the page belongs to.
 * @param appSettings - The project's settings, as the previewer reads them.
 * @returns Maintenance before the app's own closing.
 */
export function previewReason(
  preview: Preview | undefined,
  app: PreviewedApp,
  appSettings: Pick<DynamicSettings, 'access'>
): PreviewReason | undefined {
  if (!preview) return undefined;
  if (appSettings.access?.underMaintenance === true) return 'maintenance';
  const open = app === 'voter' ? preview.voterAppOpenWithoutPreview : appSettings.access?.contestantApp !== false;
  return open ? undefined : 'closed';
}
