import { describe, expect, it } from 'vitest';
import { privacyFacts } from './privacyFacts';

const bank = { contestantApp: { servedEntityTypes: { candidate: { registrationModes: ['identity_provider'] } } } };

describe('privacyFacts', () => {
  it('names only hosting to a voter of a project with nothing set', () => {
    expect(privacyFacts({ settings: {}, audience: 'voter', analyticsActive: false })).toEqual({
      generatedProcessors: ['hosting']
    });
  });

  it('adds analytics when a provider is active', () => {
    expect(privacyFacts({ settings: {}, audience: 'voter', analyticsActive: true }).generatedProcessors).toEqual([
      'hosting',
      'analytics'
    ]);
  });

  it('describes mail, bank identification and AI processing to contestants only', () => {
    const settings = { ...bank, privacy: { aiProcessing: true } } as Parameters<typeof privacyFacts>[0]['settings'];
    expect(privacyFacts({ settings, audience: 'contestant', analyticsActive: true }).generatedProcessors).toEqual([
      'hosting',
      'mail',
      'analytics',
      'identity',
      'ai'
    ]);
    expect(privacyFacts({ settings, audience: 'voter', analyticsActive: false }).generatedProcessors).toEqual([
      'hosting'
    ]);
  });

  it('names the bot check to contestants while it is on, and never to voters', () => {
    const on = { settings: {}, analyticsActive: false, botCheckActive: true };
    expect(privacyFacts({ ...on, audience: 'contestant' }).generatedProcessors).toContain('botCheck');
    expect(privacyFacts({ ...on, audience: 'voter' }).generatedProcessors).not.toContain('botCheck');
    expect(
      privacyFacts({ settings: {}, analyticsActive: false, audience: 'contestant' }).generatedProcessors
    ).not.toContain('botCheck');
  });

  it('leaves the AI line out unless the setting is on', () => {
    expect(
      privacyFacts({ settings: { privacy: {} }, audience: 'contestant', analyticsActive: false }).generatedProcessors
    ).toEqual(['hosting', 'mail']);
  });

  it('falls back to the contact address for privacy questions', () => {
    const admin = { email: 'help@example.org' };
    expect(privacyFacts({ settings: { admin }, audience: 'voter', analyticsActive: false }).contactEmail).toBe(
      'help@example.org'
    );
    expect(
      privacyFacts({
        settings: { admin, privacy: { contactEmail: 'privacy@example.org' } },
        audience: 'voter',
        analyticsActive: false
      }).contactEmail
    ).toBe('privacy@example.org');
  });

  it('links the authority only by an http or https address', () => {
    function of(supervisoryAuthorityUrl: string): string | undefined {
      return privacyFacts({
        settings: { privacy: { supervisoryAuthorityUrl } },
        audience: 'voter',
        analyticsActive: false
      }).supervisoryAuthorityUrl;
    }
    expect(of('https://tietosuoja.fi')).toBe('https://tietosuoja.fi');
    expect(of('javascript:alert(1)')).toBeUndefined();
  });
});
