import { describe, expect, it } from 'vitest';
import { privacyDetails } from './privacyDetails';

const bank = { contestantApp: { servedEntityTypes: { candidate: { registrationModes: ['identity_provider'] } } } };

describe('privacyDetails', () => {
  it('states the deletion day only when it is a date', () => {
    function on(deleteContestantDataOn: string): string | undefined {
      return privacyDetails({
        settings: { privacy: { deleteContestantDataOn } },
        audience: 'voter',
        analyticsActive: false
      }).deletionDate;
    }
    expect(on('2027-06-30')).toBe('2027-06-30');
    expect(on('soon')).toBeUndefined();
  });

  it('names only hosting to a voter of a project with nothing set', () => {
    expect(privacyDetails({ settings: {}, audience: 'voter', analyticsActive: false })).toEqual({
      processors: ['hosting']
    });
  });

  it('adds analytics when a provider is active', () => {
    expect(privacyDetails({ settings: {}, audience: 'voter', analyticsActive: true }).processors).toEqual([
      'hosting',
      'analytics'
    ]);
  });

  it('describes mail, bank identification and AI processing to contestants only', () => {
    const settings = { ...bank, privacy: { aiProcessing: true } } as Parameters<typeof privacyDetails>[0]['settings'];
    expect(privacyDetails({ settings, audience: 'contestant', analyticsActive: true }).processors).toEqual([
      'hosting',
      'mail',
      'analytics',
      'identity',
      'ai'
    ]);
    expect(privacyDetails({ settings, audience: 'voter', analyticsActive: false }).processors).toEqual(['hosting']);
  });

  it('leaves the AI line out unless the setting is on', () => {
    expect(
      privacyDetails({ settings: { privacy: {} }, audience: 'contestant', analyticsActive: false }).processors
    ).toEqual(['hosting', 'mail']);
  });

  it('falls back to the contact address for privacy questions', () => {
    const admin = { email: 'help@example.org' };
    expect(privacyDetails({ settings: { admin }, audience: 'voter', analyticsActive: false }).contactEmail).toBe(
      'help@example.org'
    );
    expect(
      privacyDetails({
        settings: { admin, privacy: { contactEmail: 'privacy@example.org' } },
        audience: 'voter',
        analyticsActive: false
      }).contactEmail
    ).toBe('privacy@example.org');
  });

  it('links the authority only by an http or https address', () => {
    function of(supervisoryAuthorityUrl: string): string | undefined {
      return privacyDetails({
        settings: { privacy: { supervisoryAuthorityUrl } },
        audience: 'voter',
        analyticsActive: false
      }).supervisoryAuthorityUrl;
    }
    expect(of('https://tietosuoja.fi')).toBe('https://tietosuoja.fi');
    expect(of('javascript:alert(1)')).toBeUndefined();
  });
});
