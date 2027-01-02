/** Trying the apps: the project's test candidates and parties, its preview links, and the addresses its two other apps are opened at. */

import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { ROUTE } from '#lib/routes/index.ts';
import { contestantAppOrigin } from '#lib/server/project/appOrigins.ts';

export async function load({ fetch, locals, parent, untrack, url }) {
  const { admitted } = await parent();
  if (!admitted || locals.projectId === undefined)
    return { testContestants: null, links: null, contestantAppOrigin: null, voterAppHref: null };
  const writer = createAdminWriter({ fetch, locals });
  const [tests, links, origin] = await Promise.all([
    writer.listTestContestants(),
    writer.listPreviewLinks(),
    contestantAppOrigin({ url, untrack }, () => writer.getPrimaryHost())
  ]);
  return {
    testContestants:
      tests.type === 'success' ? { organizations: tests.organizations, candidates: tests.candidates } : null,
    links: links.type === 'success' ? links.links : null,
    contestantAppOrigin: origin,
    voterAppHref: origin === null ? null : `${origin}${ROUTE.AppPreview}`
  };
}
