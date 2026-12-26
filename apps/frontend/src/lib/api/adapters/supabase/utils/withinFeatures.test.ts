import { describe, expect, it } from 'vitest';
import { customizationWithin, settingsWithin } from './withinFeatures';
import type { StoredSettings } from '@openvaa/app-shared';

const SETTINGS: StoredSettings = {
  footer: { showCredit: false },
  header: { showHelp: false },
  contestantApp: { servedEntityTypes: { candidate: { registrationModes: ['identity_provider', 'email'] } } }
};

describe('settingsWithin', () => {
  it('keeps everything where every feature is allowed or the features are named', () => {
    expect(settingsWithin(SETTINGS, null)).toEqual(SETTINGS);
    expect(settingsWithin(SETTINGS, ['bank_auth', 'hide_credit'])).toEqual(SETTINGS);
  });

  it('leaves out what the features do not allow, and nothing else', () => {
    expect(settingsWithin(SETTINGS, [])).toEqual({
      header: { showHelp: false },
      contestantApp: { servedEntityTypes: { candidate: { registrationModes: ['email'] } } }
    });
    expect(SETTINGS.footer).toEqual({ showCredit: false });
  });
});

describe('customizationWithin', () => {
  const CUSTOMIZATION = { theme: {}, font: {}, favicon: {}, publisherLogo: {}, publisherName: {}, poster: {} };

  it('leaves out the look of its own only without the feature', () => {
    expect(customizationWithin(CUSTOMIZATION, ['branding'])).toEqual(CUSTOMIZATION);
    expect(customizationWithin(CUSTOMIZATION, ['llm'])).toEqual({ publisherName: {}, poster: {} });
    expect(customizationWithin(null, [])).toBeNull();
  });
});
