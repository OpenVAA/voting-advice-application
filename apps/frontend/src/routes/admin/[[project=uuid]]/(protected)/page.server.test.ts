/**
 * The Admin home's load: the setup wizard is offered from the project's state, the project's access is read, and a request with no project builds no project writer.
 *
 * @vitest-environment node
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { load } from './+page.server';

const { createAdminWriter, setupOffer, readProjectAccess } = vi.hoisted(() => ({
  createAdminWriter: vi.fn(),
  setupOffer: vi.fn(),
  readProjectAccess: vi.fn()
}));
vi.mock('#lib/server/admin/projectAccess.ts', () => ({ readProjectAccess }));
vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter }));
vi.mock('#lib/server/admin/projectSetup.ts', () => ({ setupOffer }));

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
  setupOffer.mockResolvedValue('new');
  readProjectAccess.mockResolvedValue('voters');
});

describe("the Admin home's load", () => {
  it('offers what the state of the project allows', async () => {
    const opened = event(PROJECT, ADMITTED);
    expect(await load(opened as never)).toEqual({ setupState: 'new', projectAccess: 'voters' });
    expect(readProjectAccess).toHaveBeenCalledWith(WRITER);
    expect(setupOffer).toHaveBeenCalledWith(WRITER, ADMITTED);
  });

  it('offers no wizard and builds no writer on a request with no project', async () => {
    const opened = event(undefined, GATED);
    expect(await load(opened as never)).toEqual({ setupState: 'closed', projectAccess: null });
    expect(opened.parent).toHaveBeenCalledTimes(1);
    expect(createAdminWriter).not.toHaveBeenCalled();
    expect(setupOffer).not.toHaveBeenCalled();
  });
});
