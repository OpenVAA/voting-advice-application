/**
 * `mailNominationOutcome`: true when every mail of the batch was accepted; otherwise, a thrown call included, one warning carrying the batch id and false.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { createAdminWriter } from '#lib/api/adminWriter.ts';

const mocks = vi.hoisted(() => ({ warn: vi.fn() }));

vi.mock('@openvaa/app-shared', () => ({ log: { warn: mocks.warn } }));

const { mailNominationOutcome } = await import('./mailNominationOutcome');

const BATCH = '44444444-4444-4444-8444-444444444444';
const PREFIX = '[test]';

function writerOf(notifyOutcome: () => Promise<unknown>): ReturnType<typeof createAdminWriter> {
  return { notifyOutcome: vi.fn(notifyOutcome) } as unknown as ReturnType<typeof createAdminWriter>;
}

beforeEach(() => mocks.warn.mockReset());

describe('mailNominationOutcome', () => {
  it('answers true and logs nothing when every mail was accepted', async () => {
    const writer = writerOf(async () => ({ type: 'success', mailed: 2, failed: 0 }));
    expect(await mailNominationOutcome(writer, BATCH, PREFIX)).toBe(true);
    expect(writer.notifyOutcome).toHaveBeenCalledWith(BATCH);
    expect(mocks.warn).not.toHaveBeenCalled();
  });

  it.each([
    ['a mail was not accepted', async () => ({ type: 'success', mailed: 1, failed: 1 })],
    ['the call failed', async () => ({ type: 'failure' })],
    [
      'the call threw',
      async () => {
        throw new Error('network');
      }
    ]
  ])('answers false and warns once with the batch id when %s', async (_, notifyOutcome) => {
    expect(await mailNominationOutcome(writerOf(notifyOutcome), BATCH, PREFIX)).toBe(false);
    expect(mocks.warn).toHaveBeenCalledTimes(1);
    expect(mocks.warn).toHaveBeenCalledWith(expect.stringMatching(/^\[test\] /), { batchId: BATCH });
  });
});
