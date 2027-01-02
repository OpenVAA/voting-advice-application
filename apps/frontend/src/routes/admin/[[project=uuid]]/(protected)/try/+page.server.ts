/** Trying the apps: the project's test candidates and parties, and the addresses its two other apps are opened at. */

import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { ROUTE } from '#lib/routes/index.ts';
import { contestantAppOrigin } from '#lib/server/project/appOrigins.ts';

export async function load({ fetch, locals, parent, untrack, url }) {
  const { admitted } = await parent();
  if (!admitted || locals.projectId === undefined) return { tests: null, appOrigin: null, voterAppHref: null };
  const writer = createAdminWriter({ fetch, locals });
  const [tests, origin] = await Promise.all([
    writer.listTestContestants(),
    contestantAppOrigin({ url, untrack }, () => writer.getPrimaryHost())
  ]);
  return {
    tests: tests.type === 'success' ? { organizations: tests.organizations, candidates: tests.candidates } : null,
    appOrigin: origin,
    voterAppHref: origin === null ? null : `${origin}${ROUTE.Preview}`
  };
}
