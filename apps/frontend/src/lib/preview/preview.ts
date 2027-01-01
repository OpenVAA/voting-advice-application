import type { DynamicSettings } from '@openvaa/app-shared';

/**
 * Why a visitor sees an app the public may not: they administer or edit the project. `null` for everybody else.
 */
export type Preview = {
  /** What lets the visitor in: a grant that opens the Admin App. */
  by: 'grant';
  /** Whether the Voter App is open to everybody. */
  voterAppOpen: boolean;
  /** The address of the project's Admin App home: a path, or an absolute URL when another host serves it. */
  adminHref: string;
} | null;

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
  const open = app === 'voter' ? preview.voterAppOpen : appSettings.access?.contestantApp !== false;
  return open ? undefined : 'closed';
}
