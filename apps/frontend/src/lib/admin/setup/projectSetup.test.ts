/**
 * The setup's answers: what is offered and what is wrong with them, the settings, elections and constituency groups they make, and the way back from a stored setup to the same answers.
 */
import { INTERCHANGE_CLEAR_TOKEN } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import {
  adoptStep,
  electionGroupId,
  emptyElection,
  groupIdsOf,
  initialAnswers,
  isSetupOnly,
  isStepChanged,
  offeredArrangements,
  offeredEntityTypes,
  savedSteps,
  SetupAnswersSchema,
  setupDocument,
  setupErrors,
  setupSettings,
  stepAnswers
} from './projectSetup';
import type { SetupAnswers, SetupElection, SetupOptions } from './projectSetup';

const OPTIONS: SetupOptions = { pool: ['en', 'fi', 'sv'] };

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

  it('tells who the elections nominate', () => {
    expect(offeredEntityTypes([election('a', { shape: 'candidate_only' })])).toEqual(['candidate']);
    expect(offeredEntityTypes([election('a', { shape: 'organization_only' })])).toEqual(['organization']);
    expect(offeredEntityTypes([election('a', { shape: 'candidate_only' }), election('b')])).toHaveLength(2);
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
    ['an unnamed group', { groupNames: {} }, 'group-whole-area', 'missingLanguage']
  ])('refuses %s', (_, values, field, code) => {
    expect(setupErrors(answersOf(values), OPTIONS)).toContainEqual(expect.objectContaining({ field, code }));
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

describe('setupDocument before the arrangement is answered in full', () => {
  it('makes the elections alone while no arrangement is chosen', () => {
    const { elections, constituency_groups, constituencies } = setupDocument(answersOf({ arrangement: null }));
    expect(elections.map((row) => row.constituency_groups)).toEqual([[]]);
    expect(constituency_groups).toEqual([]);
    expect(constituencies).toEqual([]);
  });

  it('keeps the groups that have a name, and holds an election without one in none', () => {
    const answers = answersOf({
      arrangement: 'separate',
      elections: TWO,
      groupNames: { 'districts-1': { fi: 'Alueet' } }
    });
    const { elections, constituency_groups } = setupDocument(answers);
    expect(constituency_groups.map((row) => row.external_id)).toEqual(['districts-1']);
    expect(elections.map((row) => row.constituency_groups)).toEqual([['districts-1'], []]);
  });

  it('makes no group of an arrangement that the number of elections does not offer', () => {
    const answers = answersOf({ arrangement: 'nested', groupNames: NAMES });
    expect(setupDocument(answers).constituency_groups).toEqual([]);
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
    const stored = { locales: ['fi'], defaultLocale: 'fi', constituencyGroups: [] };
    expect(initialAnswers({ ...stored, elections }, OPTIONS).elections.map(({ number }) => number)).toEqual([3, 2]);
  });

  it('is taken only once', () => {
    const elections = THREE.map((e) => ({ ...e, number: 1 }));
    expect(SetupAnswersSchema.safeParse(answersOf({ elections })).success).toBe(false);
  });
});

describe('setupSettings', () => {
  it('lists in the results what the elections nominate', () => {
    expect(setupSettings(answersOf())).toEqual({ 'results.sections': ['candidate', 'organization'] });
    expect(setupSettings({ elections: [election('a', { shape: 'candidate_only' })] })).toEqual({
      'results.sections': ['candidate']
    });
  });
});

describe('initialAnswers', () => {
  it('starts an empty project with its default language and one unnamed election', () => {
    const answers = initialAnswers(
      { locales: null, defaultLocale: 'fi', elections: [], constituencyGroups: [] },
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
      constituencyGroups: groups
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
    const stored = { locales: ['fi'], defaultLocale: 'fi' };
    expect(initialAnswers({ ...stored, elections, constituencyGroups }, OPTIONS).arrangement).toBe('shared');
    expect(initialAnswers({ ...stored, elections: [], constituencyGroups }, OPTIONS).arrangement).toBe('single');
  });

  it('knows a row made by other means', () => {
    const row = { id: '1', external_id: null };
    expect(isSetupOnly({ elections: [row], constituencyGroups: [] })).toBe(false);
    expect(isSetupOnly({ elections: [], constituencyGroups: [{ ...row, external_id: 'regions' }] })).toBe(false);
  });
});

describe('savedSteps', () => {
  const group = { id: 'g', external_id: 'whole-area', name: { fi: 'Kaupunki' } };
  const row = { id: 'e', external_id: 'election-1', name: { fi: 'Vaalit' } };

  function stepsOf(stored: Parameters<typeof savedSteps>[0]) {
    return savedSteps(stored, initialAnswers(stored, OPTIONS));
  }

  it('has nothing saved in an empty project whose languages nobody has chosen', () => {
    expect(stepsOf({ locales: null, defaultLocale: 'fi', elections: [], constituencyGroups: [] })).toEqual({
      languages: false,
      elections: false,
      constituencies: false
    });
  });

  it('counts the arrangement once every election is held in a group', () => {
    const stored = { locales: ['fi'], defaultLocale: 'fi', constituencyGroups: [group] };
    expect(stepsOf({ ...stored, elections: [row] })).toEqual({
      languages: true,
      elections: true,
      constituencies: false
    });
    expect(stepsOf({ ...stored, elections: [{ ...row, constituency_group_ids: ['g'] }] }).constituencies).toBe(true);
  });

  it('does not count an arrangement whose group has no name in the default language', () => {
    const stored = {
      locales: ['fi'],
      defaultLocale: 'fi',
      constituencyGroups: [{ ...group, name: { en: 'City' } }],
      elections: [{ ...row, constituency_group_ids: ['g'] }]
    };
    expect(stepsOf(stored).constituencies).toBe(false);
  });
});

describe('stepAnswers, adoptStep and isStepChanged', () => {
  const stored = answersOf({ arrangement: 'nested', elections: TWO, groupNames: NAMES });

  it('sends the languages of the page with everything else as stored', () => {
    const draft = { ...stored, locales: ['fi'], arrangement: 'shared' as const };
    expect(stepAnswers('languages', stored, draft)).toEqual({ ...stored, locales: ['fi'] });
    expect(isStepChanged('languages', stored, draft)).toBe(true);
    expect(isStepChanged('elections', stored, draft)).toBe(false);
  });

  it('sends the elections of the page with their stored levels, and drops an arrangement they no longer offer', () => {
    const draft = { ...stored, elections: [{ ...TWO[0], level: 'smaller' as const, date: '2027-01-01' }] };
    const sent = stepAnswers('elections', stored, draft);
    expect(sent.elections).toEqual([{ ...TWO[0], date: '2027-01-01' }]);
    expect(sent.arrangement).toBeNull();
    expect(isStepChanged('elections', stored, draft)).toBe(true);
  });

  it('sends the arrangement, names and levels of the page with the stored elections', () => {
    const draft = {
      ...stored,
      elections: TWO.map((e) => ({ ...e, name: { fi: 'Muu' }, level: 'larger' as const })),
      groupNames: { ...NAMES, 'larger-areas': { fi: 'Maakunnat' } }
    };
    const sent = stepAnswers('constituencies', stored, draft);
    expect(sent.elections).toEqual(TWO.map((e) => ({ ...e, level: 'larger' })));
    expect(sent.groupNames['larger-areas']).toEqual({ fi: 'Maakunnat' });
    expect(isStepChanged('constituencies', stored, draft)).toBe(true);
  });

  it('does not count the names of groups the arrangement does not ask for', () => {
    const draft = { ...stored, groupNames: { ...NAMES, districts: { fi: 'Muu' } } };
    expect(isStepChanged('constituencies', stored, draft)).toBe(false);
  });

  it('takes a saved step as it is now stored and keeps what is on the page of the others', () => {
    const draft = {
      ...stored,
      locales: ['fi'],
      elections: [{ ...TWO[0], name: { fi: 'Muu' } }],
      groupNames: { ...NAMES, districts: { fi: 'Muu' } }
    };
    const adopted = adoptStep('languages', stored, draft);
    expect(adopted).toEqual({ ...draft, locales: stored.locales });
    expect(isStepChanged('languages', stored, adopted)).toBe(false);
    expect(isStepChanged('elections', stored, adopted)).toBe(true);

    expect(adoptStep('elections', stored, draft).elections).toEqual(stored.elections);
    expect(adoptStep('elections', stored, draft).locales).toEqual(['fi']);
    expect(adoptStep('constituencies', stored, draft)).toMatchObject({
      arrangement: stored.arrangement,
      groupNames: stored.groupNames,
      elections: draft.elections
    });
  });
});
