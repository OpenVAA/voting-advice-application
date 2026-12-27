/**
 * The question info page's load: it answers 404 when the project's enabled features lack `llm`, leaves an unreadable list to the admin layout's gate, and reads no features for a caller that layout refuses or does not admit.
 *
 * The gate is the real `requireFeaturePage`; the admin writer's feature read is stubbed, so each case sets the one answer the gate reads.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { createAdminWriter } from '#lib/api/adminWriter.ts';

/** What the admin writer's feature read answers. */
type EnabledFeaturesOutcome = Awaited<ReturnType<ReturnType<typeof createAdminWriter>['getEnabledFeatures']>>;

const mocks = vi.hoisted(() => ({
  getEnabledFeatures: vi.fn<() => Promise<EnabledFeaturesOutcome>>()
}));

vi.mock('#lib/api/adminWriter.ts', () => ({
  createAdminWriter: vi.fn(() => ({
    getEnabledFeatures: mocks.getEnabledFeatures,
    listQuestionInterchangeRows: async () => ({ type: 'success', categories: [], questions: [], imageCount: 0 })
  }))
}));
vi.mock('#lib/server/admin/features/generateQuestionInfo.ts', () => ({ generateQuestionInfo: vi.fn() }));

const { load } = await import('./+page.server');

/**
 * Run the load with the given parent.
 * @param parent - The parent layouts' merged load.
 */
function run(parent: () => Promise<unknown> = async () => ({ admitted: true })) {
  return load({ fetch, locals: {}, parent } as unknown as Parameters<typeof load>[0]);
}

beforeEach(() => {
  mocks.getEnabledFeatures.mockReset();
});

describe('the question info load', () => {
  it('answers 404 for a project without `llm`', async () => {
    mocks.getEnabledFeatures.mockResolvedValue({ type: 'success', features: [] });
    await expect(run()).rejects.toMatchObject({ status: 404 });
  });

  it.each<[string, EnabledFeaturesOutcome]>([
    ['has `llm`', { type: 'success', features: ['llm'] }],
    ['has a list that cannot be read', { type: 'forbidden' }]
  ])('answers when the project %s', async (_label, outcome) => {
    mocks.getEnabledFeatures.mockResolvedValue(outcome);
    await expect(run()).resolves.toEqual({ drafts: [] });
    expect(mocks.getEnabledFeatures).toHaveBeenCalledTimes(1);
  });

  it('answers and reads no features for a caller the layout does not admit', async () => {
    await expect(run(async () => ({ admitted: false }))).resolves.toEqual({ drafts: [] });
    expect(mocks.getEnabledFeatures).not.toHaveBeenCalled();
  });

  it("rejects with the parent's refusal and reads no features", async () => {
    const refusal = { status: 403, body: { message: 'Forbidden' } };
    await expect(run(() => Promise.reject(refusal))).rejects.toBe(refusal);
    expect(mocks.getEnabledFeatures).not.toHaveBeenCalled();
  });
});
