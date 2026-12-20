/**
 * The host class of every route id: the listed cases, segment-exact matching, and totality over the route tree.
 *
 * @vitest-environment node
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { routeHostClass } from './hostRoutes';
import type { HostRouteClass } from './hostRoutes';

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

describe('routeHostClass', () => {
  it.each<[string | null, HostRouteClass | undefined]>([
    ['/(voters)', 'tenant'],
    ['/(voters)/(located)/results', 'tenant'],
    ['/contestant', 'tenant'],
    ['/contestant/(protected)/settings', 'tenant'],
    ['/api/oidc/callback', 'tenant'],
    ['/api/oidc/authorize', 'tenant'],
    ['/api/oidc/central-callback', 'central'],
    ['/api/oidc/central-callback/x', 'tenant'],
    ['/api/usage', 'tenant'],
    ['/api/contestant/identity-provider', 'tenant'],
    ['/admin', 'central'],
    ['/admin/login', 'central'],
    ['/admin/[[project=uuid]]/(protected)', 'central'],
    ['/admin/[[project=uuid]]/(protected)/questions', 'central'],
    ['/api/admin/[[project=uuid]]/jobs/active', 'central'],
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
  ])('%s is %s', (routeId, expected) => {
    expect(routeHostClass(routeId)).toBe(expected);
  });

  const routeIds = routeIdsOnDisk();

  it(`gives every one of the ${routeIds.length} route ids under src/routes a class`, () => {
    expect(routeIds.length).toBeGreaterThan(50);
    expect(routeIds.filter((id) => routeHostClass(id) === undefined)).toEqual([]);
  });
});
