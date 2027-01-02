/**
 * The Admin home's load: the project's access is read, the way into its Voter App is built, and a request with no project builds no project writer.
 *
 * @vitest-environment node
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { load } from './+page.server';

const { createAdminWriter, readProjectAccess, contestantAppOrigin } = vi.hoisted(() => ({
  contestantAppOrigin: vi.fn(),
  createAdminWriter: vi.fn(),
  readProjectAccess: vi.fn()
}));
vi.mock('#lib/server/admin/projectAccess.ts', () => ({ readProjectAccess }));
vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter }));
vi.mock('#lib/server/project/appOrigins.ts', () => ({ contestantAppOrigin }));

const PROJECT = '00000000-0000-0000-0000-00000000000a';
const WRITER = { writer: true };

function event(projectId: string | undefined) {
  return { fetch: vi.fn(), locals: { projectId } };
}

beforeEach(() => {
  vi.clearAllMocks();
  createAdminWriter.mockImplementation(({ locals }: { locals: { projectId?: string } }) => {
    if (locals.projectId === undefined) throw new Error('No project for this request.');
    return WRITER;
  });
  readProjectAccess.mockResolvedValue('voters');
  contestantAppOrigin.mockResolvedValue('https://project.example');
});

describe("the Admin home's load", () => {
  it('tells who the apps are open to, and the way into the Voter App', async () => {
    expect(await load(event(PROJECT) as never)).toEqual({
      projectAccess: 'voters',
      voterAppHref: 'https://project.example/preview'
    });
    expect(readProjectAccess).toHaveBeenCalledWith(WRITER);
  });

  it('offers no way into the Voter App of a project with no usable host', async () => {
    contestantAppOrigin.mockResolvedValue(null);
    expect(await load(event(PROJECT) as never)).toMatchObject({ voterAppHref: null });
  });

  it('tells neither and builds no writer on a request with no project', async () => {
    expect(await load(event(undefined) as never)).toEqual({ projectAccess: null, voterAppHref: null });
    expect(createAdminWriter).not.toHaveBeenCalled();
  });
});
