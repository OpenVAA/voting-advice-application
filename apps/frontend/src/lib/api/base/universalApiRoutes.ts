import { EXTENSION_ROUTE_SEGMENT } from '../../../../extensionContract.js';

/**
 * The root of all api routes.
 * `isApiRoute` in `#lib/routes/index.ts` reads it, so the request hook can skip API endpoints.
 */
export const API_ROOT = '/api';

/** The root of the endpoints a downstream adds. */
export const EXTENSION_API_ROOT = `${API_ROOT}/${EXTENSION_ROUTE_SEGMENT}`;

/**
 * Api routes that are used by the universal adapters.
 */
export const UNIVERSAL_API_ROUTES = {
  logout: `${API_ROOT}/auth/logout`,
  secondFactorRefused: `${API_ROOT}/auth/second-factor-refused`,
  identityProviderRegistration: `${API_ROOT}/contestant/identity-provider`,

  // One Command of the Contestant App.
  contestantAppCommand: `${API_ROOT}/contestant/commands/[command]`,

  // One Command of the Admin App. The optional `project` segment is as in the job routes below.
  adminCommand: `${API_ROOT}/admin/[[project=uuid]]/commands/[command]`,

  // Job management routes for the Admin App. The optional `project` segment names the project on the central host and is absent in `single` mode.
  jobsActive: `${API_ROOT}/admin/[[project=uuid]]/jobs/active`,
  jobsPast: `${API_ROOT}/admin/[[project=uuid]]/jobs/past`,
  jobProgress: `${API_ROOT}/admin/[[project=uuid]]/jobs/single/[jobId]/progress`
} as const;
