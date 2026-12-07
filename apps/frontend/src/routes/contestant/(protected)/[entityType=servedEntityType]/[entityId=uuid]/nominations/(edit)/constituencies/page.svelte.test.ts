/**
 * The constituency step of the nomination editor, mounted for real against a fake contestant context, with the real `MainContent`, `ConstituencySelector`, `Select`, `Loading` and `Button` below it.
 *
 * What this file holds:
 *
 * 1. **The sentence for a constituency with no election.** While a constituency group is chosen first and no election that admits the entity's type is held in the selected constituency, one sentence says so as a status message, Continue is disabled and the sentence describes it.
 * 2. **No sentence otherwise.** With an admissible election held in the selected constituency, in the constituency itself or in the one it lies in, and without a constituency group chosen first, the page holds no sentence and Continue follows the selection.
 * 3. **The loading form.** While the data root holds no constituency, a loading indicator stands in the selector's place and the page holds no sentence.
 * 4. **An entity that has nominations.** The constituency of its one nomination in an election is selected on arrival. An election in which it holds several nominations has no selector: a section headed by the election says that they are kept, and the selector is given the other elections alone.
 * 5. **An organization.** It chooses several constituencies in one election, each with a checkbox: every stored constituency is checked on arrival, no election is kept, and Continue goes on with every checked constituency, each with its election, once each election has one. Two elections over one constituency group each have a list of their own, and what is checked in one is not checked in the other.
 *
 * The fake context is the shared `fakeContestantContext`: its members are reactive behind getters over one raw state box, as the real accessors are, and its data root is a real `DataRoot`. The page's data is what the step's real load answers for the same elections, settings, nominations and address. A constituency is selected as a user selects it: the selector's field is focused and an option of its list is pressed. Messages are their keys, and a route is the options it was asked for.
 */

import { dynamicSettings, staticSettings } from '@openvaa/app-shared';
import { DataRoot, NOMINATION_SHAPE } from '@openvaa/data';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { admissibleElectionsOf, forwardedOutcome } from '#lib/contestant/nominations/index.ts';
import { fakeContestantContext } from '#lib/contexts/contestant/contestantContext.testUtils.svelte.ts';
import { load } from './+page';
import type { ElectionData } from '@openvaa/data';
import type { UserEntity } from '#lib/api/base/dataWriter.type.ts';
import type { RouteOptions } from '#lib/routes/index.ts';
import type { NominationSelection } from '../stepSelection';

/** Everything the page reads from the contestant context. */
type Box = {
  selectedEntity: UserEntity | undefined;
  dataRoot: DataRoot;
  appSettings: AppSettings;
};

const ENTITY_ID = '11111111-1111-4111-8111-111111111111';

const CANDIDATE: UserEntity = {
  type: 'candidate',
  id: ENTITY_ID,
  firstName: 'Ada',
  lastName: 'Alpha',
  confirmed: true
};

const PARTY: UserEntity = { type: 'organization', id: ENTITY_ID, name: 'Alpha Party', confirmed: true };

/** The election held by region, and the election held by municipality in the shape given. With `withCounty`, a county election held by region too, over the same group as the regional one, between the two. */
function electionsOf({
  municipalShape,
  withCounty
}: Pick<World, 'municipalShape' | 'withCounty'>): Array<ElectionData> {
  return [
    { id: 'regional', name: 'Regional', constituencyGroupIds: ['regions'] },
    ...(withCounty ? [{ id: 'county', name: 'County', constituencyGroupIds: ['regions'] }] : []),
    { id: 'municipal', name: 'Municipal', constituencyGroupIds: ['municipalities'], nominationShape: municipalShape }
  ];
}

/** Two regions, and three municipalities: one in each region and one that lies in no region. */
const CONSTITUENCY_DATA = {
  groups: [
    { id: 'regions', name: 'Regions', constituencyIds: ['region-1', 'region-2'] },
    {
      id: 'municipalities',
      name: 'Municipalities',
      constituencyIds: ['municipality-1a', 'municipality-2a', 'municipality-x']
    }
  ],
  constituencies: [
    { id: 'region-1', name: 'Region 1' },
    { id: 'region-2', name: 'Region 2' },
    { id: 'municipality-1a', name: 'Municipality 1a', parentId: 'region-1' },
    { id: 'municipality-2a', name: 'Municipality 2a', parentId: 'region-2' },
    { id: 'municipality-x', name: 'Municipality X' }
  ]
};

/** The constituencies of a world. With `nestedMunicipalities`, every municipality lies in a region, so that the regions are implied by the municipalities: Municipality X is left out. */
function constituencyDataOf({ nestedMunicipalities }: Pick<World, 'nestedMunicipalities'>): typeof CONSTITUENCY_DATA {
  if (!nestedMunicipalities) return CONSTITUENCY_DATA;
  return {
    groups: CONSTITUENCY_DATA.groups.map((group) => ({
      ...group,
      constituencyIds: group.constituencyIds.filter((id) => id !== 'municipality-x')
    })),
    constituencies: CONSTITUENCY_DATA.constituencies.filter(({ id }) => id !== 'municipality-x')
  };
}

/** A data root that holds the elections and their constituencies. A candidate can stand in the municipal election only in a shape that admits one. */
function dataRootOf(world: Pick<World, 'municipalShape' | 'withCounty' | 'nestedMunicipalities'>): DataRoot {
  const dataRoot = new DataRoot();
  dataRoot.provideElectionData(electionsOf(world));
  dataRoot.provideConstituencyData(constituencyDataOf(world));
  return dataRoot;
}

/** The settings, with the constituency group that is chosen first, if any. */
function settingsOf(startFromConstituencyGroup?: string): AppSettings {
  return {
    ...staticSettings,
    ...dynamicSettings,
    elections: { ...dynamicSettings.elections, startFromConstituencyGroup }
  };
}

const EMPTY_BOX: Box = { selectedEntity: undefined, dataRoot: new DataRoot(), appSettings: settingsOf() };

const goto = vi.fn(async (_address: string) => undefined);

const { context, box } = fakeContestantContext(EMPTY_BOX, () => ({
  getRoute: { current: (options: RouteOptions) => JSON.stringify(options) }
}));

vi.mock('$app/navigation', () => ({ goto: (address: string) => goto(address) }));
vi.mock('#lib/contexts/contestant/index.ts', () => ({ getContestantContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ locale: 'en', t: (key: string) => key, darkMode: { current: false } })
}));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    video: { hasContent: false },
    setRouteTitle: () => undefined,
    pageStyles: { push: () => () => undefined }
  })
}));

// jsdom has no `window.matchMedia`, and `svelte/motion` reads it when the `#layouts/main` barrel loads the header. The stub answers "no preference".
if (typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false
    })
  });
}

const Page = (await import('./+page.svelte')).default;

const STEP = '[data-testid="contestant-nomination-constituencies"]';
const LIST = '[data-testid="contestant-nomination-constituencies-list"]';
const SENTENCE = '[data-testid="contestant-nomination-constituencies-no-election"]';
const KEPT = '[data-testid="contestant-nomination-constituencies-kept"]';
const CONTINUE = '[data-testid="contestant-nomination-constituencies-continue"]';
const LOADING = '[data-testid="loading-indicator"]';
const PICKER = 'input[role="combobox"]';
const OPTION = '[role="option"]';
const CHECKBOX = 'input[type="checkbox"]';

const NO_ELECTION = 'contestantApp.nominations.constituencies.noElection.candidate';
const SEVERAL_KEPT = 'contestantApp.nominations.constituencies.severalKept';

let teardown: Array<() => void> = [];

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  box.current = EMPTY_BOX;
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

/** What a case states: the entity, a candidate unless stated otherwise, the shape of the municipal election, whether a county election shares the regional one's group, whether every municipality lies in a region, the constituency group that is chosen first, if any, the entity's nominations, and whether the context's data root holds nothing yet. */
type World = {
  entity?: UserEntity;
  municipalShape: ElectionData['nominationShape'];
  withCounty?: boolean;
  nestedMunicipalities?: boolean;
  startFromConstituencyGroup?: string;
  nominations?: Array<{ electionId: string; constituencyId: string }>;
  emptyDataRoot?: boolean;
};

/** The data the step's load answers for a world and the selection of an address. */
async function pageDataOf(
  world: World,
  { electionIds, constituencyIds, constituencyIdsByElection = {} }: NominationSelection
): Promise<unknown> {
  const nominations = (world.nominations ?? []).map((nomination, index) => ({
    id: `nomination-${index}`,
    ...nomination
  }));
  const search = new URLSearchParams();
  for (const id of electionIds) search.append('nominationElectionId', id);
  for (const id of constituencyIds) search.append('nominationConstituencyId', id);
  for (const [electionId, ids] of Object.entries(constituencyIdsByElection))
    for (const id of ids) search.append('nominationContest', `${electionId}:${id}`);
  const entityType = (world.entity ?? CANDIDATE).type;
  const event = {
    params: { entityType, entityId: ENTITY_ID },
    parent: async () => ({
      gate: null,
      nominationScope: {
        editable: true,
        admissibleElectionIds: admissibleElectionsOf(dataRootOf(world).elections, entityType).map(
          (election) => election.id
        ),
        writableNominationIds: nominations.map((nomination) => nomination.id),
        severalConstituencies: entityType === 'organization'
      },
      contestantUserData: { nominations },
      appSettingsData: { elections: { startFromConstituencyGroup: world.startFromConstituencyGroup } },
      electionData: electionsOf(world),
      constituencyData: constituencyDataOf(world)
    }),
    url: new URL(`http://localhost/contestant/candidate/${ENTITY_ID}/nominations/constituencies?${search}`)
  };
  return load(event as never);
}

/** Mount the page in a world, with the data the step's load answers for the selection of its address. */
async function render(world: World, selection: NominationSelection): Promise<HTMLElement> {
  const data = await pageDataOf(world, selection);
  box.current = {
    selectedEntity: world.entity ?? CANDIDATE,
    dataRoot: world.emptyDataRoot ? new DataRoot() : dataRootOf(world),
    appSettings: settingsOf(world.startFromConstituencyGroup)
  };
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(Page, { target, props: { data: data as never } });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

/** The one element a selector names under `root`. */
/** Whether a button refuses a press: natively disabled, or disabled with a reason, which keeps it focusable. */
function blocked(button: HTMLElement): boolean {
  return (button as HTMLButtonElement).disabled || button.getAttribute('aria-disabled') === 'true';
}

function one<TElement extends HTMLElement = HTMLElement>(root: ParentNode, selector: string): TElement {
  const found = root.querySelectorAll<TElement>(selector);
  expect(found, `elements matching ${selector}`).toHaveLength(1);
  return found[0];
}

/** How many elements a selector names under `root`. */
function count(root: ParentNode, selector: string): number {
  return root.querySelectorAll(selector).length;
}

/** The text of an element with its white space collapsed. */
function textOf(element: Element): string {
  return (element.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** Select the constituency of that name in the page's one picker, as a user does: focus the field, then press the option. */
async function choose(root: ParentNode, name: string): Promise<void> {
  one(root, PICKER).focus();
  await tick();
  flushSync();
  const option = [...root.querySelectorAll<HTMLElement>(OPTION)].filter((element) => textOf(element) === name);
  expect(option, `options named ${name}`).toHaveLength(1);
  option[0].click();
  await tick();
  flushSync();
}

/** The selection the page went on with, as the options the route was asked for. */
function wentOnWith(): Record<string, unknown> {
  expect(goto).toHaveBeenCalledTimes(1);
  return JSON.parse(goto.mock.calls[0][0]) as Record<string, unknown>;
}

const NOTHING_CHOSEN: NominationSelection = { electionIds: [], constituencyIds: [] };

describe('while a constituency group is chosen first', () => {
  it('says that no election the entity can stand in is held in the selected constituency, and describes the disabled Continue by it', async () => {
    const root = await render(
      { municipalShape: NOMINATION_SHAPE.OrganizationOnly, startFromConstituencyGroup: 'municipalities' },
      { electionIds: ['regional'], constituencyIds: [] }
    );
    expect(count(root, SENTENCE)).toBe(0);
    expect(blocked(one(root, CONTINUE))).toBe(true);
    expect(one(root, CONTINUE).getAttribute('aria-describedby')).toBe('contestant-nomination-constituencies-select-first');

    await choose(root, 'Municipality X');

    const sentence = one(root, SENTENCE);
    expect(textOf(sentence)).toBe(NO_ELECTION);
    expect(sentence.closest(STEP)).not.toBeNull();
    expect(sentence.id).not.toBe('');
    expect(sentence.getAttribute('role')).toBe('status');
    const button = one<HTMLButtonElement>(root, CONTINUE);
    expect(blocked(button)).toBe(true);
    expect(button.getAttribute('aria-describedby')).toBe(sentence.id);

    button.click();
    flushSync();
    expect(goto).not.toHaveBeenCalled();
  });

  it('keeps the selected constituency and says that no election is held in it when none of several admissible elections is', async () => {
    const root = await render(
      {
        municipalShape: NOMINATION_SHAPE.OrganizationOnly,
        withCounty: true,
        startFromConstituencyGroup: 'municipalities'
      },
      NOTHING_CHOSEN
    );
    await choose(root, 'Municipality X');

    expect(one<HTMLInputElement>(root, PICKER).value).toMatch(/Municipality X\s*$/);
    expect(textOf(one(root, SENTENCE))).toBe(NO_ELECTION);
    const button = one<HTMLButtonElement>(root, CONTINUE);
    expect(blocked(button)).toBe(true);
    expect(button.getAttribute('aria-describedby')).toBe(one(root, SENTENCE).id);
  });

  it('holds no sentence for a constituency that lies in one where the one admissible election is held, and goes on to the details step with both', async () => {
    const root = await render(
      { municipalShape: NOMINATION_SHAPE.OrganizationOnly, startFromConstituencyGroup: 'municipalities' },
      { electionIds: ['regional'], constituencyIds: [] }
    );
    await choose(root, 'Municipality 1a');

    expect(count(root, SENTENCE)).toBe(0);
    const button = one<HTMLButtonElement>(root, CONTINUE);
    expect(blocked(button)).toBe(false);
    expect(button.hasAttribute('aria-describedby')).toBe(false);

    button.click();
    flushSync();
    expect(wentOnWith()).toEqual({
      route: 'ContestantAppNominationDetails',
      nominationElectionId: ['regional'],
      nominationConstituencyId: ['municipality-1a', 'region-1']
    });
  });

  it('takes the sentence away when a constituency with an admissible election is selected instead', async () => {
    const root = await render(
      { municipalShape: NOMINATION_SHAPE.OrganizationOnly, startFromConstituencyGroup: 'municipalities' },
      { electionIds: ['regional'], constituencyIds: [] }
    );
    await choose(root, 'Municipality X');
    expect(count(root, SENTENCE)).toBe(1);

    await choose(root, 'Municipality 2a');
    expect(count(root, SENTENCE)).toBe(0);
    expect(blocked(one(root, CONTINUE))).toBe(false);
  });

  it('holds no sentence when one of several admissible elections is held in the selected constituency', async () => {
    const root = await render(
      {
        municipalShape: NOMINATION_SHAPE.OrganizationListAndIndependents,
        startFromConstituencyGroup: 'municipalities'
      },
      NOTHING_CHOSEN
    );
    await choose(root, 'Municipality X');

    expect(count(root, SENTENCE)).toBe(0);
    const button = one<HTMLButtonElement>(root, CONTINUE);
    expect(blocked(button)).toBe(false);

    button.click();
    flushSync();
    expect(wentOnWith()).toEqual({
      route: 'ContestantAppNominationDetails',
      nominationElectionId: ['municipal'],
      nominationConstituencyId: ['municipality-x']
    });
  });
});

describe('without a constituency group chosen first', () => {
  it('holds no sentence, and Continue follows the selection', async () => {
    const root = await render(
      { municipalShape: NOMINATION_SHAPE.OrganizationOnly },
      { electionIds: ['regional'], constituencyIds: [] }
    );
    expect(count(root, LIST)).toBe(1);
    expect(count(root, SENTENCE)).toBe(0);
    expect(blocked(one(root, CONTINUE))).toBe(true);

    await choose(root, 'Region 1');

    expect(count(root, SENTENCE)).toBe(0);
    const button = one<HTMLButtonElement>(root, CONTINUE);
    expect(blocked(button)).toBe(false);
    expect(button.hasAttribute('aria-describedby')).toBe(false);
  });
});

describe('after a save the details step forwarded here', () => {
  const MESSAGE = '[data-testid="contestant-nomination-forwarded-message"]';

  it('says once, in a status region, that the nominations have changed', async () => {
    forwardedOutcome.hold(CANDIDATE, 'changed');
    const root = await render(
      { municipalShape: NOMINATION_SHAPE.OrganizationOnly },
      { electionIds: ['regional'], constituencyIds: [] }
    );

    const region = one(root, MESSAGE);
    expect(region.getAttribute('role')).toBe('status');
    expect(textOf(region)).toContain('contestantApp.nominations.error.changed');
    expect(forwardedOutcome.take(CANDIDATE)).toBeUndefined();
  });

  it('holds an empty status region when no outcome was held for the entity', async () => {
    forwardedOutcome.hold({ type: 'organization', id: 'another-entity' }, 'changed');
    const root = await render(
      { municipalShape: NOMINATION_SHAPE.OrganizationOnly },
      { electionIds: ['regional'], constituencyIds: [] }
    );

    expect(textOf(one(root, MESSAGE))).toBe('');
    forwardedOutcome.take({ type: 'organization', id: 'another-entity' });
  });
});

describe('while the data root holds no constituency', () => {
  it('shows a loading indicator in the place of the selector, and no sentence', async () => {
    const root = await render(
      {
        municipalShape: NOMINATION_SHAPE.OrganizationListAndIndependents,
        startFromConstituencyGroup: 'municipalities',
        emptyDataRoot: true
      },
      NOTHING_CHOSEN
    );
    expect(count(root, STEP)).toBe(1);
    expect(count(root, LIST)).toBe(0);
    expect(count(root, PICKER)).toBe(0);
    expect(count(root, SENTENCE)).toBe(0);
    expect(root.querySelectorAll(`${STEP} ${LOADING}`).length).toBeGreaterThan(0);
    const button = one<HTMLButtonElement>(root, CONTINUE);
    expect(blocked(button)).toBe(true);
    expect(button.hasAttribute('aria-describedby')).toBe(false);
  });
});

describe('for an entity that has nominations', () => {
  const OPEN = NOMINATION_SHAPE.OrganizationListAndIndependents;
  const BOTH: NominationSelection = { electionIds: ['regional', 'municipal'], constituencyIds: [] };

  it("selects the constituency of the entity's one nomination in an election on arrival, and goes on with it", async () => {
    const root = await render(
      { municipalShape: OPEN, nominations: [{ electionId: 'municipal', constituencyId: 'municipality-2a' }] },
      { electionIds: ['municipal'], constituencyIds: [] }
    );
    await tick();
    flushSync();

    expect(one<HTMLInputElement>(root, PICKER).value).toContain('Municipality 2a');
    expect(count(root, KEPT)).toBe(0);
    const button = one<HTMLButtonElement>(root, CONTINUE);
    expect(blocked(button)).toBe(false);

    button.click();
    flushSync();
    expect(wentOnWith()).toEqual({
      route: 'ContestantAppNominationDetails',
      nominationElectionId: ['municipal'],
      nominationContest: ['municipal:municipality-2a']
    });
  });

  it('selects the constituency the address names in place of the stored one', async () => {
    const root = await render(
      { municipalShape: OPEN, nominations: [{ electionId: 'municipal', constituencyId: 'municipality-2a' }] },
      { electionIds: ['municipal'], constituencyIds: ['municipality-x'] }
    );
    await tick();
    flushSync();

    expect(one<HTMLInputElement>(root, PICKER).value).toContain('Municipality X');
  });

  it('shows a section in the place of a selector for an election with several nominations, and hands the selector the other election alone', async () => {
    const root = await render(
      {
        municipalShape: OPEN,
        nominations: [
          { electionId: 'regional', constituencyId: 'region-1' },
          { electionId: 'regional', constituencyId: 'region-2' }
        ]
      },
      BOTH
    );

    const kept = one(root, KEPT);
    expect(kept.tagName).toBe('SECTION');
    expect(kept.closest(STEP)).not.toBeNull();
    expect(textOf(one(kept, 'h3'))).toBe('Regional');
    expect(textOf(one(kept, 'p'))).toBe(SEVERAL_KEPT);
    expect(count(kept, PICKER)).toBe(0);

    // One selector, for the election left to choose: a single selector has no heading of its own.
    expect(count(root, PICKER)).toBe(1);
    expect(count(root, `${LIST} h3`)).toBe(0);
    expect(blocked(one(root, CONTINUE))).toBe(true);

    await choose(root, 'Municipality 1a');

    const button = one<HTMLButtonElement>(root, CONTINUE);
    expect(blocked(button)).toBe(false);
    button.click();
    flushSync();
    expect(wentOnWith()).toEqual({
      route: 'ContestantAppNominationDetails',
      nominationElectionId: ['regional', 'municipal'],
      nominationContest: ['municipal:municipality-1a']
    });
  });

  it('shows no such section for an election with one nomination, which is left to the selector', async () => {
    const root = await render(
      { municipalShape: OPEN, nominations: [{ electionId: 'regional', constituencyId: 'region-2' }] },
      BOTH
    );

    expect(count(root, KEPT)).toBe(0);
    expect(count(root, LIST)).toBe(1);
    expect(root.querySelectorAll(PICKER).length).toBeGreaterThan(0);
  });

  it('while a constituency group is chosen first, selects the stored constituency only where the group holds it, and shows no such section', async () => {
    const inGroup = await render(
      {
        municipalShape: OPEN,
        startFromConstituencyGroup: 'municipalities',
        nominations: [{ electionId: 'municipal', constituencyId: 'municipality-1a' }]
      },
      NOTHING_CHOSEN
    );
    await tick();
    flushSync();
    expect(one<HTMLInputElement>(inGroup, PICKER).value).toContain('Municipality 1a');
    expect(count(inGroup, KEPT)).toBe(0);

    const outsideGroup = await render(
      {
        municipalShape: OPEN,
        startFromConstituencyGroup: 'municipalities',
        nominations: [
          { electionId: 'regional', constituencyId: 'region-1' },
          { electionId: 'regional', constituencyId: 'region-2' }
        ]
      },
      NOTHING_CHOSEN
    );
    await tick();
    flushSync();
    expect(one<HTMLInputElement>(outsideGroup, PICKER).value).toBe('');
    expect(count(outsideGroup, KEPT)).toBe(0);
    expect(blocked(one(outsideGroup, CONTINUE))).toBe(true);
  });
});

describe('for a candidate that adds a nomination in another election', () => {
  const OPEN = NOMINATION_SHAPE.OrganizationListAndIndependents;

  /** The names of the elections the selectors are headed by, in the page's order. */
  function headings(root: ParentNode): Array<string> {
    return [...root.querySelectorAll(`${LIST} h3`)].map(textOf);
  }

  /** Select the constituency of that name in the picker at `index`, as a user does. */
  async function chooseIn(root: ParentNode, index: number, name: string): Promise<void> {
    const picker = root.querySelectorAll<HTMLInputElement>(PICKER)[index];
    expect(picker, `picker ${index}`).toBeDefined();
    picker.focus();
    await tick();
    flushSync();
    const option = [...root.querySelectorAll<HTMLElement>(OPTION)].filter((element) => textOf(element) === name);
    expect(option, `options named ${name}`).toHaveLength(1);
    option[0].click();
    await tick();
    flushSync();
  }

  it('gives two elections over one group a selector each, and leaves the stored constituency of the other election as it is', async () => {
    const root = await render(
      { municipalShape: OPEN, withCounty: true, nominations: [{ electionId: 'county', constituencyId: 'region-2' }] },
      { electionIds: ['regional', 'county'], constituencyIds: [] }
    );
    await tick();
    flushSync();

    expect(headings(root)).toEqual(['1 Regional', '2 County']);
    const pickers = [...root.querySelectorAll<HTMLInputElement>(PICKER)];
    expect(pickers).toHaveLength(2);
    expect(pickers[0].value).toBe('');
    expect(pickers[1].value).toContain('Region 2');
    expect(blocked(one(root, CONTINUE))).toBe(true);

    await chooseIn(root, 0, 'Region 1');

    expect(root.querySelectorAll<HTMLInputElement>(PICKER)[1].value).toContain('Region 2');
    const button = one<HTMLButtonElement>(root, CONTINUE);
    expect(blocked(button)).toBe(false);
    button.click();
    flushSync();
    expect(wentOnWith()).toEqual({
      route: 'ContestantAppNominationDetails',
      nominationElectionId: ['regional', 'county'],
      nominationContest: ['regional:region-1', 'county:region-2']
    });
  });

  it('gives an election held in the regions that a municipality implies a selector of its own, and leaves its stored region as it is', async () => {
    const root = await render(
      {
        municipalShape: OPEN,
        nestedMunicipalities: true,
        nominations: [{ electionId: 'regional', constituencyId: 'region-1' }]
      },
      { electionIds: ['regional', 'municipal'], constituencyIds: [] }
    );
    await tick();
    flushSync();

    expect(headings(root)).toEqual(['1 Regional', '2 Municipal']);
    expect(root.querySelectorAll<HTMLInputElement>(PICKER)[0].value).toContain('Region 1');

    await chooseIn(root, 1, 'Municipality 2a');

    expect(root.querySelectorAll<HTMLInputElement>(PICKER)[0].value).toContain('Region 1');
    one<HTMLButtonElement>(root, CONTINUE).click();
    flushSync();
    expect(wentOnWith()).toEqual({
      route: 'ContestantAppNominationDetails',
      nominationElectionId: ['regional', 'municipal'],
      nominationContest: ['regional:region-1', 'municipal:municipality-2a']
    });
  });
});

describe('for an organization, which chooses several constituencies in one election', () => {
  const OPEN = NOMINATION_SHAPE.OrganizationListAndIndependents;
  const BOTH: NominationSelection = { electionIds: ['regional', 'municipal'], constituencyIds: [] };

  /** The names of the checked constituencies, in the page's order. */
  function checkedNames(root: ParentNode): Array<string> {
    return [...root.querySelectorAll<HTMLInputElement>(CHECKBOX)]
      .filter((box) => box.checked)
      .map((box) => textOf(box.closest('label') as HTMLElement));
  }

  /** Check or uncheck the constituency of that name, as a user does. */
  async function toggle(root: ParentNode, name: string): Promise<void> {
    const boxes = [...root.querySelectorAll<HTMLInputElement>(CHECKBOX)].filter(
      (box) => textOf(box.closest('label') as HTMLElement) === name
    );
    expect(boxes, `checkboxes named ${name}`).toHaveLength(1);
    boxes[0].click();
    await tick();
    flushSync();
  }

  it('checks every stored constituency on arrival, keeps no election, and goes on with every checked constituency', async () => {
    const root = await render(
      {
        entity: PARTY,
        municipalShape: OPEN,
        nominations: [
          { electionId: 'regional', constituencyId: 'region-1' },
          { electionId: 'regional', constituencyId: 'region-2' },
          { electionId: 'municipal', constituencyId: 'municipality-1a' }
        ]
      },
      BOTH
    );
    await tick();
    flushSync();

    expect(count(root, KEPT)).toBe(0);
    expect(count(root, PICKER)).toBe(0);
    expect(count(root, `${LIST} fieldset`)).toBe(2);
    expect(checkedNames(root)).toEqual(['Region 1', 'Region 2', 'Municipality 1a']);
    expect(blocked(one(root, CONTINUE))).toBe(false);

    await toggle(root, 'Municipality X');
    await toggle(root, 'Region 1');

    one<HTMLButtonElement>(root, CONTINUE).click();
    flushSync();
    expect(wentOnWith()).toEqual({
      route: 'ContestantAppNominationDetails',
      nominationElectionId: ['regional', 'municipal'],
      nominationContest: ['regional:region-2', 'municipal:municipality-1a', 'municipal:municipality-x']
    });
  });

  it("gives two elections over one group a list each, checks in each only its own stored constituencies, and goes on with each election's own", async () => {
    const root = await render(
      {
        entity: PARTY,
        municipalShape: OPEN,
        withCounty: true,
        nominations: [
          { electionId: 'regional', constituencyId: 'region-1' },
          { electionId: 'regional', constituencyId: 'region-2' },
          { electionId: 'county', constituencyId: 'region-1' }
        ]
      },
      { electionIds: ['regional', 'county'], constituencyIds: [] }
    );
    await tick();
    flushSync();

    const sections = [...root.querySelectorAll<HTMLElement>('[data-testid="multi-constituency-selector-section"]')];
    expect(sections.map((section) => textOf(one(section, 'h3')))).toEqual(['1 Regional', '2 County']);
    expect(sections.map(checkedNames)).toEqual([['Region 1', 'Region 2'], ['Region 1']]);

    const countyRegion2 = [...sections[1].querySelectorAll<HTMLInputElement>(CHECKBOX)].find(
      (box) => textOf(box.closest('label') as HTMLElement) === 'Region 2'
    );
    countyRegion2?.click();
    await tick();
    flushSync();
    const regionalRegion1 = [...sections[0].querySelectorAll<HTMLInputElement>(CHECKBOX)].find(
      (box) => textOf(box.closest('label') as HTMLElement) === 'Region 1'
    );
    regionalRegion1?.click();
    await tick();
    flushSync();
    expect(sections.map(checkedNames)).toEqual([['Region 2'], ['Region 1', 'Region 2']]);

    one<HTMLButtonElement>(root, CONTINUE).click();
    flushSync();
    expect(wentOnWith()).toEqual({
      route: 'ContestantAppNominationDetails',
      nominationElectionId: ['regional', 'county'],
      nominationContest: ['regional:region-2', 'county:region-1', 'county:region-2']
    });
  });

  it("goes on with each election's own stored constituencies when nothing is changed, over one shared group", async () => {
    const root = await render(
      {
        entity: PARTY,
        municipalShape: OPEN,
        withCounty: true,
        nominations: [
          { electionId: 'regional', constituencyId: 'region-1' },
          { electionId: 'regional', constituencyId: 'region-2' },
          { electionId: 'county', constituencyId: 'region-1' }
        ]
      },
      {
        electionIds: ['regional', 'county'],
        constituencyIds: [],
        constituencyIdsByElection: { regional: ['region-1', 'region-2'], county: ['region-1'] }
      }
    );
    await tick();
    flushSync();

    one<HTMLButtonElement>(root, CONTINUE).click();
    flushSync();
    expect(wentOnWith()).toEqual({
      route: 'ContestantAppNominationDetails',
      nominationElectionId: ['regional', 'county'],
      nominationContest: ['regional:region-1', 'regional:region-2', 'county:region-1']
    });
  });

  it('disables Continue while an election has no constituency checked', async () => {
    const root = await render(
      {
        entity: PARTY,
        municipalShape: OPEN,
        nominations: [{ electionId: 'regional', constituencyId: 'region-1' }]
      },
      BOTH
    );
    await tick();
    flushSync();

    expect(checkedNames(root)).toEqual(['Region 1']);
    expect(blocked(one(root, CONTINUE))).toBe(true);

    await toggle(root, 'Municipality 2a');
    expect(blocked(one(root, CONTINUE))).toBe(false);

    await toggle(root, 'Region 1');
    expect(blocked(one(root, CONTINUE))).toBe(true);
  });
});
