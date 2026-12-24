/**
 * # Admin App login page's server load and action
 *
 * The load is the apps' shared `signedOutReasonLoad`: it brings a client-side navigation to this page to the request hook, and answers why the visitor was sent here when the hook has just ended the session at the end of a logout count.
 *
 * The action is the apps' shared password sign-in action with the Admin App's grant shapes, home and log label. On a request with a project the gate reads the grants that reach that project, so it admits an admin grant on it, on its account or at global scope, or an editor grant on it, and refuses an admin of another project only. On the central host the request has no project, so the gate admits such a grant in any project, and the named-project handle then admits the user only to a project their grants reach.
 */

import { ADMIN_GRANTS } from '#lib/auth/index.ts';
import { signedOutReasonLoad } from '#lib/server/auth/accountLoads.ts';
import { passwordLoginAction } from '#lib/server/auth/passwordLoginAction.ts';

export const load = signedOutReasonLoad;

export const actions = {
  default: passwordLoginAction({ allowedGrants: ADMIN_GRANTS, home: 'AdminAppHome', logLabel: 'Admin login' })
};
