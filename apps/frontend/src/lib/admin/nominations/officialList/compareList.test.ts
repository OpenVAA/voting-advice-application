import { describe, expect, it } from 'vitest';
import { criteriaOf, guessMapping, rowsOf } from './columns';
import {
  changeOf,
  compareList,
  isWritable,
  namePartsOf,
  partyWaits,
  strongSuggestionOf,
  waitsForParty
} from './compareList';
import type { CompareInput } from './compareList';
import type { ListTable, OfficialListData } from './officialList.type';

function named(id: string, name: string, external_id: string | null = null) {
  return {
    id,
    name: { en: name },
    short_name: null,
    external_id
  };
}
function candidate(id: string, first_name: string, last_name: string, external_id = `candidate-${id}`) {
  return {
    id,
    first_name,
    last_name,
    external_id
  };
}
function nomination(
  candidate_id: string,
  constituency_id: string,
  organization_id: string | null,
  rest: Partial<OfficialListData['nominations'][number]> = {}
): OfficialListData['nominations'][number] {
  return {
    id: `n-${candidate_id}`,
    candidate_id,
    constituency_id,
    organization_id,
    election_symbol: null,
    updated_at: 'v1',
    confirmed: false,
    public: false,
    waiting: false,
    ...rest
  };
}

const DATA: OfficialListData = {
  elections: [{ id: 'e', name: null }],
  election: { id: 'e', round: 1, parent_required: true },
  constituencies: [named('north', 'North', '01'), named('south', 'South', '02')],
  organizations: [named('red', 'Red Party'), named('blue', 'Blue Party')],
  candidates: [
    candidate('matti', 'Matti', 'Virtanen'),
    candidate('maija', 'Maija', 'Virtanen'),
    candidate('anna', 'Anna-Liisa', 'Äijälä'),
    candidate('pekka', 'Pekka', 'Korhonen', 'x-1'),
    candidate('timo1', 'Timo', 'Laine'),
    candidate('timo2', 'Timo', 'Laine'),
    candidate('gone', 'Gone', 'Person')
  ],
  nominations: [
    nomination('matti', 'north', 'red', { confirmed: true, public: true, election_symbol: '1' }),
    nomination('maija', 'north', 'red', { election_symbol: '2' }),
    nomination('anna', 'north', 'red', { election_symbol: '3' }),
    nomination('timo1', 'north', 'red'),
    nomination('timo2', 'south', 'red'),
    nomination('gone', 'south', 'blue', { confirmed: true, public: true })
  ]
};

const HEADER = ['Number', 'Name', 'Personal ID', 'Constituency', 'Party'];

function compare(table: Array<Array<string>>, input: Partial<CompareInput> = {}, header = HEADER) {
  const list: ListTable = { header, rows: table };
  const mapping = guessMapping(header);
  return compareList({
    rows: rowsOf(list, mapping),
    data: DATA,
    matches: {},
    unidentified: {},
    criteria: criteriaOf(mapping),
    choices: {},
    valueChoices: { constituency: {}, party: {} },
    ...input
  });
}

function byCode(...ids: Array<[number, string]>) {
  return {
    matches: { identity_code: new Map(ids.map(([index, id]) => [index, [id]])) },
    unidentified: {
      identity_code: new Set(DATA.candidates.map(({ id }) => id).filter((id) => !ids.some(([, own]) => own === id)))
    }
  };
}

describe('compareList', () => {
  it('gives every kind of row its state, and the nominations no row is of', () => {
    const { rows, absent, valueTexts } = compare(
      [
        ['1', 'Virtanen Matti', 'a', 'North', 'Red Party'],
        ['2', 'Virtanen Maija', 'b', '01', 'RED PARTY'],
        ['3', 'Äijälä Anna-Liisa', 'c', 'South', 'Blue party'],
        ['4', 'Korhonen Pekka', 'd', 'South', 'Blue party'],
        ['5', 'Laine Timo', '', 'East', 'Red Party'],
        ['6', 'Nobody Known', 'e', 'North', 'Red Party'],
        ['7', 'Laine Timo', '', 'North', 'Green'],
        ['4', 'Korhonen Pekka', 'd', 'South', 'Blue party']
      ],
      byCode([0, 'matti'], [1, 'maija'], [2, 'anna'], [3, 'pekka'], [7, 'pekka'])
    );
    expect(rows.map(({ status }) => status)).toEqual([
      'published',
      'confirmable',
      'differs',
      'not_nominated',
      'choose',
      'unknown',
      'choose',
      'duplicate'
    ]);
    expect(rows[2].differences).toEqual(['constituency', 'party']);
    expect(absent.map(({ candidate: { id } }) => id)).toEqual(['gone']);
    expect(valueTexts).toEqual({
      constituency: [{ key: 'east', text: 'East', count: 1 }],
      party: [{ key: 'green', text: 'Green', count: 1 }]
    });
  });

  it('uses the constituency and party an administrator chose for a text', () => {
    const { rows, valueTexts } = compare([['2', 'Maija Virtanen', 'b', 'Pohjoinen', 'Punaiset']], {
      ...byCode([0, 'maija']),
      valueChoices: { constituency: { pohjoinen: 'north' }, party: { punaiset: 'red' } }
    });
    expect(rows[0].status).toBe('confirmable');
    // The texts stay listed, so that the choice can be changed.
    expect(valueTexts).toEqual({
      constituency: [{ key: 'pohjoinen', text: 'Pohjoinen', count: 1, chosen: 'north' }],
      party: [{ key: 'punaiset', text: 'Punaiset', count: 1, chosen: 'red' }]
    });
  });

  it('asks again about a text whose choice is not of the election, and takes a chosen party for blank cells', () => {
    const { rows, valueTexts } = compare(
      [
        ['2', 'Maija Virtanen', 'b', 'Pohjoinen', 'North List'],
        ['3', 'Anna Äijälä', 'c', 'North', '']
      ],
      {
        ...byCode([0, 'maija'], [1, 'anna']),
        valueChoices: { constituency: { pohjoinen: 'elsewhere' }, party: { 'north list': '', '': 'red' } }
      }
    );
    expect(rows.map(({ status, unknownValues }) => [status, unknownValues])).toEqual([
      ['unknown_value', ['constituency', 'party']],
      ['confirmable', []]
    ]);
    expect(valueTexts.constituency).toEqual([{ key: 'pohjoinen', text: 'Pohjoinen', count: 1 }]);
    expect(valueTexts.party).toEqual([
      { key: 'north list', text: 'North List', count: 1 },
      { key: '', text: '', count: 1, chosen: 'red' }
    ]);
  });

  it('calls a matched row with an unknown party unknown, and nothing of its candidate absent', () => {
    const { rows, absent } = compare([['2', 'Maija Virtanen', 'b', 'North', 'Green']], byCode([0, 'maija']));
    expect(rows[0]).toMatchObject({ status: 'unknown_value', unknownValues: ['party'] });
    expect(absent.some(({ candidate: { id } }) => id === 'maija')).toBe(false);
  });

  it("asks which person it is when a code's holder has quite another name, and only notes a small difference", () => {
    const { rows } = compare(
      [
        ['2', 'Somebody Else', 'b', 'North', 'Red Party'],
        ['3', 'Anna Äijälä-Laine', 'c', 'North', 'Red Party']
      ],
      byCode([0, 'maija'], [1, 'anna'])
    );
    expect(rows[0]).toMatchObject({ status: 'choose', suggestions: [{ candidateId: 'maija', strong: false }] });
    expect(rows[1]).toMatchObject({ status: 'confirmable', otherName: true });
  });

  it('confirms neither of two who share a birth date without the name, and each with it', () => {
    const header = ['Name', 'Date of birth', 'Constituency', 'Party'];
    const shared = {
      matches: { birth_date: new Map([0, 1, 2].map((index) => [index, ['matti', 'maija']])) },
      unidentified: { birth_date: new Set<string>() }
    };
    const { rows } = compare(
      [
        ['', '15.1.1990', 'North', 'Red Party'],
        ['Virtanen Maija', '15.1.1990', 'North', 'Red Party'],
        ['Virtanen Matti Juhani', '15.1.1990', 'North', 'Red Party']
      ],
      shared,
      header
    );
    expect(rows[0].status).toBe('choose');
    expect(rows[0].suggestions.map(({ candidateId }) => candidateId).sort()).toEqual(['maija', 'matti']);
    expect(rows.slice(1).map(({ candidate }) => candidate?.id)).toEqual(['maija', 'matti']);
  });

  it('never decides between two of one name, but suggests the one the constituency tells', () => {
    const undecided = compare([['', 'Timo Laine', '', 'East', 'Red Party']]).rows[0];
    expect(undecided.status).toBe('choose');
    expect(strongSuggestionOf(undecided)).toBeUndefined();
    const told = compare([['', 'Laine, Timo', '', 'South', 'Red Party']]).rows[0];
    expect(told.status).toBe('choose');
    expect(strongSuggestionOf(told)).toBe('timo2');
  });

  it('does not suggest for bulk a namesake whose own identity code is another', () => {
    const { rows } = compare([['2', 'Maija Virtanen', 'z', 'North', 'Red Party']], {
      matches: {},
      unidentified: { identity_code: new Set<string>() }
    });
    expect(rows[0]).toMatchObject({ status: 'choose', suggestions: [{ candidateId: 'maija', strong: false }, {}] });
  });

  it('does not suggest the person another row is of', () => {
    const table = [
      ['1', 'Virtanen Matti', 'a', 'North', 'Red Party'],
      ['9', 'Virtanen Mervi', '', 'North', 'Red Party']
    ];
    expect(compare(table, byCode([0, 'matti'])).rows[1].suggestions.map(({ candidateId }) => candidateId)).toEqual([
      'maija'
    ]);
  });

  it('takes a candidate by the external id', () => {
    const { rows } = compare([['X-1', 'North', 'Red Party']], {}, ['External ID', 'Constituency', 'Party']);
    expect(rows[0]).toMatchObject({ status: 'not_nominated', candidate: { id: 'pekka' } });
  });

  it('gives the same matches for a list in three notations', () => {
    const notations = [
      [
        ['1', 'Virtanen Matti', 'a', 'North', 'Red Party'],
        ['3', 'Äijälä Anna-Liisa', '', 'North', 'Red Party']
      ],
      [
        ['1', 'MATTI  VIRTANEN', 'a', '01', 'RED PARTY'],
        ['3', 'ANNA LIISA ÄIJÄLÄ', '', '01', 'RED PARTY']
      ],
      [
        ['1', 'Virtanen, Matti', 'a', 'north ', 'red-party'],
        ['3', 'A\u0308ija\u0308la\u0308, Anna–Liisa', '', 'NORTH', 'Red  Party']
      ]
    ];
    const results = notations.map((table) =>
      compare(table, byCode([0, 'matti'])).rows.map((row) => [row.status, row.candidate?.id, strongSuggestionOf(row)])
    );
    expect(results[0]).toEqual([
      ['published', 'matti', undefined],
      ['choose', undefined, 'anna']
    ]);
    expect(results[1]).toEqual(results[0]);
    expect(results[2]).toEqual(results[0]);
  });

  it('follows a choice, and calls contradicting rows of one candidate duplicates', () => {
    const table = [
      ['', 'Timo Laine', '', 'North', 'Red Party'],
      ['', 'Timo Laine', '', 'South', 'Blue Party'],
      ['', 'Timo Laine', '', 'North', 'Blue Party']
    ];
    const { rows, absent } = compare(table, {
      choices: { 0: { candidateId: 'timo1' }, 1: { candidateId: 'timo2' }, 2: { candidateId: 'timo2' } }
    });
    expect(rows.map(({ status }) => status)).toEqual(['confirmable', 'duplicate', 'duplicate']);
    expect(absent.some(({ candidate: { id } }) => id === 'timo2')).toBe(false);
  });

  it('shows a row already confirmed for a candidate known by name alone', () => {
    expect(compare([['1', 'Matti Virtanen', '', 'North', 'Red Party']]).rows[0].status).toBe('published');
  });

  it('compares nothing the list does not have', () => {
    const { rows } = compare([['Maija Virtanen', 'North']], { choices: { 0: { candidateId: 'maija' } } }, [
      'Name',
      'Constituency'
    ]);
    expect(rows[0].status).toBe('confirmable');
  });
});

describe('changeOf', () => {
  function change(row: Array<string>, choice: 'create' | { candidateId: string }) {
    return changeOf(compare([row], { choices: { 0: choice } }).rows[0], 'e');
  }

  it('confirms a nomination as it stands', () => {
    expect(change(['2', 'M', '', 'North', 'Red Party'], { candidateId: 'maija' })).toEqual({
      action: 'confirm',
      id: 'n-maija',
      version: 'v1'
    });
  });

  it('keeps the parent while the party is the same, and names the party otherwise', () => {
    expect(change(['9', 'M', '', 'North', 'Red Party'], { candidateId: 'maija' })).toMatchObject({
      action: 'correct',
      nomination: { election_symbol: '9', parent: { kind: 'keep' } }
    });
    expect(change(['', 'M', '', 'South', 'Red Party'], { candidateId: 'maija' })).toMatchObject({
      nomination: {
        constituency_id: 'south',
        election_symbol: '2',
        parent: { kind: 'keep' }
      }
    });
    expect(change(['', 'M', '', 'South', 'Blue Party'], { candidateId: 'maija' })).toMatchObject({
      nomination: {
        constituency_id: 'south',
        parent: { kind: 'entity', entity_type: 'organization', entity_id: 'blue' }
      }
    });
  });

  it('leaves out a nomination that waits for a party the list says nothing of, and corrects one it names', () => {
    const waiting: OfficialListData = {
      ...DATA,
      election: { ...DATA.election, parent_required: false },
      nominations: [nomination('pekka', 'north', null, { waiting: true, election_symbol: '4' })]
    };
    const input = { data: waiting, choices: { 0: { candidateId: 'pekka' } } };
    const header = ['Number', 'Name', 'Constituency'];
    for (const [row, status] of [
      [['4', 'P', 'North'], 'confirmable'],
      [['5', 'P', 'North'], 'differs'],
      [['4', 'P', 'South'], 'differs']
    ] as const) {
      const [compared] = compare([[...row]], input, header).rows;
      expect(compared.status).toBe(status);
      expect(waitsForParty(compared)).toBe(true);
      expect(isWritable(compared)).toBe(false);
      expect(changeOf(compared, 'e')).toBeUndefined();
    }

    const [named] = compare([['4', 'P', '', 'North', 'Red Party']], input).rows;
    expect(waitsForParty(named)).toBe(false);
    expect(changeOf(named, 'e')).toMatchObject({
      action: 'correct',
      nomination: { parent: { kind: 'entity', entity_id: 'red' } }
    });
  });

  it('confirms nothing under a party that waits for an alliance, but corrects what differs', () => {
    const waiting: OfficialListData = {
      ...DATA,
      nominations: [nomination('maija', 'north', 'red', { confirmed: true, waiting: true, election_symbol: '2' })]
    };
    function compareOne(symbol: string, party: string) {
      return compare([[symbol, 'M', '', 'North', party]], { data: waiting, choices: { 0: { candidateId: 'maija' } } })
        .rows[0];
    }
    const equal = compareOne('2', 'Red Party');
    expect(equal.status).toBe('confirmable');
    expect(partyWaits(equal)).toBe(true);
    expect(changeOf(equal, 'e')).toBeUndefined();

    const corrected = compareOne('9', 'Red Party');
    expect(partyWaits(corrected)).toBe(true);
    expect(changeOf(corrected, 'e')).toMatchObject({ action: 'correct', nomination: { parent: { kind: 'keep' } } });

    const moved = compareOne('2', 'Blue Party');
    expect(partyWaits(moved)).toBe(false);
    expect(changeOf(moved, 'e')).toMatchObject({ nomination: { parent: { kind: 'entity', entity_id: 'blue' } } });
  });

  it('adds a nomination, and a new candidate with one', () => {
    expect(change(['', 'P', '', 'South', 'Red Party'], { candidateId: 'pekka' })).toMatchObject({
      action: 'add',
      entity_id: 'pekka'
    });
    expect(change(['', 'Uusi, Ulla', '', 'South', 'Red Party'], 'create')).toMatchObject({
      action: 'create',
      values: { first_name: 'Ulla', last_name: 'Uusi' }
    });
  });

  it('offers nothing for a row that is undecided', () => {
    expect(changeOf(compare([['', 'Timo Laine', '', 'North', 'Red Party']]).rows[0], 'e')).toBeUndefined();
  });

  it('takes the last word of a plain name as the last name', () => {
    expect(namePartsOf({ index: 0, name: 'Ulla Maria Uusi', identifiers: {} })).toEqual({
      first_name: 'Ulla Maria',
      last_name: 'Uusi'
    });
  });
});
