/**
 * The setup wizard's answers: what is offered and what is wrong with them, the settings, elections and constituency groups they make, and the way back from a stored setup to the same answers.
 */
import { INTERCHANGE_CLEAR_TOKEN } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import {
  effectiveRegistration,
  electionGroupId,
  emptyElection,
  groupIdsOf,
  initialAnswers,
  isSetupOnly,
  offeredArrangements,
  offeredEntityTypes,
  SetupAnswersSchema,
  setupDocument,
  setupErrors,
  setupSettings
} from './projectSetup';
import type { SetupAnswers, SetupElection, SetupOptions } from './projectSetup';

const OPTIONS: SetupOptions = { pool: ['en', 'fi', 'sv'], modes: ['email', 'code'] };

function election(name: string, values: Partial<SetupElection> = {}): SetupElection {
  return { ...emptyElection(1), name: { en: name }, shape: 'organization_list', ...values };
}

function answersOf(values: Partial<SetupAnswers> = {}): SetupAnswers {
  return {
    locales: ['en', 'fi'],
    defaultLocale: 'fi',
    elections: [election('Council', { name: { en: 'Council', fi: ' Valtuusto ' }, date: '2027-04-18' })],
    arrangement: 'single',
    groupNames: { 'whole-area': { fi: 'Kaupunki' } },
    registration: { candidate: { registrationModes: ['email'] } },
    privacy: { controllerName: ' City of Oak ', contactEmail: 'privacy@example.org' },
    ...values
  };
}

const NAMES = {
  districts: { fi: 'Piirit' },
  'districts-1': { fi: 'Alueet' },
  'districts-2': { fi: 'Kunnat' },
  'larger-areas': { fi: 'Alueet' },
  'smaller-areas': { fi: 'Kunnat' }
};
const TWO = [election('Region', { level: 'larger' }), election('Municipality')].map((e, i) => ({
  ...e,
  number: i + 1,
  name: { fi: e.name.en }
}));

describe('what is offered', () => {
  it('offers constituencies by election only for several elections', () => {
    expect(offeredArrangements(1)).toEqual(['single', 'shared']);
    expect(offeredArrangements(2)).toEqual(['single', 'shared', 'separate', 'nested']);
  });

  it('lets only what some election nominates use the Contestant App', () => {
    expect(offeredEntityTypes([election('a', { shape: 'candidate_only' })])).toEqual(['candidate']);
    expect(offeredEntityTypes([election('a', { shape: 'organization_only' })])).toEqual(['organization']);
    expect(offeredEntityTypes([election('a', { shape: 'candidate_only' }), election('b')])).toHaveLength(2);
  });

  it('drops the entity types and the ways of registering that are not offered', () => {
    const registration: SetupAnswers['registration'] = {
      candidate: { registrationModes: ['identity_provider', 'code'] },
      organization: { registrationModes: ['email'] }
    };
    const elections = [election('a', { shape: 'candidate_only' })];
    expect(effectiveRegistration({ elections, registration }, ['email', 'code'])).toEqual({
      candidate: { registrationModes: ['code'] }
    });
  });
});

describe('setupErrors', () => {
  it('accepts complete answers', () => {
    expect(setupErrors(answersOf(), OPTIONS)).toEqual([]);
  });

  it.each<[string, Partial<SetupAnswers>, string, string]>([
    ['no language', { locales: [] }, 'locales', 'missing'],
    ['a language outside the pool', { locales: ['fi', 'xx'] }, 'locales', 'invalid'],
    ['a default that is not chosen', { locales: ['en'] }, 'defaultLocale', 'missing'],
    ['no election', { elections: [] }, 'elections', 'missing'],
    ['no name in the default language', { elections: [election('Council')] }, 'election-0-name', 'missingLanguage'],
    ['a long name', { elections: [election('', { name: { fi: 'a'.repeat(201) } })] }, 'election-0-name', 'tooLong'],
    ['no arrangement', { arrangement: null }, 'arrangement', 'missing'],
    ['an arrangement for several elections', { arrangement: 'nested', groupNames: NAMES }, 'arrangement', 'missing'],
    ['an unnamed group', { groupNames: {} }, 'group-whole-area', 'missingLanguage'],
    [
      'no way of registering',
      { registration: { candidate: { registrationModes: [] } } },
      'registration-candidate',
      'missing'
    ]
  ])('refuses %s', (_, values, field, code) => {
    expect(setupErrors(answersOf(values), OPTIONS)).toContainEqual(expect.objectContaining({ field, code }));
  });

  it('refuses a way of registering that only a deployment with an identity provider has', () => {
    const registration: SetupAnswers['registration'] = { candidate: { registrationModes: ['identity_provider'] } };
    expect(setupErrors(answersOf({ registration }), OPTIONS)).toHaveLength(1);
    expect(setupErrors(answersOf({ registration }), { ...OPTIONS, modes: ['identity_provider'] })).toEqual([]);
  });
});

describe('setupDocument', () => {
  it('makes one constituency of a whole area, and clears what was left empty', () => {
    const { elections, constituency_groups, constituencies } = setupDocument(answersOf());
    const name = { fi: 'Kaupunki', en: INTERCHANGE_CLEAR_TOKEN };
    expect(elections).toEqual([
      {
        external_id: 'election-1',
        name: { fi: 'Valtuusto', en: 'Council' },
        election_date: '2027-04-18',
        nomination_shape: 'organization_list',
        constituency_groups: ['whole-area'],
        sort_order: 0
      }
    ]);
    expect(constituency_groups).toEqual([
      { external_id: 'whole-area', name, constituencies: ['whole-area'], sort_order: 0 }
    ]);
    expect(constituencies).toEqual([{ external_id: 'whole-area', name }]);
  });

  it.each([
    ['shared', ['districts'], ['districts', 'districts']],
    ['separate', ['districts-1', 'districts-2'], ['districts-1', 'districts-2']],
    ['nested', ['larger-areas', 'smaller-areas'], ['larger-areas', 'smaller-areas']]
  ] as const)('holds two elections in %s constituencies', (arrangement, groups, held) => {
    const answers = answersOf({ arrangement, elections: TWO, groupNames: NAMES });
    expect(setupErrors(answers, OPTIONS)).toEqual([]);
    expect(groupIdsOf(answers)).toEqual(groups);
    expect(answers.elections.map((_, i) => electionGroupId(answers, i))).toEqual(held);
    expect(setupDocument(answers).constituencies).toEqual([]);
  });
});

describe('the number of an election', () => {
  const THREE = ['Region', 'Municipality', 'President'].map((fi, i) => ({
    ...election(fi, { number: i + 1 }),
    name: { fi }
  }));
  const groupNames = { 'districts-1': { fi: 'Alueet' }, 'districts-2': { fi: 'Kunnat' }, 'districts-3': { fi: 'Maa' } };

  function rowsOf(answers: SetupAnswers) {
    const { elections, constituency_groups } = setupDocument(answers);
    return {
      elections: elections.map((row) => [row.external_id, row.name.fi, row.constituency_groups]),
      groups: constituency_groups.map((row) => [row.external_id, row.name.fi])
    };
  }

  it('keeps the ids, constituencies and names of the others when one is removed', () => {
    const answers = answersOf({ arrangement: 'separate', elections: THREE, groupNames });
    const before = rowsOf(answers);
    const after = rowsOf({ ...answers, elections: THREE.slice(1) });
    expect(after).toEqual({ elections: before.elections.slice(1), groups: before.groups.slice(1) });
  });

  it('is read back from a stored election, in the order the elections are listed', () => {
    const elections = [
      { id: 'a', external_id: 'election-2', name: { fi: 'Kunta' }, sort_order: 1 },
      { id: 'b', external_id: 'election-3', name: { fi: 'Maa' }, sort_order: 0 }
    ];
    const stored = {
      locales: ['fi'],
      defaultLocale: 'fi',
      constituencyGroups: [],
      registration: null,
      contestantApp: false,
      privacy: { controllerName: '', contactEmail: '' }
    };
    expect(initialAnswers({ ...stored, elections }, OPTIONS).elections.map(({ number }) => number)).toEqual([3, 2]);
  });

  it('is taken only once', () => {
    const elections = THREE.map((e) => ({ ...e, number: 1 }));
    expect(SetupAnswersSchema.safeParse(answersOf({ elections })).success).toBe(false);
  });
});

describe('setupSettings', () => {
  it('opens the Contestant App to those who register, and lists what is nominated', () => {
    expect(setupSettings(answersOf(), OPTIONS.modes)).toEqual({
      'access.contestantApp': true,
      'contestantApp.servedEntityTypes': { candidate: { registrationModes: ['email'] } },
      'results.sections': ['candidate', 'organization'],
      'privacy.controllerName': 'City of Oak',
      'privacy.contactEmail': 'privacy@example.org'
    });
  });

  it('closes the Contestant App when nobody registers', () => {
    const settings = setupSettings(answersOf({ registration: {} }), OPTIONS.modes);
    expect(settings).toMatchObject({
      'access.contestantApp': false,
      'results.sections': ['candidate', 'organization']
    });
    expect(settings).not.toHaveProperty('contestantApp.servedEntityTypes');
  });

  it('stores a privacy detail left empty as none', () => {
    const settings = setupSettings(answersOf({ privacy: { controllerName: '', contactEmail: '' } }), OPTIONS.modes);
    expect(settings).toMatchObject({ 'privacy.controllerName': null, 'privacy.contactEmail': null });
  });
});

describe('initialAnswers', () => {
  it('starts an empty project with its default language and one unnamed election', () => {
    const answers = initialAnswers(
      {
        locales: null,
        defaultLocale: 'fi',
        elections: [],
        constituencyGroups: [],
        registration: { candidate: { registrationModes: ['email'] } },
        contestantApp: true,
        privacy: { controllerName: '', contactEmail: '' }
      },
      OPTIONS
    );
    expect(answers).toMatchObject({
      locales: ['fi'],
      defaultLocale: 'fi',
      arrangement: null,
      elections: [{ name: {} }]
    });
    expect(SetupAnswersSchema.safeParse(answers).success).toBe(true);
  });

  it('reads a stored setup back as the answers that made it', () => {
    const answers = answersOf({ arrangement: 'nested', elections: TWO, groupNames: NAMES });
    const groups = groupIdsOf(answers).map((external_id) => ({
      id: `id-${external_id}`,
      external_id,
      name: NAMES[external_id as keyof typeof NAMES]
    }));
    const elections = answers.elections.map(({ name, shape }, i) => ({
      id: `e${i}`,
      external_id: `election-${i + 1}`,
      name,
      election_date: null,
      nomination_shape: shape,
      constituency_group_ids: [`id-${electionGroupId(answers, i)}`]
    }));
    const stored = {
      locales: ['fi', 'en'],
      defaultLocale: 'fi',
      elections: elections.toReversed(),
      constituencyGroups: groups,
      registration: answers.registration as never,
      contestantApp: true,
      privacy: answers.privacy
    };
    expect(isSetupOnly(stored)).toBe(true);
    expect(initialAnswers(stored, OPTIONS)).toEqual({
      ...answers,
      groupNames: { 'larger-areas': NAMES['larger-areas'], 'smaller-areas': NAMES['smaller-areas'] }
    });
  });

  it('reads the arrangement from the group an election is held in, not from one left of an earlier setup', () => {
    const constituencyGroups = [
      { id: 'old', external_id: 'whole-area', name: {} },
      { id: 'new', external_id: 'districts', name: {} }
    ];
    const elections = [{ id: 'e', external_id: 'election-1', name: {}, constituency_group_ids: ['new'] }];
    const stored = {
      locales: ['fi'],
      defaultLocale: 'fi',
      registration: null,
      contestantApp: false,
      privacy: { controllerName: '', contactEmail: '' }
    };
    expect(initialAnswers({ ...stored, elections, constituencyGroups }, OPTIONS).arrangement).toBe('shared');
    expect(initialAnswers({ ...stored, elections: [], constituencyGroups }, OPTIONS).arrangement).toBe('single');
  });

  it('knows a row made by other means', () => {
    const row = { id: '1', external_id: null };
    expect(isSetupOnly({ elections: [row], constituencyGroups: [] })).toBe(false);
    expect(isSetupOnly({ elections: [], constituencyGroups: [{ ...row, external_id: 'regions' }] })).toBe(false);
  });
});
