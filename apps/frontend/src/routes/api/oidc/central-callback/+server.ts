/**
 * The identity provider's one registered callback in `host` mode, served on the central host: it sends the browser on to the tenant host the signed state names, where the code is exchanged. See phase 272.
 *
 * It answers 404 in `single` mode, on any host that is not a deployment host, and when `IDENTITY_CALLBACK_SERVER_SECRET` is unset, before the state is read. Otherwise the decision in `centralRelay.ts` runs: a relay is a 303 to the tenant's callback carrying only `code`, `state` and `error`; a refusal is a bare 400, or 503 when the host lookup could not be read, with no body. Neither is cached. Each relay and refusal writes one log line naming the request's host, the return host once known and the state's project once it verified.
 */

import { log } from '@openvaa/app-shared';
import { redirect } from '@sveltejs/kit';
import { decideCentralRelay } from '#lib/server/auth/centralRelay.ts';
import { verifyOidcState } from '#lib/server/auth/oidcState.ts';
import { constants } from '#lib/server/constants.ts';
import { refuse } from '#lib/server/http/refuse.ts';
import { normaliseHost } from '#lib/server/project/hostName.ts';
import { hostProjects } from '#lib/server/project/hostProjectMemo.ts';
import { projectResolution } from '#lib/server/project/resolution.ts';
import type { RequestEvent } from '@sveltejs/kit';

const NO_STORE = 'no-store';

export async function GET({ url, locals, setHeaders }: RequestEvent): Promise<Response> {
  const resolution = projectResolution();
  const secret = constants.IDENTITY_CALLBACK_SERVER_SECRET;
  if (resolution.mode !== 'host' || locals.hostClass !== 'deployment' || secret.trim() === '') return refuse(404);

  const decision = await decideCentralRelay({
    requestUrl: url,
    deploymentHosts: resolution.deploymentHosts,
    verify: (state) => verifyOidcState(secret, state, { allowExpired: true }),
    resolveHost: (host) => hostProjects.resolve(host)
  });

  const requestHost = normaliseHost(url.host);
  if (decision.kind === 'relay') {
    log.info('The identity provider’s return was relayed to its tenant host.', {
      outcome: 'relay',
      host: requestHost,
      returnHost: decision.host,
      project: decision.projectId
    });
    setHeaders({ 'cache-control': NO_STORE });
    // The decision has checked the target, so this one origin is allowed and no other.
    redirect(303, decision.location, { external: [new URL(decision.location).origin] });
  }

  log.warn('The identity provider’s return was refused on the central host.', {
    outcome: 'refuse',
    reason: decision.reason,
    status: decision.status,
    host: requestHost,
    ...(decision.host === undefined ? {} : { returnHost: decision.host }),
    ...(decision.projectId === undefined ? {} : { project: decision.projectId })
  });
  const response = refuse(decision.status);
  response.headers.set('cache-control', NO_STORE);
  return response;
}
