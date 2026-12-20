/**
 * Tests for `oidcRedirectUri`: the request's own callback in `single` mode, the central host's callback in `host` mode.
 *
 * @vitest-environment node
 */

import { describe, expect, it } from 'vitest';
import { ROUTE } from '#lib/routes/route.ts';
import { oidcRedirectUri } from './oidcRedirectUri';
import type { ProjectResolutionConfig } from '#lib/server/project/resolution.ts';

const SINGLE: ProjectResolutionConfig = { mode: 'single', pinnedProjectId: '00000000-0000-0000-0000-000000000001' };

/** A host-mode configuration whose central host is `centralHost`. */
function hostMode(centralHost: string): ProjectResolutionConfig {
  return { mode: 'host', deploymentHosts: new Set([centralHost, 'other.example']) };
}

describe('ROUTE.ContestantAppIdentityProviderCentralCallback', () => {
  it('is the central callback path beside the tenant one', () => {
    expect(ROUTE.ContestantAppIdentityProviderCentralCallback).toBe('/api/oidc/central-callback');
    expect(ROUTE.ContestantAppIdentityProviderCallback).toBe('/api/oidc/callback');
  });
});

describe('oidcRedirectUri', () => {
  it.each([
    ['https://vaali.example.org/x?y', 'https://vaali.example.org/api/oidc/callback'],
    ['http://localhost:5173/api/oidc/authorize', 'http://localhost:5173/api/oidc/callback']
  ])('answers the request origin’s own callback in single mode for %s', (url, expected) => {
    expect(oidcRedirectUri({ resolution: SINGLE, url: new URL(url) })).toBe(expected);
  });

  it.each([
    [
      'https://t1.zone.example/api/oidc/authorize',
      'admin.zone.example',
      'https://admin.zone.example/api/oidc/central-callback'
    ],
    [
      'http://e2e.localhost:5173/api/oidc/authorize',
      'admin.localhost',
      'http://admin.localhost:5173/api/oidc/central-callback'
    ]
  ])('answers the central host’s callback in host mode for %s', (url, centralHost, expected) => {
    expect(oidcRedirectUri({ resolution: hostMode(centralHost), url: new URL(url) })).toBe(expected);
  });

  it('answers the same callback for every tenant host in host mode', () => {
    const resolution = hostMode('admin.zone.example');
    const first = oidcRedirectUri({ resolution, url: new URL('https://t1.zone.example/api/oidc/authorize') });
    const second = oidcRedirectUri({ resolution, url: new URL('https://t2.zone.example/api/oidc/authorize') });
    expect(first).toBe(second);
  });
});
