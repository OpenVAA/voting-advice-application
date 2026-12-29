/**
 * The root of all api routes.
 * `isApiRoute` in `#lib/routes/index.ts` reads it, so the request hook can skip API endpoints.
 */
export const API_ROOT = '/api';

/**
 * Api routes that are used by the universal adapters.
 */
export const UNIVERSAL_API_ROUTES = {
  logout: `${API_ROOT}/auth/logout`,
  secondFactorRefused: `${API_ROOT}/auth/second-factor-refused`,
  identityProviderRegistration: `${API_ROOT}/contestant/identity-provider`,

  // Job management routes for the Admin App. The optional `project` segment names the project on the central host and is absent in `single` mode.
  jobsActive: `${API_ROOT}/admin/[[project=uuid]]/jobs/active`,
  jobsPast: `${API_ROOT}/admin/[[project=uuid]]/jobs/past`,
  jobProgress: `${API_ROOT}/admin/[[project=uuid]]/jobs/single/[jobId]/progress`,
  jobAbort: `${API_ROOT}/admin/[[project=uuid]]/jobs/single/[jobId]/abort`,
  jobAbortAll: `${API_ROOT}/admin/[[project=uuid]]/jobs/abort-all`
} as const;
