/**
 * The voter app's constituency page, mounted for real against a fake voter context, with the real `MainContent`, `ConstituencySelector`, `Select` and `Button` below it.
 *
 * What this file holds: while a constituency group is chosen first, Continue is disabled for a selected constituency in which none of the elections is held, nor in a constituency it lies in, and enabled, going on with the implied constituency, for one in which an election is held. The sentence that says why Continue is disabled is one status region, rendered before its text changes. With the few-nominations warning shown on the picker, a status region that exists before any choice holds one line per election and entity type with few nominations in the constituency chosen for that election.
 *
 * The fake context's members are getters over one box, as the real accessors are, and its data root is a real `DataRoot`. A constituency is selected as a user selects it: the selector's field is focused and an option of its list is pressed. Messages are their keys, followed by their parameters when they have any, and a route is the options it was asked for.
 */

import { dynamicSettings, staticSettings } from '@openvaa/app-shared';
import { DataRoot } from '@openvaa/data';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { stubMatchMedia } from '#lib/testing/matchMedia.ts';
import type { FewNominationsWarningSettings } from '@openvaa/app-shared';
import type { NominationCount } from '#lib/api/base/dataTypes.ts';
import type { RouteOptions } from '#lib/routes/index.ts';

/** Two elections held by region, and the municipalities chosen first: one in each region and one that lies in no region. */
function dataRootOf(): DataRoot {
  const dataRoot = new DataRoot();
  dataRoot.provideElectionData([
    { id: 'regional', name: 'Regional', constituencyGroupIds: ['regions'] },
    { id: 'county', name: 'County', constituencyGroupIds: ['regions'] }
  ]);
  dataRoot.provideConstituencyData({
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
  });
  return dataRoot;
}

/** The few-nominations warning as the project leaves it: shown nowhere, because no threshold is set. */
const WARNING_OFF: FewNominationsWarningSettings = dynamicSettings.elections.fewNominationsWarning;

const box = {
  dataRoot: new DataRoot(),
  fewNominationsWarning: WARNING_OFF,
  startFrom: 'municipalities' as string | undefined,
  savedIds: [] as Array<string>
};

function appSettingsOf(fewNominationsWarning: FewNominationsWarningSettings) {
  return {
    ...staticSettings,
    ...dynamicSettings,
    elections: { ...dynamicSettings.elections, startFromConstituencyGroup: box.startFrom, fewNominationsWarning }
  };
}

const chooseSelection = vi.fn((_selection: { constituencyId?: Array<string> }) => undefined);
const context = {
  t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${JSON.stringify(params)}` : key),
  getRoute: { current: (options: RouteOptions) => JSON.stringify(options) },
  chooseSelection,
  get appSettings() {
    return appSettingsOf(box.fewNominationsWarning);
  },
  get dataRoot() {
    return box.dataRoot;
  },
  get savedSelection() {
    return { elections: [], constituencies: box.savedIds.map((id) => box.dataRoot.getConstituency(id)) };
  },
  get selectedConstituencies() {
    return [];
  },
  get selectedElections() {
    return box.startFrom ? [] : box.dataRoot.elections;
  }
};

const goto = vi.fn(async (_address: string) => undefined);

vi.mock('$app/navigation', () => ({ goto: (address: string) => goto(address), invalidate: async () => undefined }));
const page = { route: { id: '/(voters)/constituencies' }, params: {}, url: new URL('http://localhost/constituencies') };
vi.mock('$app/state', () => ({ page }));
vi.mock('#lib/contexts/voter/index.ts', () => ({ getVoterContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ locale: 'en', t: context.t, darkMode: false })
}));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    video: { hasContent: false },
    setRouteTitle: () => undefined,
    pageStyles: { push: () => () => undefined, use: () => undefined },
    topBarSettings: { use: () => undefined }
  })
}));

stubMatchMedia();

const { withFlow } = await import('#lib/voterFlow/voterFlow.testUtils.svelte.ts');
withFlow(context);

const Page = (await import('./ConstituenciesScreen.svelte')).default;

const CONTINUE = '[data-testid="voter-constituencies-continue"]';
const PICKER = 'input[role="combobox"]';
const OPTION = '[role="option"]';

let teardown: Array<() => void> = [];

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  box.dataRoot = new DataRoot();
  box.fewNominationsWarning = WARNING_OFF;
  box.startFrom = 'municipalities';
  box.savedIds = [];
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

function render(nominationCounts?: Array<NominationCount>): HTMLElement {
  box.dataRoot = dataRootOf();
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(Page, { target, props: { data: { nominationCounts } as never } });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

function one<TElement extends HTMLElement = HTMLElement>(root: ParentNode, selector: string): TElement {
  const found = root.querySelectorAll<TElement>(selector);
  expect(found, `elements matching ${selector}`).toHaveLength(1);
  return found[0];
}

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

describe('while the elections are chosen first', () => {
  it('starts from the constituency saved with the answers', async () => {
    Object.assign(box, { startFrom: undefined, savedIds: ['region-2'] });
    const root = render();
    await tick();
    flushSync();
    const pickers = [...root.querySelectorAll<HTMLInputElement>(PICKER)];
    expect(pickers.length).toBeGreaterThan(0);
    for (const picker of pickers) expect(picker.value).toMatch(/Region 2\s*$/);
    one(root, CONTINUE).click();
    await tick();
    expect(chooseSelection.mock.lastCall?.[0]).toEqual({ constituencyId: ['region-2'] });
    expect(goto.mock.lastCall?.[0]).toBe('{"route":"Questions"}');
  });
});

describe('while a constituency group is chosen first', () => {
  it('disables Continue for a constituency in which none of the elections is held', async () => {
    const root = render();
    await choose(root, 'Municipality X');

    expect(one<HTMLInputElement>(root, PICKER).value).toMatch(/Municipality X\s*$/);
    const button = one<HTMLButtonElement>(root, CONTINUE);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    const reason = one<HTMLElement>(root, '[data-testid="voter-constituencies-continue-reason"]');
    expect(reason.getAttribute('role')).toBe('status');
    expect(reason.textContent?.trim()).toBe('constituencies.noElectionHeld');
    expect(button.getAttribute('aria-describedby')).toBe(reason.id);
    button.click();
    await tick();
    expect(goto).not.toHaveBeenCalled();
  });

  it('keeps the reason sentence rendered as a status region before a constituency is chosen, so the reason put into it is announced', async () => {
    const root = render();

    const reason = one<HTMLElement>(root, '[data-testid="voter-constituencies-continue-reason"]');
    expect(reason.getAttribute('role')).toBe('status');
    expect(reason.textContent?.trim()).toBe('constituencies.selectionRequired');
    await choose(root, 'Municipality X');
    expect(one<HTMLElement>(root, '[data-testid="voter-constituencies-continue-reason"]')).toBe(reason);
    expect(reason.textContent?.trim()).toBe('constituencies.noElectionHeld');
  });

  it('enables Continue for a constituency that lies in one where the elections are held, and goes on with that one', async () => {
    const root = render();
    await choose(root, 'Municipality 1a');

    const button = one<HTMLButtonElement>(root, CONTINUE);
    expect(button.disabled).toBe(false);
    expect(button.hasAttribute('aria-describedby')).toBe(false);
    expect(one<HTMLElement>(root, '[data-testid="voter-constituencies-continue-reason"]').textContent?.trim()).toBe('');
    button.click();
    await tick();
    expect(goto).toHaveBeenCalledTimes(1);
    expect(goto.mock.calls[0][0]).toBe('{"route":"Elections"}');
    expect(chooseSelection).toHaveBeenCalledExactlyOnceWith({ constituencyId: ['region-1'], electionId: [] });
  });
});

describe('the few-nominations warning on the picker', () => {
  const FEW = '[data-testid="voter-constituencies-few-nominations"]';
  const LINE = '[data-testid="voter-constituencies-few-nominations-warning"]';
  const WARNING_ON: FewNominationsWarningSettings = { thresholds: { candidate: 6 }, showIn: ['picker'] };

  /** A count of an election in a constituency, round 1. */
  function count(
    electionId: string,
    constituencyId: string,
    n: number,
    entityType: NominationCount['entityType'] = 'candidate'
  ): NominationCount {
    return { electionId, constituencyId, entityType, electionRound: 1, count: n };
  }

  const COUNTS = [
    count('regional', 'region-1', 2),
    count('county', 'region-1', 8),
    count('regional', 'region-2', 7),
    count('county', 'region-2', 7),
    count('regional', 'region-2', 2, 'organization')
  ];

  function linesOf(root: ParentNode): Array<string> {
    return [...root.querySelectorAll(LINE)].map(textOf);
  }

  it('renders no status region while the warning is off', () => {
    const root = render(COUNTS);
    expect(root.querySelector(FEW)).toBeNull();
  });

  it('renders the empty status region before a constituency is chosen', () => {
    box.fewNominationsWarning = WARNING_ON;
    const root = render(COUNTS);
    const region = one(root, FEW);
    expect(region.getAttribute('role')).toBe('status');
    expect(linesOf(region)).toEqual([]);
  });

  it('puts a line for an election with few candidates in the chosen constituency into the region, and empties it for another', async () => {
    box.fewNominationsWarning = WARNING_ON;
    const root = render(COUNTS);
    const region = one(root, FEW);
    await choose(root, 'Municipality 1a');
    expect(one(root, FEW)).toBe(region);
    expect(linesOf(region)).toEqual([
      'constituencies.fewNominations.candidate {"election":"Regional","constituency":"Region 1"}'
    ]);
    await choose(root, 'Municipality 2a');
    expect(one(root, FEW)).toBe(region);
    expect(linesOf(region)).toEqual([]);
  });

  it('lists a line per election in election order, and none for a type without a threshold', async () => {
    box.fewNominationsWarning = { thresholds: { candidate: 8 }, showIn: ['picker'] };
    const root = render(COUNTS);
    await choose(root, 'Municipality 2a');
    expect(box.dataRoot.elections.map((e) => e.name)).toEqual(['County', 'Regional']);
    expect(linesOf(root)).toEqual([
      'constituencies.fewNominations.candidate {"election":"County","constituency":"Region 2"}',
      'constituencies.fewNominations.candidate {"election":"Regional","constituency":"Region 2"}'
    ]);
  });

  it('renders the region but no line when the counts could not be read', async () => {
    box.fewNominationsWarning = WARNING_ON;
    const root = render(undefined);
    await choose(root, 'Municipality 1a');
    expect(linesOf(one(root, FEW))).toEqual([]);
  });

  it('passes axe with a line shown', async () => {
    box.fewNominationsWarning = WARNING_ON;
    const root = render(COUNTS);
    await choose(root, 'Municipality 1a');
    expect(linesOf(root)).toHaveLength(1);
    await expectNoAxeViolations(root);
  });
});
