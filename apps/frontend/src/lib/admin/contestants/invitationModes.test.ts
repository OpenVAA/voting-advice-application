import { describe, expect, it } from 'vitest';
import { invitationModes } from './invitationModes';
import type { ContestantAppSettingsInput } from '@openvaa/app-shared';

const contestantApp = {
  servedEntityTypes: {
    candidate: { registrationModes: ['identity_provider', 'code', 'email'] },
    organization: { registrationModes: ['code'] }
  }
};

describe('invitationModes', () => {
  it('offers email and codes in one order, for a type that the settings allow them for', () => {
    const settings = { contestantApp } as ContestantAppSettingsInput;
    expect(invitationModes(settings, 'candidate')).toEqual(['email', 'code']);
    expect(invitationModes(settings, 'organization')).toEqual(['code']);
  });

  it.each([{ contestantApp: false }, { contestantEditing: 'locked' }])('offers none with %o', (access) => {
    expect(invitationModes({ contestantApp, access } as ContestantAppSettingsInput, 'candidate')).toEqual([]);
  });
});
