/**
 * Which project an Edge Function serves in each mode, and the origins its links start with.
 */

import { describe, expect, it, vi } from 'vitest';
import { linkOrigin, projectOrigin, readProjectResolution, resolveServedProject } from './servedProject.ts';

const PROJECT = 'abcdef00-0000-0000-0000-000000000001';
const OTHER = 'abcdef00-0000-0000-0000-000000000002';
const SITE = 'http://127.0.0.1:5173';
const ADMIN = 'http://admin.localhost:5173';

describe('readProjectResolution', () => {
  it('reads single mode when PROJECT_RESOLUTION is unset, with the lower-case uuid', () => {
    expect(
      readProjectResolution({
        projectResolution: undefined,
        publicProjectId: PROJECT.toUpperCase(),
        adminOrigin: undefined
      })
    ).toEqual({ mode: 'single', pinnedProjectId: PROJECT });
  });

  it('reads single mode when PROJECT_RESOLUTION is blank, without reading ADMIN_ORIGIN', () => {
    expect(
      readProjectResolution({ projectResolution: '  ', publicProjectId: PROJECT, adminOrigin: 'not a url' })
    ).toEqual({
      mode: 'single',
      pinnedProjectId: PROJECT
    });
  });

  it('reads single mode when PROJECT_RESOLUTION is `single`', () => {
    expect(
      readProjectResolution({ projectResolution: 'single', publicProjectId: ` ${PROJECT} `, adminOrigin: ADMIN })
    ).toEqual({ mode: 'single', pinnedProjectId: PROJECT });
  });

  it.each([[undefined], [''], ['not-a-uuid']])('names PUBLIC_PROJECT_ID in single mode when it is %j', (value) => {
    expect(readProjectResolution({ projectResolution: undefined, publicProjectId: value, adminOrigin: ADMIN })).toEqual(
      {
        mode: 'unusable',
        variable: 'PUBLIC_PROJECT_ID'
      }
    );
  });

  it('reads host mode with the central origin', () => {
    expect(
      readProjectResolution({
        projectResolution: 'host',
        publicProjectId: undefined,
        adminOrigin: 'https://admin.vaa.example.org'
      })
    ).toEqual({ mode: 'host', adminOrigin: 'https://admin.vaa.example.org' });
  });

  it('trims every value in host mode and does not read PUBLIC_PROJECT_ID', () => {
    expect(
      readProjectResolution({ projectResolution: ' host ', publicProjectId: 'anything', adminOrigin: ` ${ADMIN} ` })
    ).toEqual({ mode: 'host', adminOrigin: ADMIN });
  });

  it.each([[undefined], [''], ['https://admin.x.org/path'], ['ftp://x.org'], ['https://u:p@x.org'], ['not a url']])(
    'names ADMIN_ORIGIN in host mode when it is %j',
    (value) => {
      expect(
        readProjectResolution({ projectResolution: 'host', publicProjectId: PROJECT, adminOrigin: value })
      ).toEqual({
        mode: 'unusable',
        variable: 'ADMIN_ORIGIN'
      });
    }
  );

  it.each([['HOST'], ['multi']])('names PROJECT_RESOLUTION when it is %j', (value) => {
    expect(readProjectResolution({ projectResolution: value, publicProjectId: PROJECT, adminOrigin: ADMIN })).toEqual({
      mode: 'unusable',
      variable: 'PROJECT_RESOLUTION'
    });
  });
});

describe('projectOrigin', () => {
  it.each([
    ['https://admin.vaa.example.org', 'p1.vaa.example.org', 'https://p1.vaa.example.org'],
    [SITE, 'p1.localhost', 'http://p1.localhost:5173'],
    ['https://x.org:8443', 'a.b', 'https://a.b:8443']
  ])('takes the scheme and port of %s and the host %s', (siteUrl, primaryHost, expected) => {
    expect(projectOrigin({ siteUrl, primaryHost })).toBe(expected);
  });

  it.each([
    ['P1.localhost'],
    ['p1.localhost:5173'],
    ['p1.localhost.'],
    ['a?b.localhost'],
    ['a/b'],
    [''],
    ['a'.repeat(63) + '.' + 'b'.repeat(63) + '.' + 'c'.repeat(63) + '.' + 'd'.repeat(62)]
  ])('refuses the host %j', (primaryHost) => {
    expect(() => projectOrigin({ siteUrl: SITE, primaryHost })).toThrow();
  });

  it('accepts a host of 253 characters', () => {
    const host = 'a'.repeat(63) + '.' + 'b'.repeat(63) + '.' + 'c'.repeat(63) + '.' + 'd'.repeat(61);
    expect(host).toHaveLength(253);
    expect(projectOrigin({ siteUrl: SITE, primaryHost: host })).toBe(`http://${host}:5173`);
  });

  it.each([['https://x.org/path'], ['ftp://x.org'], ['https://u:p@x.org'], ['not a url']])(
    'refuses the site URL %j',
    (siteUrl) => {
      expect(() => projectOrigin({ siteUrl, primaryHost: 'p1.localhost' })).toThrow();
    }
  );
});

describe('resolveServedProject in single mode', () => {
  const mode = { mode: 'single', pinnedProjectId: PROJECT } as const;

  it('serves the pinned project, named in any case and padded, from the site origin', async () => {
    const primaryHost = vi.fn(async () => 'p1.localhost');
    await expect(
      resolveServedProject(` ${PROJECT.toUpperCase()}\n`, { mode, siteUrl: `${SITE}/`, primaryHost })
    ).resolves.toEqual({ served: true, projectId: PROJECT, origin: SITE, adminOrigin: SITE });
    expect(primaryHost).not.toHaveBeenCalled();
  });

  it.each([[OTHER], [undefined], [1], [{ id: PROJECT }]])('does not serve %j', async (projectId) => {
    const primaryHost = vi.fn(async () => 'p1.localhost');
    await expect(resolveServedProject(projectId, { mode, siteUrl: SITE, primaryHost })).resolves.toEqual({
      served: false
    });
    expect(primaryHost).not.toHaveBeenCalled();
  });
});

describe('resolveServedProject in host mode', () => {
  const mode = { mode: 'host', adminOrigin: ADMIN } as const;

  it('serves a project with a primary host from that host, and its Admin App from the central origin', async () => {
    const primaryHost = vi.fn(async () => 'p1.localhost');
    await expect(resolveServedProject(PROJECT.toUpperCase(), { mode, siteUrl: SITE, primaryHost })).resolves.toEqual({
      served: true,
      projectId: PROJECT,
      origin: 'http://p1.localhost:5173',
      adminOrigin: ADMIN
    });
    expect(primaryHost).toHaveBeenCalledExactlyOnceWith(PROJECT);
  });

  it('does not serve a project with no primary host', async () => {
    await expect(
      resolveServedProject(PROJECT, { mode, siteUrl: SITE, primaryHost: async () => null })
    ).resolves.toEqual({ served: false });
  });

  it.each([['not-a-uuid'], [undefined], [7], ['']])('does not serve %j and does not look it up', async (projectId) => {
    const primaryHost = vi.fn(async () => 'p1.localhost');
    await expect(resolveServedProject(projectId, { mode, siteUrl: SITE, primaryHost })).resolves.toEqual({
      served: false
    });
    expect(primaryHost).not.toHaveBeenCalled();
  });

  it('rejects when the lookup rejects', async () => {
    await expect(
      resolveServedProject(PROJECT, {
        mode,
        siteUrl: SITE,
        primaryHost: async () => {
          throw new Error('lookup failed');
        }
      })
    ).rejects.toThrow('lookup failed');
  });

  it.each([['a?b.localhost'], ['P1.localhost'], ['p1.localhost:5173']])(
    'rejects when the stored host %j is not of the host shape',
    async (stored) => {
      await expect(
        resolveServedProject(PROJECT, { mode, siteUrl: SITE, primaryHost: async () => stored })
      ).rejects.toThrow();
    }
  );
});

describe('linkOrigin', () => {
  const origins = { origin: 'http://p1.localhost:5173', adminOrigin: ADMIN };

  it("starts an Admin App link with the Admin App's origin", () => {
    expect(linkOrigin(origins, 'admin')).toBe(ADMIN);
  });

  it("starts a Contestant App link with the project's origin", () => {
    expect(linkOrigin(origins, 'contestant')).toBe('http://p1.localhost:5173');
  });
});
