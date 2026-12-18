/**
 * The store of the account's preferred locale: it writes a supported locale that differs from the stored one, writes nothing for the stored locale or one that is not supported, and logs a failed write without throwing.
 */

import { log } from '@openvaa/app-shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { storePreferredLocale } from './storePreferredLocale';

const updateUserSettings = vi.fn();
const dataWriter = { updateUserSettings };

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe('storePreferredLocale', () => {
  it('stores a supported locale that differs from the stored one', async () => {
    updateUserSettings.mockResolvedValue({ preferredLocale: 'en' });

    await storePreferredLocale(dataWriter, { settings: { preferredLocale: 'fi' } }, 'en');

    expect(updateUserSettings).toHaveBeenCalledExactlyOnceWith({ settings: { preferredLocale: 'en' } });
  });

  it('stores a supported locale for an account with none stored', async () => {
    updateUserSettings.mockResolvedValue({ preferredLocale: 'en' });

    await storePreferredLocale(dataWriter, { settings: {} }, 'en');

    expect(updateUserSettings).toHaveBeenCalledExactlyOnceWith({ settings: { preferredLocale: 'en' } });
  });

  it('writes nothing for the stored locale', async () => {
    await storePreferredLocale(dataWriter, { settings: { preferredLocale: 'en' } }, 'en');

    expect(updateUserSettings).not.toHaveBeenCalled();
  });

  it('writes nothing for a locale that is not supported', async () => {
    await storePreferredLocale(dataWriter, { settings: { preferredLocale: 'en' } }, 'xx');

    expect(updateUserSettings).not.toHaveBeenCalled();
  });

  it('logs a failed write and does not throw', async () => {
    const logged = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    updateUserSettings.mockRejectedValue(new Error('down'));

    await expect(storePreferredLocale(dataWriter, { settings: {} }, 'en')).resolves.toBeUndefined();
    expect(logged).toHaveBeenCalledTimes(1);
    expect(String(logged.mock.calls[0][0])).toContain('down');
  });
});
