import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { featureEnabled, requireFeatureAction } from './requireFeature';
import type { createAdminWriter } from '#lib/api/adminWriter.ts';

/** What the admin writer's feature read answers. */
type EnabledFeaturesOutcome = Awaited<ReturnType<ReturnType<typeof createAdminWriter>['getEnabledFeatures']>>;

/**
 * The server gate of a feature keyword, over an admin writer whose feature read is stubbed.
 *
 * The writer is mocked through `#lib/api/adminWriter.ts`, the module the gate builds it from, so each case sets the one answer the gate reads and nothing else.
 */

const writerMocks = vi.hoisted(() => ({
  getEnabledFeatures: vi.fn<() => Promise<EnabledFeaturesOutcome>>()
}));
vi.mock('#lib/api/adminWriter.ts', () => ({
  createAdminWriter: vi.fn(() => ({ getEnabledFeatures: writerMocks.getEnabledFeatures }))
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

describe('requireFeatureAction', () => {
  it('admits an enabled keyword', async () => {
    writerMocks.getEnabledFeatures.mockResolvedValue({ type: 'success', features: ['llm'] });
    await expect(requireFeatureAction(SOURCE, 'llm')).resolves.toBeUndefined();
  });

  it('refuses a disabled keyword with 403', async () => {
    writerMocks.getEnabledFeatures.mockResolvedValue({ type: 'success', features: [] });
    const denied = await requireFeatureAction(SOURCE, 'llm');
    expect(denied?.status).toBe(403);
    expect(denied?.data).toEqual({ type: 'error', error: 'Feature not enabled' });
  });

  it.each<EnabledFeaturesOutcome>([{ type: 'forbidden' }, { type: 'failure' }])(
    'refuses with 503 when the list cannot be read (%j)',
    async (outcome) => {
      writerMocks.getEnabledFeatures.mockResolvedValue(outcome);
      const denied = await requireFeatureAction(SOURCE, 'llm');
      expect(denied?.status).toBe(503);
      expect(denied?.data).toEqual({ type: 'error', error: 'Feature check failed' });
    }
  );
});
