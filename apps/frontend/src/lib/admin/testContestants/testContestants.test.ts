import { describe, expect, it } from 'vitest';
import { manyTestContestants, oneTestContestant } from './testContestants';
import type { TestQuestion, TestSource } from './testContestants';

/** A repeatable stand-in for `Math.random`. */
function seeded(seed = 1): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

const CHOICES = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];

function question(id: string, type: string, extra: Partial<TestQuestion> = {}): TestQuestion {
  return { id, type, info: false, choices: null, customData: null, entityType: null, ...extra };
}

const QUESTIONS = [
  question('scale', 'singleChoiceOrdinal', { choices: CHOICES }),
  question('many', 'multipleChoiceCategorical', { choices: CHOICES, customData: { maxSelections: 2 } }),
  question('rank', 'preferenceOrder', { choices: CHOICES, customData: { maxSelections: 3 } }),
  question('age', 'number', { info: true, customData: { min: 18, max: 99 } }),
  question('slogan', 'text', { info: true, customData: { maxlength: 4 } }),
  question('portrait', 'image', { info: true }),
  question('party-only', 'boolean', { entityType: ['organization'] })
];

function source(extra: Partial<TestSource> = {}): TestSource {
  return {
    elections: [
      { id: 'e1', constituencyIds: ['c1', 'c2'] },
      { id: 'e2', constituencyIds: ['c3'] }
    ],
    questions: QUESTIONS,
    texts: {
      partyName: (letter) => ({ en: `Test Party ${letter}` }),
      partyShortName: (letter) => ({ en: `Test ${letter}` }),
      info: { en: 'Made for trying the apps.' },
      answer: { en: 'A test answer.' }
    },
    partiesHeld: 0,
    random: seeded(),
    ...extra
  };
}

describe('manyTestContestants', () => {
  it('nominates every party in every contest and lists its candidates in each', () => {
    const { organizations, candidates } = manyTestContestants(source(), { parties: 2, listSize: 2, room: 300 });
    expect(organizations.map(({ name }) => name.en)).toEqual(['Test Party A', 'Test Party B']);
    expect(organizations[0].contests).toHaveLength(3);
    expect(candidates).toHaveLength(2 * 3 * 2);
    expect(candidates.every(({ contests }) => contests?.length === 1)).toBe(true);
    expect(new Set(candidates.map(({ organization_key }) => organization_key))).toEqual(
      new Set(organizations.map(({ key }) => key))
    );
  });

  it('names new parties after those the project holds', () => {
    const { organizations } = manyTestContestants(source({ partiesHeld: 26 }), { parties: 1, listSize: 0, room: 300 });
    expect(organizations[0].name.en).toBe('Test Party AA');
  });

  it('stops where the room ends', () => {
    const { organizations, candidates } = manyTestContestants(source(), { parties: 2, listSize: 5, room: 7 });
    expect(organizations).toHaveLength(2);
    expect(candidates).toHaveLength(5);
  });

  it('adds candidates without a party when none is asked for', () => {
    const { organizations, candidates } = manyTestContestants(source(), { parties: 0, listSize: 1, room: 300 });
    expect(organizations).toEqual([]);
    expect(candidates).toHaveLength(3);
    expect(candidates[0].organization_key).toBeUndefined();
  });

  it('answers within the choices and the limits, and leaves an image out', () => {
    const { candidates } = manyTestContestants(source(), { parties: 1, listSize: 5, room: 300 });
    for (const { answers = {} } of candidates) {
      expect(['a', 'b', 'c', 'd']).toContain(answers.scale.value);
      expect((answers.many.value as Array<string>).length).toBeGreaterThan(0);
      expect((answers.many.value as Array<string>).length).toBeLessThanOrEqual(2);
      expect(new Set(answers.rank.value as Array<string>).size).toBe(3);
      expect(answers.age.value).toBeGreaterThanOrEqual(18);
      expect(answers.age.value).toBeLessThanOrEqual(99);
      expect(answers.slogan.value).toEqual({ en: 'A te' });
      expect(answers.portrait).toBeUndefined();
      expect(answers['party-only']).toBeUndefined();
    }
  });
});

describe('oneTestContestant', () => {
  it('fills a candidate in level by level', () => {
    function at(level: Parameters<typeof oneTestContestant>[1]['level']) {
      return oneTestContestant(source(), { kind: 'candidate', level }).candidates[0];
    }

    expect(at('name')).toMatchObject({ answers: {}, contests: [] });
    expect(at('name').info).toBeUndefined();

    expect(at('info').info).toBeDefined();
    expect(Object.keys(at('info').answers ?? {}).sort()).toEqual(['age', 'slogan']);
    expect(at('info').contests).toEqual([]);

    expect(at('nominations').contests?.map(({ election_id }) => election_id)).toEqual(['e1', 'e2']);
    expect(Object.keys(at('nominations').answers ?? {})).not.toContain('scale');

    expect(Object.keys(at('all').answers ?? {}).sort()).toEqual(['age', 'many', 'rank', 'scale', 'slogan']);
    expect(Object.keys(at('most').answers ?? {})).toContain('age');
  });

  it('puts a candidate under the stored test party it is given', () => {
    const { candidates } = oneTestContestant(source(), { kind: 'candidate', level: 'all', organizationId: 'o-1' });
    expect(candidates[0].organization_id).toBe('o-1');
  });

  it('nominates a party in every contest from the nominations level on', () => {
    function party(level: Parameters<typeof oneTestContestant>[1]['level']) {
      return oneTestContestant(source(), { kind: 'organization', level }).organizations[0];
    }
    expect(party('info').contests).toEqual([]);
    expect(party('nominations').contests).toHaveLength(3);
    expect(Object.keys(party('all').answers ?? {})).toContain('party-only');
  });
});
