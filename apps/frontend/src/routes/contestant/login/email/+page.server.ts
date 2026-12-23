/**
 * # The sign-in screen's server load and action
 *
 * The load returns no data: it is what brings a client-side navigation to this page to the request hook.
 *
 * The action is the apps' shared password sign-in action with the Contestant App's home and log label and the grant shapes of `signInGrants`.
 *
 * Tested in `page.server.test.ts`.
 */

import { ADMIN_GRANTS, CONTESTANT_GRANTS } from '#lib/auth/index.ts';
import { passwordLoginAction } from '#lib/server/auth/passwordLoginAction.ts';
import { projectResolution } from '#lib/server/project/resolution.ts';

/**
 * Returns no data. It exists so that a client-side navigation to this page sends a request the request hook sees, which sends a caller with a session to the app's home; see `appGates.ts`.
 *
 * @returns An empty object.
 */
export function load(): Record<string, never> {
  return {};
}

/**
 * The grant shapes this page signs in: the Contestant App's, and when the Admin App is served on another host its own too. A session belongs to one host, so an administrator who opens a contestant in the Contestant App signs in here, on the project's host. The shapes are matched against the grants that reach this project, so an administrator of another project is refused.
 * @returns The grant shapes.
 */
function signInGrants() {
  return projectResolution().mode === 'host' ? [...CONTESTANT_GRANTS, ...ADMIN_GRANTS] : CONTESTANT_GRANTS;
}

export const actions = {
  default: passwordLoginAction({
    allowedGrants: signInGrants,
    home: 'ContestantAppHome',
    logLabel: 'Contestant sign-in'
  })
};
