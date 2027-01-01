/**
 * The argument condensation page's load: it answers 404 when the project's enabled features lack `llm`, leaves an unreadable list to the admin layout's gate, and reads no features for a caller that layout refuses or does not admit. `noticeOff` is true only when the project's stored `privacy.aiProcessing` was read and is not on.
 *
 * The gate is the real `requireFeaturePage`; the admin writer's feature read is stubbed, so each case sets the one answer the gate reads.
 *
 * @vitest-environment node
 */
import { CONDENSATION_LANGUAGES } from '@openvaa/argument-condensation';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getProjectLocales } from '#lib/i18n/index.ts';
import type { createAdminWriter } from '#lib/api/adminWriter.ts';

/** What the admin writer's feature read answers. */
type EnabledFeaturesOutcome = Awaited<ReturnType<ReturnType<typeof createAdminWriter>['getEnabledFeatures']>>;

const mocks = vi.hoisted(() => ({
  getEnabledFeatures: vi.fn<() => Promise<EnabledFeaturesOutcome>>(),
  getStoredSettings: vi.fn()
}));

vi.mock('#lib/api/adminWriter.ts', () => ({
  createAdminWriter: vi.fn(() => ({
    getEnabledFeatures: mocks.getEnabledFeatures,
    listQuestionAiDrafts: async () => ({ type: 'success', questions: [] }),
    getStoredSettings: mocks.getStoredSettings
  }))
}));
vi.mock('#lib/server/admin/features/condenseArguments.ts', () => ({ condenseArguments: vi.fn() }));

const { load } = await import('./+page.server');

/** The project's locales condensation has prompts for. */
const LANGUAGES = getProjectLocales().filter((code) =>
  (CONDENSATION_LANGUAGES as ReadonlyArray<string>).includes(code)
);

/**
 * Run the load with the given parent.
 * @param parent - The parent layouts' merged load.
 */
function run(parent: () => Promise<unknown> = async () => ({ admitted: true })) {
  return load({ fetch, locals: {}, parent } as unknown as Parameters<typeof load>[0]);
}

beforeEach(() => {
  mocks.getEnabledFeatures.mockReset();
  mocks.getStoredSettings.mockReset();
  mocks.getStoredSettings.mockResolvedValue({ type: 'success', settings: { privacy: { aiProcessing: true } } });
});

describe('the argument condensation load', () => {
  it('has a language to offer, so the cases below tell an admitted answer from an empty one', () => {
    expect(LANGUAGES).not.toEqual([]);
  });

  it('answers 404 for a project without `llm`', async () => {
    mocks.getEnabledFeatures.mockResolvedValue({ type: 'success', features: [] });
    await expect(run()).rejects.toMatchObject({ status: 404 });
  });

  it.each<[string, EnabledFeaturesOutcome]>([
    ['has `llm`', { type: 'success', features: ['llm'] }],
    ['has a list that cannot be read', { type: 'forbidden' }]
  ])("answers the project's condensation languages when the project %s", async (_label, outcome) => {
    mocks.getEnabledFeatures.mockResolvedValue(outcome);
    await expect(run()).resolves.toEqual({ languages: LANGUAGES, noticeOff: false, drafts: [] });
    expect(mocks.getEnabledFeatures).toHaveBeenCalledTimes(1);
  });

  it('answers no languages and reads no features for a caller the layout does not admit', async () => {
    await expect(run(async () => ({ admitted: false }))).resolves.toEqual({
      languages: [],
      noticeOff: false,
      drafts: []
    });
    expect(mocks.getEnabledFeatures).not.toHaveBeenCalled();
    expect(mocks.getStoredSettings).not.toHaveBeenCalled();
  });

  it.each<[string, unknown, boolean]>([
    ['is off', { type: 'success', settings: { privacy: { aiProcessing: false } } }, true],
    ['is not stored', { type: 'success', settings: {} }, true],
    ['cannot be read', { type: 'failure' }, false]
  ])('answers `noticeOff` when the AI processing notice %s', async (_label, stored, noticeOff) => {
    mocks.getEnabledFeatures.mockResolvedValue({ type: 'success', features: ['llm'] });
    mocks.getStoredSettings.mockResolvedValue(stored);
    await expect(run()).resolves.toMatchObject({ noticeOff });
  });

  it("rejects with the parent's refusal and reads no features", async () => {
    const refusal = { status: 403, body: { message: 'Forbidden' } };
    await expect(run(() => Promise.reject(refusal))).rejects.toBe(refusal);
    expect(mocks.getEnabledFeatures).not.toHaveBeenCalled();
  });
});
