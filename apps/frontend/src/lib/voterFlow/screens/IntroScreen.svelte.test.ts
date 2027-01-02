/**
 * The voter app's intro page, mounted for real against a fake voter context, with the real `MainContent`, `PageHero`, `Markdown`, `IntroSteps` and `Button` below it.
 *
 * What this file holds: the hero follows `customization.pages.intro.hero` (the emoji by default, the image with its alt, nothing for `none`, a video loaded into the layout player with no figure); the ingress renders as Markdown; the steps list shows while `intro.showSteps` is true, with or without a video, and is absent when it is false, while the ingress and the continue button stay; the list follows the load's nomination counts.
 *
 * The fake context's members are getters over one box, as the real accessors are, and its data root is a real `DataRoot`. Messages are their keys unless a test sets a text, and a route is the JSON of what it was asked for.
 */

import { dynamicSettings, getQuestionWeightOptions, staticSettings } from '@openvaa/app-shared';
import { DataRoot } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubMatchMedia } from '#lib/testing/matchMedia.ts';
import type { NominationCount } from '#lib/api/base/dataTypes.ts';
import type { AppCustomization, ResolvedPageHero } from '#lib/contexts/app/appCustomization.type.ts';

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

/** The shipped settings with `intro.showSteps` set. */
function settingsWith({ showSteps = true }: { showSteps?: boolean } = {}): AppSettings {
  return { ...staticSettings, ...dynamicSettings, intro: { ...dynamicSettings.intro, showSteps } };
}

const box = {
  dataRoot: dataRootOf(),
  appSettings: settingsWith(),
  customization: {} as AppCustomization,
  texts: {} as Record<string, string>
};

const VIDEO = {
  title: { en: 'Intro' },
  sources: ['/media/intro.webm'],
  poster: '/media/intro.jpg',
  captions: { en: '/media/intro.en.vtt' },
  aspectRatio: 0.8
};

const videoLoad = vi.fn(async () => true);

const context = {
  t: (key: string) => box.texts[key] ?? key,
  getRoute: { current: (options: unknown) => JSON.stringify(options) },
  get appSettings() {
    return box.appSettings;
  },
  get dataRoot() {
    return box.dataRoot;
  },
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

vi.mock('$app/state', () => ({
  page: { route: { id: '/(voters)/intro' }, params: {}, url: new URL('http://localhost/') }
}));
vi.mock('#lib/contexts/voter/index.ts', () => ({ getVoterContext: () => context }));

const { withFlow } = await import('#lib/voterFlow/voterFlow.testUtils.svelte.ts');
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ locale: 'en', t: context.t, darkMode: false })
}));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    video: { hasContent: false, load: videoLoad },
    setRouteTitle: () => undefined,
    pageStyles: { push: () => () => undefined, use: () => undefined },
    topBarSettings: { use: () => undefined }
  })
}));

stubMatchMedia();

const Page = (await import('./IntroScreen.svelte')).default;

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  box.dataRoot = dataRootOf();
  box.appSettings = settingsWith();
  box.customization = {};
  box.texts = {};
  videoLoad.mockClear();
});

function render({
  showSteps = true,
  hero,
  nominationCounts
}: { showSteps?: boolean; hero?: ResolvedPageHero; nominationCounts?: Array<NominationCount> } = {}): HTMLElement {
  box.appSettings = settingsWith({ showSteps });
  // A flow per mount: the fake's settings are plain values, whose change a flow built earlier would not see.
  withFlow(context);
  box.customization = hero ? { pages: { intro: { hero } } } : {};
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

function byTestId(root: ParentNode, id: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
}

describe('the intro page', () => {
  it('by default shows the emoji hero, the ingress and the steps', () => {
    const root = render();
    const hero = byTestId(root, 'voter-intro-hero');
    expect(hero?.getAttribute('data-hero-type')).toBe('emoji');
    expect(hero?.textContent).toContain('dynamic.intro.heroEmoji');
    expect(root.textContent).toContain('dynamic.intro.ingress');
    expect(byTestId(root, 'voter-intro-steps')).not.toBeNull();
    expect(byTestId(root, 'voter-intro-start')).not.toBeNull();
  });

  it('lists no step for choosing the elections when the counts leave one on offer', () => {
    const root = render({
      nominationCounts: [
        { electionId: 'county', constituencyId: 'region-1', entityType: 'candidate', electionRound: 1, count: 1 }
      ]
    });
    const steps = byTestId(root, 'voter-intro-steps')!;
    expect(steps.textContent).toContain('dynamic.intro.list.constituencies');
    expect(steps.textContent).not.toContain('dynamic.intro.list.elections');
  });

  it('renders the ingress as Markdown', () => {
    box.texts['dynamic.intro.ingress'] = 'Answer **a few** questions';
    const root = render();
    expect(root.querySelector('strong')?.textContent).toBe('a few');
  });

  it('loads a video hero into the layout player, renders no figure and keeps the steps', () => {
    const root = render({ hero: { type: 'video', video: VIDEO } as ResolvedPageHero });
    expect(byTestId(root, 'voter-intro-hero')).toBeNull();
    expect(root.querySelector('figure')).toBeNull();
    expect(videoLoad).toHaveBeenCalledTimes(1);
    expect(videoLoad).toHaveBeenCalledWith(VIDEO, undefined);
    expect(byTestId(root, 'voter-intro-steps')).not.toBeNull();
  });

  it.each([
    ['without a video', undefined],
    ['with a video', { type: 'video', video: VIDEO } as ResolvedPageHero]
  ])('intro.showSteps false hides the steps %s and keeps the ingress and the continue button', (_, hero) => {
    const root = render({ showSteps: false, hero });
    expect(byTestId(root, 'voter-intro-steps')).toBeNull();
    expect(root.textContent).toContain('dynamic.intro.ingress');
    expect(byTestId(root, 'voter-intro-start')).not.toBeNull();
  });

  it('shows an image hero with its alt', () => {
    const root = render({ hero: { type: 'image', image: { url: '/intro.png', alt: 'Voters' } } });
    const img = byTestId(root, 'voter-intro-hero')?.querySelector('img');
    expect(img?.getAttribute('src')).toBe('/intro.png');
    expect(img?.getAttribute('alt')).toBe('Voters');
  });

  it('renders no hero for none', () => {
    const root = render({ hero: { type: 'none' } });
    expect(byTestId(root, 'voter-intro-hero')).toBeNull();
    expect(root.querySelector('figure')).toBeNull();
  });
});
