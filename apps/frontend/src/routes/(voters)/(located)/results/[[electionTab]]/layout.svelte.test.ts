/**
 * The results election-tab layout, mounted for real against a fake voter context, with the real `MainContent`, `PageHero` and `Markdown` below it.
 *
 * What this file holds: the hero follows `customization.pages.results.hero` (the emoji by default, the image with its alt, nothing for `none`), and a video hero renders no figure and is loaded once into the layout player, kept within the results routes; the ingress renders as Markdown in `voter-results-ingress`, and the browse ingress's questions link is a Markdown link to the Questions route.
 *
 * The fake context's members are getters over one box. Messages are their keys unless a test sets a text, and a route is its name.
 */

import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ResolvedPageHero } from '#lib/contexts/app/appCustomization.type.ts';

const VIDEO = {
  title: { en: 'Results' },
  sources: ['/media/results.webm'],
  poster: '/media/results.jpg',
  captions: { en: '/media/results.en.vtt' }
};

const ELECTION = { id: 'e1', name: 'Election', info: '' };

const box = {
  resultsAvailable: true,
  hero: undefined as ResolvedPageHero | undefined,
  texts: {} as Record<string, string>
};

const videoLoad = vi.fn(async () => true);

const context = {
  t: (key: string, params?: Record<string, unknown>) => {
    const text = box.texts[key] ?? key;
    return params ? text.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? '')) : text;
  },
  getRoute: { current: (route: string) => `/${route.toLowerCase()}` },
  answers: { answers: {} },
  track: () => undefined,
  startFeedbackPopupCountdown: () => undefined,
  startSurveyPopupCountdown: () => undefined,
  get appSettings() {
    return { results: { showFeedbackPopup: null }, survey: undefined, matching: { minimumAnswers: 5 } };
  },
  get resultsAvailable() {
    return box.resultsAvailable;
  },
  get nominationsAvailable() {
    return { candidate: true };
  },
  get selectedElections() {
    return [ELECTION];
  },
  get currentResultsEntityType() {
    return 'candidate';
  },
  dataRoot: { elections: [ELECTION] },
  appCustomization: {
    get current() {
      return { pages: box.hero ? { results: { hero: box.hero } } : undefined };
    }
  }
};

vi.mock('#lib/contexts/voter/index.ts', () => ({ getVoterContext: () => context }));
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
vi.mock('$app/state', () => ({ page: { params: { electionTab: 'e1' }, url: new URL('http://localhost/results') } }));
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));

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

const Layout = (await import('./+layout.svelte')).default;

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  box.resultsAvailable = true;
  box.hero = undefined;
  box.texts = {};
  videoLoad.mockClear();
});

function render(): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const children = createRawSnippet(() => ({ render: () => '<p data-testid="results-children">list</p>' }));
  const component = mount(Layout, { target, props: { children } });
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

describe('the results hero', () => {
  it('is the emoji by default', () => {
    const hero = byTestId(render(), 'voter-results-hero');
    expect(hero?.getAttribute('data-hero-type')).toBe('emoji');
    expect(hero?.textContent).toContain('dynamic.results.heroEmoji');
  });

  it('shows an image hero with its alt', () => {
    box.hero = { type: 'image', image: { url: '/results.png', alt: 'A podium' } };
    const img = byTestId(render(), 'voter-results-hero')?.querySelector('img');
    expect(img?.getAttribute('src')).toBe('/results.png');
    expect(img?.getAttribute('alt')).toBe('A podium');
  });

  it('renders no hero for none', () => {
    box.hero = { type: 'none' };
    const root = render();
    expect(byTestId(root, 'voter-results-hero')).toBeNull();
    expect(root.querySelector('figure')).toBeNull();
  });

  it('loads a video hero once into the layout player, kept within the results routes, and renders no figure', () => {
    box.hero = { type: 'video', video: VIDEO } as ResolvedPageHero;
    const root = render();
    expect(root.querySelector('figure')).toBeNull();
    expect(videoLoad).toHaveBeenCalledTimes(1);
    expect(videoLoad).toHaveBeenCalledWith(VIDEO, { retainWithin: '/(voters)/(located)/results' });
    expect(byTestId(root, 'results-children')).not.toBeNull();
  });
});

describe('the results ingress', () => {
  it('renders the results ingress as Markdown', () => {
    box.texts['dynamic.results.ingress.results'] = 'Your **best** matches';
    const ingress = byTestId(render(), 'voter-results-ingress');
    expect(ingress?.querySelector('strong')?.textContent).toBe('best');
  });

  it('renders the browse ingress as Markdown with the questions link to the Questions route', () => {
    box.resultsAvailable = false;
    box.texts['dynamic.results.ingress.browse'] = 'Answer {questionsLink} to see matches.';
    box.texts['results.ingress.questionsLinkText'] = 'at least [5] questions';
    const ingress = byTestId(render(), 'voter-results-ingress');
    const links = ingress?.querySelectorAll('a') ?? [];
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('/questions');
    expect(links[0].textContent).toBe('at least [5] questions');
    expect(links[0].getAttribute('rel')).toBe('noopener noreferrer');
  });
});
