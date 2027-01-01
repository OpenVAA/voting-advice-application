/**
 * The Admin home's load: whether the project's setup waits is read, the project's access is read, the way into its Voter App is built, and a request with no project builds no project writer.
 *
 * @vitest-environment node
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { load } from './+page.server';

const { createAdminWriter, setupPending, readProjectAccess, contestantAppOrigin } = vi.hoisted(() => ({
  contestantAppOrigin: vi.fn(),
  createAdminWriter: vi.fn(),
  setupPending: vi.fn(),
  readProjectAccess: vi.fn()
}));
vi.mock('#lib/server/admin/projectAccess.ts', () => ({ readProjectAccess }));
vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter }));
vi.mock('#lib/server/project/appOrigins.ts', () => ({ contestantAppOrigin }));
vi.mock('#lib/server/admin/projectSetup.ts', () => ({ setupPending }));
vi.mock('#lib/server/admin/setupOptions.ts', () => ({ setupOptions: () => OPTIONS }));

const OPTIONS = { pool: ['en'] };
const PROJECT = '00000000-0000-0000-0000-00000000000a';
const WRITER = { writer: true };
/** What the protected layout's load answers a session that owes a second factor on a request with no project. */
const GATED = { admitted: true, gate: 'secondFactor', user: null, permissions: null };
const ADMITTED = { admitted: true, gate: null, permissions: null };

function event(projectId: string | undefined, access: object) {
  const parent = vi.fn(async () => access);
  return { fetch: vi.fn(), locals: { projectId }, parent };
}

beforeEach(() => {
  vi.clearAllMocks();
  createAdminWriter.mockImplementation(({ locals }: { locals: { projectId?: string } }) => {
    if (locals.projectId === undefined) throw new Error('No project for this request.');
    return WRITER;
  });
  setupPending.mockResolvedValue(true);
  readProjectAccess.mockResolvedValue('voters');
  contestantAppOrigin.mockResolvedValue('https://project.example');
});

describe("the Admin home's load", () => {
  it('tells whether the setup waits', async () => {
    const opened = event(PROJECT, ADMITTED);
    expect(await load(opened as never)).toEqual({
      setupPending: true,
      projectAccess: 'voters',
      voterAppHref: 'https://project.example/preview'
    });
    expect(readProjectAccess).toHaveBeenCalledWith(WRITER);
    expect(setupPending).toHaveBeenCalledWith(WRITER, ADMITTED, OPTIONS);
  });

  it('offers no way into the Voter App of a project with no usable host', async () => {
    contestantAppOrigin.mockResolvedValue(null);
    expect(await load(event(PROJECT, ADMITTED) as never)).toMatchObject({ voterAppHref: null });
  });

  it('tells no setup and builds no writer on a request with no project', async () => {
    const opened = event(undefined, GATED);
    expect(await load(opened as never)).toEqual({ setupPending: false, projectAccess: null, voterAppHref: null });
    expect(opened.parent).toHaveBeenCalledTimes(1);
    expect(createAdminWriter).not.toHaveBeenCalled();
    expect(setupPending).not.toHaveBeenCalled();
  });
});
