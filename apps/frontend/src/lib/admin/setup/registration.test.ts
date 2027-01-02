import { describe, expect, it } from 'vitest';
import {
  effectiveRegistration,
  registrationErrors,
  registrationSettings,
  sameRegistration,
  storedRegistration
} from './registration';
import type { RegistrationAnswer, RegistrationOffer } from './registration';

const OFFER: RegistrationOffer = { types: ['organization'], modes: ['email', 'code'] };
const BOTH: RegistrationAnswer = {
  candidate: { registrationModes: ['email'] },
  organization: { registrationModes: ['code', 'identity_provider', 'email'] }
};

describe('effectiveRegistration', () => {
  it('leaves out what is not offered', () => {
    expect(effectiveRegistration(BOTH, OFFER)).toEqual({ organization: { registrationModes: ['email', 'code'] } });
    expect(effectiveRegistration(null, OFFER)).toBeNull();
  });
});

describe('registrationErrors', () => {
  it.each<[RegistrationAnswer, Array<string>]>([
    [BOTH, []],
    [null, []],
    [{}, ['answer']],
    [{ candidate: { registrationModes: ['email'] } }, ['answer']],
    [{ organization: { registrationModes: ['identity_provider'] } }, ['organization']]
  ])('of %j are %j', (answer, errors) => {
    expect(registrationErrors(answer, OFFER)).toEqual(errors);
  });

  it('asks for an answer, also for nobody, while no election nominates anybody', () => {
    expect(registrationErrors(null, { ...OFFER, types: [] })).toEqual(['answer']);
  });
});

describe('registrationSettings and storedRegistration', () => {
  const SERVED = 'contestantApp.servedEntityTypes';

  it('leave the opening of the Contestant App alone for somebody', () => {
    const settings = registrationSettings(BOTH, OFFER, null);
    expect(settings).toEqual({ [SERVED]: { organization: { registrationModes: ['email', 'code'] } } });
    expect(sameRegistration(storedRegistration(settings[SERVED] as RegistrationAnswer, true, OFFER), BOTH, OFFER)).toBe(
      true
    );
  });

  it('close the app for nobody, and read nobody back', () => {
    const settings = registrationSettings(null, OFFER, BOTH);
    expect(settings).toEqual({
      'access.contestantApp': false,
      [SERVED]: { organization: { registrationModes: [] } }
    });
    expect(registrationSettings(null, OFFER, { candidate: { registrationModes: [] } })).toEqual(settings);
    expect(storedRegistration(settings[SERVED] as RegistrationAnswer, true, OFFER)).toBeNull();
  });

  it('read settings that let nobody register as no answer until the step is saved', () => {
    expect(storedRegistration({ candidate: { registrationModes: [] } }, false, OFFER)).toEqual({});
  });
});
