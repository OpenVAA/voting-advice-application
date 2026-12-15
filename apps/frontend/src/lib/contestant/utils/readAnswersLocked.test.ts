import { configureLogger, log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readAnswersLocked } from './readAnswersLocked';

/**
 * The lock is read from the stored settings through one provider made on the tab's own client, and a read that fails answers that nothing is known.
 */
const { createDataProvider, getAppSettings, pageBox } = vi.hoisted(() => ({
  createDataProvider: vi.fn(),
  getAppSettings: vi.fn(),
  pageBox: { page: { data: { projectId: 'P' } as { projectId?: string | null } } }
}));
vi.mock('#lib/api/dataProvider.ts', () => ({ createDataProvider }));
vi.mock('$app/state', () => ({
  get page() {
    return pageBox.page;
  }
}));

beforeEach(() => {
  configureLogger({ level: 'silent' });
  createDataProvider.mockReturnValue({ getAppSettings });
});

afterEach(() => {
  pageBox.page = { data: { projectId: 'P' } };
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe('readAnswersLocked', () => {
  it.each([
    ['locked', { access: { contestantEditing: 'locked' } }, true],
    ['open', { access: { contestantEditing: 'open' } }, false],
    ['silent on the lock', { access: {} }, false],
    ['empty', {}, false]
  ])('answers whether answers are locked for settings that are %s', async (_kind, settings, locked) => {
    getAppSettings.mockResolvedValue(settings);

    await expect(readAnswersLocked({ locale: 'fi' })).resolves.toBe(locked);

    expect(createDataProvider).toHaveBeenCalledTimes(1);
    expect(createDataProvider.mock.calls[0][0]).toMatchObject({ browser: true, locale: 'fi', projectId: 'P' });
    expect(getAppSettings).toHaveBeenCalledWith({ locale: 'fi' });
  });

  it('answers undefined, and logs the failure by its name alone, when the settings cannot be read', async () => {
    const error = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    getAppSettings.mockRejectedValue(new TypeError('getAppSettings: the backend text'));

    await expect(readAnswersLocked()).resolves.toBeUndefined();

    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0][0])).toContain('TypeError');
    expect(String(error.mock.calls[0][0])).not.toContain('the backend text');
  });

  it('throws on a projectless page, building no provider', async () => {
    pageBox.page.data.projectId = null;

    await expect(readAnswersLocked()).rejects.toThrow('No project on this page');

    expect(createDataProvider).not.toHaveBeenCalled();
  });
});
