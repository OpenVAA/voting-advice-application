/**
 * The voter app's election page, mounted for real against a fake voter context, with the real `MainContent`, `ElectionSelector` and `Button` below it.
 *
 * What this file holds: the sentence above the elections says how many are held and how many can be selected; the selection starts from the elections chosen earlier, or every selectable one, and follows the voter's own ticks to the address Continue leads to.
 *
 * The fake context's members are getters over one box, as the real accessors are, and its data root is a real `DataRoot`. Messages are their keys and a route is the options it was asked for.
 */

import { dynamicSettings, staticSettings } from '@openvaa/app-shared';
import { DataRoot } from '@openvaa/data';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { stubMatchMedia } from '#lib/testing/matchMedia.ts';
import type { RouteOptions } from '#lib/routes/index.ts';

const appSettings = { ...staticSettings, ...dynamicSettings };

/** A data root with elections `e1` to `e<count>`, held in one group of constituencies. */
function dataRootOf(count: number): DataRoot {
  const dataRoot = new DataRoot();
  dataRoot.provideElectionData(
    Array.from({ length: count }, (_, i) => ({
      id: `e${i + 1}`,
      name: `Election ${i + 1}`,
      constituencyGroupIds: ['g1']
    }))
  );
  dataRoot.provideConstituencyData({
    groups: [{ id: 'g1', constituencyIds: ['c1', 'c2'] }],
    constituencies: [
      { id: 'c1', name: 'Constituency 1' },
      { id: 'c2', name: 'Constituency 2' }
    ]
  });
  return dataRoot;
}

const box: { dataRoot: DataRoot; chosenIds: Array<string>; savedIds: Array<string> } = {
  dataRoot: new DataRoot(),
  chosenIds: [],
  savedIds: []
};

const chooseSelection = vi.fn((_selection: { electionId?: Array<string> }) => undefined);
const context = {
  t: (key: string) => key,
  getRoute: { current: (options: RouteOptions) => JSON.stringify(options) },
  chooseSelection,
  get appSettings() {
    return appSettings;
  },
  get dataRoot() {
    return box.dataRoot;
  },
  get savedSelection() {
    return { elections: box.savedIds.map((id) => box.dataRoot.getElection(id)), constituencies: [] };
  },
  get selectedConstituencies() {
    return [];
  },
  get selectedElections() {
    return box.chosenIds.map((id) => box.dataRoot.getElection(id));
  }
};

const goto = vi.fn(async (_address: string) => undefined);

vi.mock('$app/navigation', () => ({ goto: (address: string) => goto(address), invalidate: async () => undefined }));
const page = { route: { id: '/(voters)/elections' }, params: {}, url: new URL('http://localhost/elections') };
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

const Page = (await import('./ElectionsScreen.svelte')).default;

let teardown: Array<() => void> = [];

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  box.dataRoot = new DataRoot();
  box.chosenIds = [];
  box.savedIds = [];
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

function render({
  count,
  unavailable = [],
  chosen = [],
  saved = []
}: {
  count: number;
  unavailable?: Array<string>;
  chosen?: Array<string>;
  saved?: Array<string>;
}): HTMLElement {
  box.dataRoot = dataRootOf(count);
  box.chosenIds = chosen;
  box.savedIds = saved;
  // A flow of its own, which reads the address the test is at.
  withFlow(context);
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(Page, {
    target,
    props: { data: { unavailableElectionIds: unavailable, fewNominationTypesByElection: {} } as never }
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

function checkbox(root: ParentNode, id: string): HTMLInputElement {
  return root.querySelector<HTMLInputElement>(`input[value="${id}"]`)!;
}

function tickedIds(root: ParentNode): Array<string> {
  return [...root.querySelectorAll<HTMLInputElement>('input:checked')].map((input) => input.value);
}

/** Press Continue and return the election ids kept for the visit. The address carries none. */
async function continuedWith(root: ParentNode): Promise<unknown> {
  goto.mockClear();
  root.querySelector<HTMLButtonElement>('[data-testid="voter-elections-continue"]')!.click();
  await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce());
  expect(goto.mock.lastCall![0]).not.toContain('electionId');
  return chooseSelection.mock.lastCall![0].electionId;
}

describe('the sentence above the elections', () => {
  it.each([
    ['only one election is held', { count: 1 }, 'singleElection'],
    ['only one of those listed can be selected', { count: 2, unavailable: ['e2'] }, 'singleSelectable'],
    ['several can be selected', { count: 3, unavailable: ['e3'] }, 'multipleElections']
  ])('says so when %s', (_, props, key) => {
    const ingresses = [...render(props).querySelectorAll('p')]
      .map((p) => p.textContent?.trim() ?? '')
      .filter((text) => text.startsWith('dynamic.elections.ingress.'));
    expect(ingresses).toEqual([`dynamic.elections.ingress.${key}`]);
  });
});

describe('the selected elections', () => {
  it('are kept without a navigation when the step is shown in place of another view', async () => {
    page.route.id = '/(voters)/(located)/results';
    onTestFinished(() => void (page.route.id = '/(voters)/elections'));
    render({ count: 2, chosen: ['e1', 'e2'] })
      .querySelector<HTMLButtonElement>('[data-testid="voter-elections-continue"]')!
      .click();
    await tick();
    expect(chooseSelection).toHaveBeenCalledOnce();
    expect(goto).not.toHaveBeenCalled();
  });

  it('are every selectable one when none was chosen earlier', () => {
    expect(tickedIds(render({ count: 3, unavailable: ['e2'] }))).toEqual(['e1', 'e3']);
  });

  it('are those chosen earlier, less an unavailable one', () => {
    expect(tickedIds(render({ count: 3, unavailable: ['e2'], chosen: ['e2', 'e3'] }))).toEqual(['e3']);
  });

  it('are those saved with the answers when none is chosen now', () => {
    expect(tickedIds(render({ count: 3, saved: ['e3'] }))).toEqual(['e3']);
    expect(tickedIds(render({ count: 3, saved: ['e3'], chosen: ['e1'] }))).toEqual(['e1']);
  });

  it('follow the voter unticking and ticking an election', async () => {
    const root = render({ count: 3 });
    checkbox(root, 'e2').click();
    flushSync();
    expect(tickedIds(root)).toEqual(['e1', 'e3']);
    expect(await continuedWith(root)).toEqual(['e1', 'e3']);
    checkbox(root, 'e2').click();
    flushSync();
    expect(tickedIds(root)).toEqual(['e1', 'e2', 'e3']);
    expect([...((await continuedWith(root)) as Array<string>)].sort()).toEqual(['e1', 'e2', 'e3']);
  });
});
