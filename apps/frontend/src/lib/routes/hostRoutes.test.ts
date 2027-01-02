/**
 * The hosts every route id is served on: the listed cases, segment-exact matching, and totality over the route tree.
 *
 * @vitest-environment node
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { routeHosts } from './hostRoutes';
import type { RouteHosts } from './hostRoutes';

const ROUTE_TREE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'routes');

/** The files that make a directory a route: a page, an endpoint or a layout. */
const ROUTE_FILE = /^\+(page\.svelte|page\.server\.ts|page\.ts|server\.ts|layout(\.server)?\.ts|layout\.svelte)$/;

/**
 * The route id of every directory under the route tree that holds a route file, the root excepted.
 * @returns The ids, sorted.
 */
function routeIdsOnDisk(): Array<string> {
  const ids = new Set<string>();
  function walk(directory: string): void {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules') walk(absolute);
      } else if (ROUTE_FILE.test(entry.name) && directory !== ROUTE_TREE_ROOT) {
        ids.add(`/${path.relative(ROUTE_TREE_ROOT, directory).split(path.sep).join('/')}`);
      }
    }
  }
  walk(ROUTE_TREE_ROOT);
  return [...ids].sort();
}

describe('routeHosts', () => {
  it.each<[string | null, RouteHosts | undefined]>([
    ['/(voters)', 'tenant'],
    ['/(voters)/(located)/results', 'tenant'],
    ['/contestant', 'tenant'],
    ['/contestant/(protected)/settings', 'tenant'],
    ['/api/oidc/callback', 'tenant'],
    ['/api/oidc/authorize', 'tenant'],
    ['/api/oidc/central-callback', 'deployment'],
    ['/api/oidc/central-callback/x', 'tenant'],
    ['/api/usage', 'tenant'],
    ['/api/address-ids', 'tenant'],
    ['/api/voter-session', 'tenant'],
    ['/api/contestant/identity-provider', 'tenant'],
    ['/admin', 'deployment'],
    ['/admin/login', 'deployment'],
    ['/admin/[[project=uuid]]/(protected)', 'deployment'],
    ['/admin/[[project=uuid]]/(protected)/questions', 'deployment'],
    ['/api/admin/[[project=uuid]]/jobs/active', 'deployment'],
    ['/api/ext/[extEndpoint=extPage]/[...extRest]', 'deployment'],
    ['/[x+2e]well-known/oauth-protected-resource/[...resource]', 'deployment'],
    ['/auth/confirm', 'any'],
    ['/api/auth/callback', 'any'],
    ['/api/client-error', 'any'],
    ['/api/diagnostics', 'any'],
    [null, 'any'],
    ['/api/health', 'hostless'],
    ['/administrator', undefined],
    ['/api/healthz', undefined],
    ['/contestantx', undefined],
    ['/api/usage/x', undefined],
    ['/auth/confirmx', undefined],
    ['/auth', undefined],
    ['/api', undefined],
    ['/new-root/x', undefined]
  ])('%s is served on %s', (routeId, expected) => {
    expect(routeHosts(routeId)).toBe(expected);
  });

  const routeIds = routeIdsOnDisk();

  it(`gives every one of the ${routeIds.length} route ids under src/routes its hosts`, () => {
    expect(routeIds.length).toBeGreaterThan(50);
    expect(routeIds.filter((id) => routeHosts(id) === undefined)).toEqual([]);
  });
});
