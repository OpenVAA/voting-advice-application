import { describe, expect, it } from 'vitest';
import { withinFeatures } from './withinFeatures';
import type { StoredSettings } from '@openvaa/app-shared';

const SETTINGS: StoredSettings = {
  footer: { showCredit: false },
  header: { showHelp: false },
  contestantApp: { servedEntityTypes: { candidate: { registrationModes: ['identity_provider', 'email'] } } }
};

describe('withinFeatures of the settings', () => {
  it('keeps everything where every feature is allowed or the features are named', () => {
    expect(withinFeatures('settings', SETTINGS, null)).toEqual(SETTINGS);
    expect(withinFeatures('settings', SETTINGS, ['identity_provider', 'hide_credit'])).toEqual(SETTINGS);
  });

  it('leaves out what the features do not allow, and nothing else', () => {
    expect(withinFeatures('settings', SETTINGS, [])).toEqual({
      footer: {},
      header: { showHelp: false },
      contestantApp: { servedEntityTypes: { candidate: { registrationModes: ['email'] } } }
    });
    expect(SETTINGS.footer).toEqual({ showCredit: false });
  });
});

describe('withinFeatures of the customization', () => {
  const CUSTOMIZATION = { theme: {}, font: {}, favicon: {}, publisherLogo: {}, publisherName: {}, poster: {} };

  it('leaves out the look of its own only without the feature', () => {
    expect(withinFeatures('customization', CUSTOMIZATION, ['branding'])).toEqual(CUSTOMIZATION);
    expect(withinFeatures('customization', CUSTOMIZATION, ['llm'])).toEqual({ publisherName: {}, poster: {} });
    expect(withinFeatures('customization', null, [])).toBeNull();
  });
});
