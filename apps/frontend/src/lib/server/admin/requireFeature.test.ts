import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { featureEnabled, requireFeaturePage } from './requireFeature';
import type { createAdminWriter } from '#lib/api/adminWriter.ts';

/** What the admin writer's feature read answers. */
type EnabledFeaturesOutcome = Awaited<ReturnType<ReturnType<typeof createAdminWriter>['getEnabledFeatures']>>;

/**
 * The server gate of a feature keyword, over an admin writer whose feature read is stubbed.
 *
 * The writer is mocked through `#lib/api/adminWriter.ts`, the module the gate builds it from, so each case sets the one answer the gate reads and nothing else.
 */

const writerMocks = vi.hoisted(() => ({
  getEnabledFeatures: vi.fn<() => Promise<EnabledFeaturesOutcome>>(),
  getAllowedFeatures: vi.fn()
}));
vi.mock('#lib/api/adminWriter.ts', () => ({
  createAdminWriter: vi.fn(() => writerMocks)
}));

/** The request source the gate is given; the stubbed writer reads neither member. */
const SOURCE = { fetch: globalThis.fetch, locals: {} as App.Locals };

beforeEach(() => {
  writerMocks.getEnabledFeatures.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('featureEnabled', () => {
  it.each<[EnabledFeaturesOutcome, string]>([
    [{ type: 'success', features: ['llm'] }, 'enabled'],
    [{ type: 'success', features: ['x', 'llm'] }, 'enabled'],
    [{ type: 'success', features: [] }, 'disabled'],
    [{ type: 'success', features: ['x'] }, 'disabled'],
    [{ type: 'forbidden' }, 'unknown'],
    [{ type: 'failure' }, 'unknown']
  ])('answers %j as %s', async (outcome, verdict) => {
    writerMocks.getEnabledFeatures.mockResolvedValue(outcome);
    await expect(featureEnabled(SOURCE, 'llm')).resolves.toBe(verdict);
  });

  it.each([
    [{ type: 'success', features: null }, 'enabled'],
    [{ type: 'success', features: ['branding'] }, 'enabled'],
    [{ type: 'success', features: ['llm'] }, 'disabled'],
    [{ type: 'failure' }, 'unknown']
  ])('looks a feature that is not switched up in the plan: %j is %s', async (outcome, verdict) => {
    writerMocks.getAllowedFeatures.mockResolvedValue(outcome);
    await expect(featureEnabled(SOURCE, 'branding')).resolves.toBe(verdict);
    expect(writerMocks.getEnabledFeatures).not.toHaveBeenCalled();
  });

  it('answers unknown when the read throws, and logs why', async () => {
    const error = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    writerMocks.getEnabledFeatures.mockRejectedValue(new Error('network'));
    await expect(featureEnabled(SOURCE, 'llm')).resolves.toBe('unknown');
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith('featureEnabled: the feature list could not be read', { reason: 'network' });
  });

  it('logs nothing when the list is read', async () => {
    const error = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    writerMocks.getEnabledFeatures.mockResolvedValue({ type: 'success', features: [] });
    await featureEnabled(SOURCE, 'llm');
    expect(error).not.toHaveBeenCalled();
  });
});

describe('requireFeaturePage', () => {
  async function admitted() {
    return { admitted: true };
  }

  it('answers `true` for an enabled keyword', async () => {
    writerMocks.getEnabledFeatures.mockResolvedValue({ type: 'success', features: ['llm'] });
    await expect(requireFeaturePage({ ...SOURCE, parent: admitted }, 'llm')).resolves.toBe(true);
  });

  it('answers 404 for a disabled keyword', async () => {
    writerMocks.getEnabledFeatures.mockResolvedValue({ type: 'success', features: [] });
    await expect(requireFeaturePage({ ...SOURCE, parent: admitted }, 'llm')).rejects.toMatchObject({ status: 404 });
  });

  it('answers `true` when the list cannot be read', async () => {
    writerMocks.getEnabledFeatures.mockResolvedValue({ type: 'forbidden' });
    await expect(requireFeaturePage({ ...SOURCE, parent: admitted }, 'llm')).resolves.toBe(true);
  });

  it('answers `false` and reads no features for a caller the layout does not admit', async () => {
    await expect(requireFeaturePage({ ...SOURCE, parent: async () => ({ admitted: false }) }, 'llm')).resolves.toBe(
      false
    );
    expect(writerMocks.getEnabledFeatures).not.toHaveBeenCalled();
  });

  it("rejects with the parent's refusal and reads no features", async () => {
    const refusal = new Error('refused');
    await expect(requireFeaturePage({ ...SOURCE, parent: () => Promise.reject(refusal) }, 'llm')).rejects.toBe(refusal);
    expect(writerMocks.getEnabledFeatures).not.toHaveBeenCalled();
  });
});
