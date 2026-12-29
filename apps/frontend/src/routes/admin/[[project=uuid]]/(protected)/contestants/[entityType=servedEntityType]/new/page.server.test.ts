/**
 * What the load of the page a contestant is created on answers of its first nomination's choices.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  writer: {
    callerMayOnProject: vi.fn(),
    listCollectionRows: vi.fn(),
    getVoterVisibility: vi.fn(),
    storedImageUrl: vi.fn()
  }
}));
vi.mock('#lib/api/adminWriter.ts', () => ({
  createAdminWriter: () => mocks.writer
}));

const { load } = await import('./+page.server');

beforeEach(() => {
  mocks.writer.callerMayOnProject.mockReset().mockResolvedValue(true);
  mocks.writer.listCollectionRows.mockReset().mockResolvedValue({ type: 'success', rows: [] });
  mocks.writer.getVoterVisibility
    .mockReset()
    .mockResolvedValue({ type: 'success', visibility: { open: true, nomination: 'none' } });
});

describe('the load', () => {
  function run(admitted = true) {
    const event = {
      fetch,
      locals: {},
      params: { entityType: 'candidate' },
      parent: async () => ({ admitted })
    };
    return load(event as unknown as Parameters<typeof load>[0]);
  }

  it('answers the choices to a caller who may nominate', async () => {
    expect(await run()).toMatchObject({
      choices: { elections: [], constituencies: {}, parents: [] },
      choicesFailed: false,
      mayConfirm: true
    });
  });

  it('tells a failed read of the choices from a caller who may not nominate', async () => {
    mocks.writer.listCollectionRows.mockImplementation(async (table: string) =>
      table === 'elections' ? { type: 'failure' } : { type: 'success', rows: [] }
    );
    expect(await run()).toMatchObject({ choices: null, choicesFailed: true });
    mocks.writer.callerMayOnProject.mockResolvedValue(false);
    expect(await run()).toMatchObject({ choices: null, choicesFailed: false });
  });
});
