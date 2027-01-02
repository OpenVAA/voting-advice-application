/**
 * The voter app's front page, mounted for real against a fake voter context, with the real `MainContent`, `IntroSteps` and `Button` below it.
 *
 * What this file holds: the front page keeps its test ids, title and ingress in every case; with `frontPage.showSteps` it shows the steps `IntroSteps` lists, given the load's nomination counts; Start goes to `/intro`, or with `frontPage.skipIntro` where `/intro`'s Continue goes; and the project's partner logos are listed after the About link and before the footer.
 *
 * The fake context's members are getters over one box, as the real accessors are, and its data root is a real `DataRoot`. Messages are their keys, and a route is the JSON of what it was asked for.
 */

import { dynamicSettings, getQuestionWeightOptions, staticSettings } from '@openvaa/app-shared';
import { DataRoot } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubMatchMedia } from '#lib/testing/matchMedia.ts';
import type { NominationCount } from '#lib/api/base/dataTypes.ts';
import type { AppCustomization } from '#lib/contexts/app/appCustomization.type.ts';

/** Two elections held by region, so both the elections and the constituency are a choice. */
function dataRootOf(): DataRoot {
  const dataRoot = new DataRoot();
  dataRoot.provideElectionData([
    { id: 'regional', name: 'Regional', constituencyGroupIds: ['regions'] },
    { id: 'county', name: 'County', constituencyGroupIds: ['regions'] }
  ]);
  dataRoot.provideConstituencyData({
    groups: [{ id: 'regions', name: 'Regions', constituencyIds: ['region-1', 'region-2'] }],
    constituencies: [
      { id: 'region-1', name: 'Region 1' },
      { id: 'region-2', name: 'Region 2' }
    ]
  });
  return dataRoot;
}

/** The shipped settings with the given front page and election settings on top. */
function settingsWith({
  frontPage = {},
  elections = {}
}: {
  frontPage?: Partial<AppSettings['frontPage']>;
  elections?: Partial<AppSettings['elections']>;
} = {}): AppSettings {
  return {
    ...staticSettings,
    ...dynamicSettings,
    frontPage: { ...dynamicSettings.frontPage, ...frontPage },
    elections: { ...dynamicSettings.elections, ...elections }
  };
}

const box = {
  dataRoot: dataRootOf(),
  appSettings: settingsWith(),
  customization: {} as AppCustomization
};

const context = {
  t: (key: string) => key,
  getRoute: { current: (options: unknown) => JSON.stringify(options) },
  get appSettings() {
    return box.appSettings;
  },
  get dataRoot() {
    return box.dataRoot;
  },
  bookmarks: { items: [] },
  resetVoterData: () => undefined,
  track: () => undefined,
  questionWeights: {
    get enabled() {
      return getQuestionWeightOptions(box.appSettings.matching.questionWeights).length > 0;
    }
  },
  appCustomization: {
    get current() {
      return box.customization;
    }
  }
};

vi.mock('$app/state', () => ({ page: { route: { id: '/(voters)' }, params: {}, url: new URL('http://localhost/') } }));
vi.mock('#lib/contexts/voter/index.ts', () => ({ getVoterContext: () => context }));

const { withFlow } = await import('#lib/voterFlow/voterFlow.testUtils.svelte.ts');
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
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

const Page = (await import('./HomeScreen.svelte')).default;

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  box.dataRoot = dataRootOf();
  box.appSettings = settingsWith();
  box.customization = {};
});

function render(
  appSettings: AppSettings = settingsWith(),
  data: { nominationCounts?: Array<NominationCount> } = {}
): HTMLElement {
  box.appSettings = appSettings;
  // A flow per mount: the fake's settings are plain values, whose change a flow built earlier would not see.
  withFlow(context);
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

function byTestId(root: ParentNode, id: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
}

/** The front page's contract, which holds whatever the settings. */
function expectContract(root: HTMLElement): void {
  for (const id of ['voter-home', 'voter-home-start', 'voter-home-info-link', 'voter-home-about-link'])
    expect(byTestId(root, id), id).not.toBeNull();
  expect(root.textContent).toContain('dynamic.appName');
  expect(root.textContent).toContain('dynamic.frontPage.ingress');
}

describe('the voter front page', () => {
  it('by default shows no steps and starts at /intro', () => {
    const root = render();
    expectContract(root);
    expect(byTestId(root, 'voter-home-steps')).toBeNull();
    expect(byTestId(root, 'voter-home-start')!.getAttribute('href')).toBe(JSON.stringify({ route: 'Intro' }));
  });

  it('shows the steps IntroSteps lists with frontPage.showSteps', () => {
    const root = render(settingsWith({ frontPage: { showSteps: true } }));
    expectContract(root);
    const steps = byTestId(root, 'voter-home-steps');
    expect(steps).not.toBeNull();
    expect([...steps!.querySelectorAll('li')].map((li) => li.textContent?.trim())).toEqual([
      'dynamic.intro.list.elections',
      'dynamic.intro.list.constituencies',
      'dynamic.intro.list.opinions',
      'dynamic.intro.list.results',
      'dynamic.intro.list.details'
    ]);
    expect(byTestId(root, 'voter-home-start')!.getAttribute('href')).toBe(JSON.stringify({ route: 'Intro' }));
  });

  it('lists no step for choosing the elections when the counts leave one on offer', () => {
    const root = render(settingsWith({ frontPage: { showSteps: true } }), {
      nominationCounts: [
        { electionId: 'county', constituencyId: 'region-1', entityType: 'candidate', electionRound: 1, count: 1 }
      ]
    });
    const steps = byTestId(root, 'voter-home-steps')!;
    expect(steps.textContent).toContain('dynamic.intro.list.constituencies');
    expect(steps.textContent).not.toContain('dynamic.intro.list.elections');
  });

  it('starts at the elections with frontPage.skipIntro', () => {
    const root = render(settingsWith({ frontPage: { skipIntro: true } }));
    expectContract(root);
    expect(byTestId(root, 'voter-home-start')!.getAttribute('href')).toBe(JSON.stringify({ route: 'Elections' }));
  });

  it('starts at the constituencies with frontPage.skipIntro while a constituency group comes first', () => {
    const root = render(
      settingsWith({ frontPage: { skipIntro: true }, elections: { startFromConstituencyGroup: 'regions' } })
    );
    expectContract(root);
    expect(byTestId(root, 'voter-home-start')!.getAttribute('href')).toBe(JSON.stringify({ route: 'Constituencies' }));
  });

  it('lists the partner logos after the About link and before the footer', () => {
    box.customization = {
      partnerLogos: [
        { id: 'a', url: 'https://x/a.png', alt: 'Partner A', href: 'https://example.org/a' },
        { id: 'b', url: 'https://x/b.png', alt: '' }
      ]
    };
    const root = render();
    expectContract(root);
    const strip = byTestId(root, 'voter-home-partner-logos');
    expect(strip).not.toBeNull();
    expect(strip!.querySelectorAll('[data-testid="voter-home-partner-logo"]')).toHaveLength(2);
    const about = byTestId(root, 'voter-home-about-link')!;
    const footer = root.querySelector('footer')!;
    expect(about.compareDocumentPosition(strip!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(strip!.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each([
    ['absent', {}],
    ['empty', { partnerLogos: [] }]
  ])('shows no partner logos when they are %s', (_, customization) => {
    box.customization = customization;
    const root = render();
    expect(byTestId(root, 'voter-home-partner-logos')).toBeNull();
  });
});
