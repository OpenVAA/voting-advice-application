import { describe, expect, it } from 'vitest';
import { leadFromStep, leadFromViewNotOffered, leadToCorrectedResults, neededStep } from './follow';
import { OPEN_SETTINGS } from './readFacts';

/** Where a call leaves for, or `undefined` when it stays. */
function destinationOf(call: () => void): string | undefined {
  try {
    call();
  } catch (thrown) {
    const { status, location } = thrown as { status: number; location: string };
    expect(status).toBe(307);
    return location;
  }
  return undefined;
}

function address(to: string): string {
  return `/to/${to}`;
}

describe('the load of the views that need the selection', () => {
  it('needs no step when nothing is left to choose', () => {
    expect(neededStep({ first: 'elections', elections: 'chosen', constituencies: 'implied' })).toBeUndefined();
  });

  it.each([
    ['elections', 'needed', 'needed', 'elections'],
    ['elections', 'chosen', 'needed', 'constituencies'],
    ['constituencies', 'needed', 'needed', 'constituencies'],
    ['constituencies', 'needed', 'chosen', 'elections']
  ] as const)(
    'with %s first, elections %s and constituencies %s, needs the %s',
    (first, elections, constituencies, step) => {
      expect(neededStep({ first, elections, constituencies })).toBe(step);
    }
  );

  it.each([
    ['leaves out the only chosen election', {}, ['a'], { electionId: 'a' }],
    ["names an election that is not the voter's", { electionId: 'old' }, ['a', 'b'], {}],
    ['names half of a candidate', { electionId: 'a', malformed: 'details' }, ['a', 'b'], { electionId: 'a' }]
  ] as const)('leaves an address of the results that %s', (_, asked, chosen, to) => {
    expect(
      destinationOf(() =>
        leadToCorrectedResults({ view: 'results', ...asked }, chosen, (intent) => JSON.stringify(intent))
      )
    ).toBe(JSON.stringify({ view: 'results', ...to }));
  });

  it.each([
    [{ view: 'results', electionId: 'a' }, ['a']],
    [{ view: 'results' }, ['a', 'b']],
    [{ view: 'questionsIntro' }, ['a']],
    [undefined, ['a']]
  ] as const)('stays at %j with %j chosen', (intent, chosen) => {
    expect(destinationOf(() => leadToCorrectedResults(intent, chosen, () => 'elsewhere'))).toBeUndefined();
  });
});

describe('the load of a step of the selection', () => {
  it('stays when the step is shown', () => {
    expect(destinationOf(() => leadFromStep('elections', { action: 'show' }, address))).toBeUndefined();
  });

  it('leaves for the other step when that one comes first', () => {
    expect(destinationOf(() => leadFromStep('elections', { action: 'goto', step: 'constituencies' }, address))).toBe(
      '/to/Constituencies'
    );
    expect(destinationOf(() => leadFromStep('constituencies', { action: 'goto', step: 'elections' }, address))).toBe(
      '/to/Elections'
    );
  });

  it('leaves for the questions when nothing is left to choose', () => {
    expect(destinationOf(() => leadFromStep('elections', { action: 'done' }, address))).toBe('/to/Questions');
    expect(destinationOf(() => leadFromStep('constituencies', { action: 'done' }, address))).toBe('/to/Questions');
  });
});

describe('the load of a view the project may not offer', () => {
  it.each(['nominations', 'bookmarks', 'comparison'] as const)('stays at %s when it is offered', (view) => {
    expect(destinationOf(() => leadFromViewNotOffered(view, OPEN_SETTINGS, address))).toBeUndefined();
  });

  it.each([
    ['nominations', { showAllNominations: false }, 'Home'],
    ['bookmarks', { bookmarks: false }, 'Results'],
    ['comparison', { comparison: false }, 'Results'],
    ['comparison', { bookmarks: false, comparison: false }, 'Results']
  ] as const)('leaves %s when it is not', (view, settings, route) => {
    expect(destinationOf(() => leadFromViewNotOffered(view, { ...OPEN_SETTINGS, ...settings }, address))).toBe(
      `/to/${route}`
    );
  });

  it('stays in a closed project, which the layout shows as closed', () => {
    expect(
      destinationOf(() => leadFromViewNotOffered('bookmarks', { ...OPEN_SETTINGS, closed: true }, address))
    ).toBeUndefined();
  });
});
