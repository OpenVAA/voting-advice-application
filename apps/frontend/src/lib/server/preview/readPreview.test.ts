/**
 * The reader of the preview fact: no read without a project or a session cookie, `null` for a caller with no grant that opens the Admin App, the answer for one with such a grant, and `null` with one logged line when a read fails.
 */

import { log } from '@openvaa/app-shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SUPABASE_COOKIE_PREFIX } from '#lib/api/dataProvider.ts';
import type { GrantClaim } from '#lib/auth/index.ts';

const { createDataWriter, getProjectGrants, isOpenWithoutPreview, previewsByLink } = vi.hoisted(() => ({
  createDataWriter: vi.fn(),
  getProjectGrants: vi.fn(),
  isOpenWithoutPreview: vi.fn(),
  previewsByLink: vi.fn()
}));

vi.mock('#lib/api/dataWriter.ts', () => ({ createDataWriter }));
vi.mock('#lib/server/project/appOrigins.ts', () => ({
  adminAppHost: () => undefined,
  adminAppHref: (_host: undefined, { route }: { route: string }) => `href:${route}`
}));

const { readPreview } = await import('./readPreview');

const PROJECT = 'proj-1';
const SESSION_COOKIE = { name: `${SUPABASE_COOKIE_PREFIX}abc-auth-token`, value: 'x' };
const LINK_COOKIE = { name: 'openvaa-preview', value: 'a'.repeat(64) };

type Event = Parameters<typeof readPreview>[0];

function eventWith(cookies: Array<{ name: string; value: string }>, projectId?: string): Event {
  createDataWriter.mockReturnValue({ getProjectGrants, isOpenWithoutPreview, previewsByLink });
  // reason: the reader uses `getAll`, `fetch` and `locals.projectId` alone.
  return { cookies: { getAll: () => cookies }, fetch, locals: { projectId } } as unknown as Event;
}

function grant(scope: GrantClaim['scope'], role: GrantClaim['role'], targetType: string | null = null): GrantClaim {
  return { scope, role, targetType, targetId: 'x' } as GrantClaim;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe('readPreview', () => {
  it('reads nothing for a request that names no project', async () => {
    expect(await readPreview(eventWith([SESSION_COOKIE]))).toBeNull();
    expect(createDataWriter).not.toHaveBeenCalled();
  });

  it('reads nothing for a request with no session cookie', async () => {
    expect(await readPreview(eventWith([{ name: 'oidc_state', value: 'x' }], PROJECT))).toBeNull();
    expect(createDataWriter).not.toHaveBeenCalled();
  });

  it.each([
    ['no grant', []],
    ["a candidate's editor", [grant('entity', 'editor', 'candidate')]],
    ['an entity-scope admin', [grant('entity', 'admin', 'candidate')]]
  ])('answers null for a caller with %s, without asking whether the project is open', async (_label, grants) => {
    getProjectGrants.mockResolvedValue(grants);
    expect(await readPreview(eventWith([SESSION_COOKIE], PROJECT))).toBeNull();
    expect(isOpenWithoutPreview).not.toHaveBeenCalled();
  });

  it.each([
    [grant('project', 'admin'), true],
    [grant('project', 'editor'), false],
    [grant('account', 'admin'), false],
    [grant('global', 'admin'), true]
  ])('answers the preview of a caller with %j', async (held, open) => {
    getProjectGrants.mockResolvedValue([grant('entity', 'editor', 'candidate'), held]);
    isOpenWithoutPreview.mockResolvedValue(open);
    expect(await readPreview(eventWith([SESSION_COOKIE], PROJECT))).toEqual({
      by: 'grant',
      voterAppOpenWithoutPreview: open,
      adminHref: 'href:AdminAppHome'
    });
  });

  it.each([true, false])(
    'answers the preview of a visitor with a link that works and no session (open: %s)',
    async (open) => {
      previewsByLink.mockResolvedValue(true);
      isOpenWithoutPreview.mockResolvedValue(open);
      expect(await readPreview(eventWith([LINK_COOKIE], PROJECT))).toEqual({
        by: 'link',
        voterAppOpenWithoutPreview: open
      });
      expect(getProjectGrants).not.toHaveBeenCalled();
    }
  );

  it('answers the link for a signed-in visitor with no grant, and the grant for one with both', async () => {
    previewsByLink.mockResolvedValue(true);
    isOpenWithoutPreview.mockResolvedValue(false);
    getProjectGrants.mockResolvedValue([]);
    expect(await readPreview(eventWith([SESSION_COOKIE, LINK_COOKIE], PROJECT))).toEqual({
      by: 'link',
      voterAppOpenWithoutPreview: false
    });
    getProjectGrants.mockResolvedValue([grant('project', 'admin')]);
    expect(await readPreview(eventWith([SESSION_COOKIE, LINK_COOKIE], PROJECT))).toHaveProperty('by', 'grant');
  });

  it('answers null for a link that does not work, and reads nothing for a cookie that cannot be a secret', async () => {
    previewsByLink.mockResolvedValue(false);
    expect(await readPreview(eventWith([LINK_COOKIE], PROJECT))).toBeNull();
    expect(isOpenWithoutPreview).not.toHaveBeenCalled();
    createDataWriter.mockClear();
    expect(await readPreview(eventWith([{ name: 'openvaa-preview', value: 'short' }], PROJECT))).toBeNull();
    expect(createDataWriter).not.toHaveBeenCalled();
  });

  it.each([
    ['the grants', () => getProjectGrants.mockRejectedValue(new Error('no'))],
    [
      'the project',
      () => {
        getProjectGrants.mockResolvedValue([grant('project', 'admin')]);
        isOpenWithoutPreview.mockRejectedValue(new Error('no'));
      }
    ]
  ])('answers null and logs one line when %s cannot be read', async (_label, arrange) => {
    const logged = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    arrange();
    expect(await readPreview(eventWith([SESSION_COOKIE], PROJECT))).toBeNull();
    expect(logged).toHaveBeenCalledTimes(1);
  });
});
