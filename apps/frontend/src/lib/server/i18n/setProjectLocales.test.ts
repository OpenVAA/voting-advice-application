/**
 * The server helper that changes a project's locale subset and, after a `success`, drops this process's memo entry of that project.
 *
 * @vitest-environment node
 */

import { describe, expect, it, vi } from 'vitest';
import { projectLocales } from './projectLocales';
import { setProjectLocalesAndRefresh } from './setProjectLocales';
import type { SetProjectLocalesOutcome } from '#lib/api/adminWriter.ts';
import type { StoredProjectLocales } from '#lib/i18n/projectLocales.ts';

// The memo's provider is replaced, so a case decides what the project's columns hold.
const { getProjectLocaleSettings } = vi.hoisted(() => ({ getProjectLocaleSettings: vi.fn() }));
vi.mock('#lib/api/dataProvider.ts', () => ({
  createDataProvider: () => ({ getProjectLocaleSettings }),
  createSupabaseAnonClient: () => ({ marker: 'anonymous client' })
}));

const PROJECT = '77777777-7777-4777-8777-777777777777';

/**
 * A writer whose `setProjectLocales` answers the given outcome.
 * @param outcome - The outcome.
 */
function writerAnswering(outcome: SetProjectLocalesOutcome) {
  return { setProjectLocales: vi.fn(async () => outcome) };
}

describe('setProjectLocalesAndRefresh', () => {
  it('forgets the project once, after the writer answers ok', async () => {
    const order = new Array<string>();
    const writer = {
      setProjectLocales: vi.fn(async (): Promise<SetProjectLocalesOutcome> => {
        order.push('write');
        return { type: 'success' };
      })
    };
    const forget = vi.fn(() => {
      order.push('forget');
    });

    await expect(setProjectLocalesAndRefresh(writer, PROJECT, ['fi', 'en'], 'fi', { forget })).resolves.toEqual({
      type: 'success'
    });
    expect(writer.setProjectLocales).toHaveBeenCalledWith(PROJECT, ['fi', 'en'], 'fi');
    expect(forget).toHaveBeenCalledTimes(1);
    expect(forget).toHaveBeenCalledWith(PROJECT);
    expect(order).toEqual(['write', 'forget']);
  });

  it.each<SetProjectLocalesOutcome>([
    { type: 'forbidden' },
    { type: 'invalid' },
    { type: 'not-found' },
    { type: 'failure' }
  ])('answers $type as the writer did and keeps the memo', async (outcome) => {
    const forget = vi.fn();
    await expect(
      setProjectLocalesAndRefresh(writerAnswering(outcome), PROJECT, null, 'en', { forget })
    ).resolves.toEqual(outcome);
    expect(forget).not.toHaveBeenCalled();
  });

  it('lets a rejection of the writer through and keeps the memo', async () => {
    const forget = vi.fn();
    const writer = { setProjectLocales: vi.fn(() => Promise.reject(new Error('network down'))) };
    await expect(setProjectLocalesAndRefresh(writer, PROJECT, null, 'en', { forget })).rejects.toThrow('network down');
    expect(forget).not.toHaveBeenCalled();
  });

  it("makes this process's memo answer the new subset at the project's next request", async () => {
    let stored: StoredProjectLocales = { defaultLocale: 'en', locales: ['en', 'fi'] };
    getProjectLocaleSettings.mockImplementation(async () => stored);

    await expect(projectLocales.resolve(PROJECT)).resolves.toMatchObject({
      defaultLocale: 'en',
      locales: ['en', 'fi']
    });
    expect(getProjectLocaleSettings).toHaveBeenCalledTimes(1);

    const writer = {
      setProjectLocales: vi.fn(async (): Promise<SetProjectLocalesOutcome> => {
        stored = { defaultLocale: 'sv', locales: ['sv'] };
        return { type: 'success' };
      })
    };
    await expect(setProjectLocalesAndRefresh(writer, PROJECT, ['sv'], 'sv')).resolves.toEqual({ type: 'success' });

    await expect(projectLocales.resolve(PROJECT)).resolves.toMatchObject({ defaultLocale: 'sv', locales: ['sv'] });
    expect(getProjectLocaleSettings).toHaveBeenCalledTimes(2);
  });
});
