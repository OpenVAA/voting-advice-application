import { dynamicSettings, staticSettings } from '@openvaa/app-shared';
import { DataRoot } from '@openvaa/data';
import { describe, expect, it } from 'vitest';
import {
  countNominations,
  electionsOnOfferByNominations,
  fewNominationTypesOf,
  selectionStepsOf
} from './electionsOnOffer';
import type { FewNominationsWarningSettings } from '@openvaa/app-shared';
import type { Constituency, Election, ElectionData } from '@openvaa/data';
import type { NominationCount } from '#lib/api/base/dataTypes.ts';

/**
 * `e1`, `e2` and `e3` are held in `c1` and `c2`; `e4` only in `c3`, a group of its own, so it has a single constituency.
 */
const ELECTIONS: Array<ElectionData> = [
  { id: 'e1', name: 'Election 1', constituencyGroupIds: ['g12'] },
  { id: 'e2', name: 'Election 2', constituencyGroupIds: ['g12'] },
  { id: 'e3', name: 'Election 3', constituencyGroupIds: ['g12'] },
  { id: 'e4', name: 'Election 4', constituencyGroupIds: ['g3'] }
];

/**
 * A data root that holds the named elections and both constituency groups.
 */
function rootWith(...ids: Array<string>): DataRoot {
  const dataRoot = new DataRoot();
  dataRoot.provideElectionData(ELECTIONS.filter((e) => ids.includes(e.id)));
  dataRoot.provideConstituencyData({
    groups: [
      { id: 'g12', constituencyIds: ['c1', 'c2'] },
      { id: 'g3', constituencyIds: ['c3'] }
    ],
    constituencies: [
      { id: 'c1', name: 'Constituency 1' },
      { id: 'c2', name: 'Constituency 2' },
      { id: 'c3', name: 'Constituency 3' }
    ]
  });
  return dataRoot;
}

/**
 * A count row in round 1 unless stated.
 */
function row(
  electionId: string,
  constituencyId: string,
  entityType: NominationCount['entityType'],
  count: number,
  electionRound = 1
): NominationCount {
  return { electionId, constituencyId, entityType, electionRound, count };
}

/** `e1`: 3 candidates and 1 organization in `c1`, 2 candidates in `c2`, and 7 candidates in a second round. */
const E1_COUNTS = [
  row('e1', 'c1', 'candidate', 3),
  row('e1', 'c1', 'organization', 1),
  row('e1', 'c2', 'candidate', 2),
  row('e1', 'c1', 'candidate', 7, 2)
];

function ids(elections: Array<Election>): Array<string> {
  return elections.map((e) => e.id);
}

function constituency(dataRoot: DataRoot, id: string): Constituency {
  return dataRoot.getConstituency(id);
}

describe('countNominations', () => {
  const dataRoot = rootWith('e1');
  const election = dataRoot.getElection('e1');

  it('counts the given types in the given constituency at the election’s round', () => {
    expect(
      countNominations({
        counts: E1_COUNTS,
        election,
        constituency: constituency(dataRoot, 'c1'),
        entityTypes: ['candidate']
      })
    ).toBe(3);
  });

  it('counts the whole election without a constituency', () => {
    expect(countNominations({ counts: E1_COUNTS, election, entityTypes: ['candidate'] })).toBe(5);
  });

  it('sums every given type', () => {
    expect(
      countNominations({
        counts: E1_COUNTS,
        election,
        constituency: constituency(dataRoot, 'c1'),
        entityTypes: ['candidate', 'organization']
      })
    ).toBe(4);
  });

  it('leaves out a type that is not given', () => {
    expect(
      countNominations({
        counts: E1_COUNTS,
        election,
        constituency: constituency(dataRoot, 'c1'),
        entityTypes: ['organization']
      })
    ).toBe(1);
  });
});

describe('electionsOnOfferByNominations', () => {
  const entityTypes = ['candidate'] as const;

  it('leaves out an election with no nominations, keeping the order', () => {
    const dataRoot = rootWith('e1', 'e2', 'e3');
    const offered = electionsOnOfferByNominations({
      elections: dataRoot.elections,
      counts: [row('e1', 'c1', 'candidate', 2), row('e3', 'c2', 'candidate', 1)],
      constituencies: [],
      entityTypes: [...entityTypes]
    });
    expect(ids(offered)).toEqual(['e1', 'e3']);
  });

  it('counts only the chosen constituency', () => {
    const dataRoot = rootWith('e1', 'e2');
    const offered = electionsOnOfferByNominations({
      elections: dataRoot.elections,
      counts: [row('e1', 'c1', 'candidate', 2), row('e2', 'c2', 'candidate', 1)],
      constituencies: [constituency(dataRoot, 'c1')],
      entityTypes: [...entityTypes]
    });
    expect(ids(offered)).toEqual(['e1']);
  });

  it('counts only the entity types given', () => {
    const dataRoot = rootWith('e1', 'e2');
    const offered = electionsOnOfferByNominations({
      elections: dataRoot.elections,
      counts: [row('e1', 'c1', 'candidate', 2), row('e2', 'c1', 'organization', 3)],
      constituencies: [],
      entityTypes: [...entityTypes]
    });
    expect(ids(offered)).toEqual(['e1']);
  });

  it('keeps an election that is not held in the chosen constituencies', () => {
    const dataRoot = rootWith('e1', 'e2', 'e4');
    const offered = electionsOnOfferByNominations({
      elections: dataRoot.elections,
      counts: [row('e1', 'c1', 'candidate', 2)],
      constituencies: [constituency(dataRoot, 'c1')],
      entityTypes: [...entityTypes]
    });
    expect(ids(offered)).toEqual(['e1', 'e4']);
  });

  it('offers every election when none held has nominations', () => {
    const dataRoot = rootWith('e1', 'e2', 'e4');
    const offered = electionsOnOfferByNominations({
      elections: dataRoot.elections,
      counts: [row('e4', 'c3', 'candidate', 2)],
      constituencies: [constituency(dataRoot, 'c1')],
      entityTypes: [...entityTypes]
    });
    expect(ids(offered)).toEqual(['e1', 'e2', 'e4']);
  });

  it('offers every election when no counts were read', () => {
    const dataRoot = rootWith('e1', 'e2');
    const offered = electionsOnOfferByNominations({
      elections: dataRoot.elections,
      counts: undefined,
      constituencies: [],
      entityTypes: [...entityTypes]
    });
    expect(ids(offered)).toEqual(['e1', 'e2']);
  });

  it('decides over the elections given', () => {
    const dataRoot = rootWith('e1', 'e2', 'e3');
    const offered = electionsOnOfferByNominations({
      counts: [row('e1', 'c1', 'candidate', 2), row('e3', 'c1', 'candidate', 2)],
      constituencies: [],
      entityTypes: [...entityTypes],
      elections: [dataRoot.getElection('e3'), dataRoot.getElection('e2')]
    });
    expect(ids(offered)).toEqual(['e3']);
  });
});

describe('selectionStepsOf', () => {
  /** The shipped settings, with candidates in the results and the two `elections` settings as given. */
  function settingsWith({
    disallowSelection = false,
    startFromConstituencyGroup
  }: { disallowSelection?: boolean; startFromConstituencyGroup?: string } = {}): AppSettings {
    return {
      ...staticSettings,
      ...dynamicSettings,
      elections: { ...dynamicSettings.elections, disallowSelection, startFromConstituencyGroup },
      results: { ...dynamicSettings.results, sections: ['candidate'] }
    };
  }

  it('names both steps while several elections with several constituencies are on offer', () => {
    expect(
      selectionStepsOf({
        dataRoot: rootWith('e1', 'e2'),
        appSettings: settingsWith(),
        counts: [row('e1', 'c1', 'candidate', 1), row('e2', 'c1', 'candidate', 1)]
      })
    ).toEqual({ elections: true, constituencies: true });
  });

  it('names no election step when only one election is on offer', () => {
    expect(
      selectionStepsOf({
        dataRoot: rootWith('e1', 'e2'),
        appSettings: settingsWith(),
        counts: [row('e1', 'c1', 'candidate', 1), row('e2', 'c1', 'organization', 1)]
      })
    ).toEqual({ elections: false, constituencies: true });
  });

  it('names no constituency step when the only election with several constituencies is not on offer', () => {
    expect(
      selectionStepsOf({
        dataRoot: rootWith('e1', 'e4'),
        appSettings: settingsWith(),
        counts: [row('e4', 'c3', 'candidate', 1)]
      })
    ).toEqual({ elections: false, constituencies: false });
  });

  it('names the constituency step while a constituency group comes first, even when no election on offer needs it', () => {
    expect(
      selectionStepsOf({
        dataRoot: rootWith('e1', 'e4'),
        appSettings: settingsWith({ startFromConstituencyGroup: 'g12' }),
        counts: [row('e4', 'c3', 'candidate', 1)]
      })
    ).toEqual({ elections: false, constituencies: true });
  });

  it('names no election step while the settings disallow the selection', () => {
    expect(
      selectionStepsOf({
        dataRoot: rootWith('e1', 'e2'),
        appSettings: settingsWith({ disallowSelection: true }),
        counts: undefined
      })
    ).toEqual({ elections: false, constituencies: true });
  });

  it('judges every election when no counts were read', () => {
    expect(
      selectionStepsOf({ dataRoot: rootWith('e1', 'e2'), appSettings: settingsWith(), counts: undefined })
    ).toEqual({ elections: true, constituencies: true });
  });
});

describe('fewNominationTypesOf', () => {
  const setting: FewNominationsWarningSettings = { thresholds: { candidate: 6 }, showIn: ['picker'] };

  it('warns for a type whose count in the constituency is below its threshold', () => {
    const dataRoot = rootWith('e1');
    expect(
      fewNominationTypesOf({
        counts: E1_COUNTS,
        election: dataRoot.getElection('e1'),
        constituency: constituency(dataRoot, 'c2'),
        setting,
        entityTypes: ['candidate', 'organization']
      })
    ).toEqual(['candidate']);
  });

  it('does not warn for a type outside the entity types', () => {
    const dataRoot = rootWith('e1');
    expect(
      fewNominationTypesOf({
        counts: E1_COUNTS,
        election: dataRoot.getElection('e1'),
        constituency: constituency(dataRoot, 'c2'),
        setting,
        entityTypes: ['organization']
      })
    ).toEqual([]);
  });

  it('does not warn while the setting does not show it on the picker', () => {
    const dataRoot = rootWith('e1');
    expect(
      fewNominationTypesOf({
        counts: E1_COUNTS,
        election: dataRoot.getElection('e1'),
        constituency: constituency(dataRoot, 'c2'),
        setting: { ...setting, showIn: ['results'] },
        entityTypes: ['candidate']
      })
    ).toEqual([]);
  });
});
