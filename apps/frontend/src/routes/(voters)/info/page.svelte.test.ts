/**
 * The voter app's Info page, mounted for real against a fake app context.
 *
 * The fake context's `t` returns its key, except for the texts a test sets in `box.texts`. Its `dataRoot` holds two elections with dates. Each test can set `info.showElectionDate` and the page's hero before mounting; `afterEach` restores them. Assertions are on the DOM.
 *
 * What this file holds:
 *
 * 1. **The election list** — each election's name, info and date line are shown by default, and `info.showElectionDate` false hides the date lines only.
 * 2. **The hero** — the emoji by default, nothing for `none`, the image with its alt, and a video loaded into the layout player instead of a figure.
 * 3. **The text** — the project's text renders as Markdown through the content allow-list.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ResolvedPageHero } from '#lib/contexts/app/appCustomization.type.ts';

const VIDEO = {
  title: { en: 'Info' },
  sources: ['/media/info.webm'],
  poster: '/media/info.jpg',
  captions: { en: '/media/info.en.vtt' }
};

const ELECTIONS = [
  { name: 'Parliamentary election', info: 'Elects the parliament.', date: new Date('2027-04-18') },
  { name: 'Municipal election', info: 'Elects the councils.', date: new Date('2027-10-24') }
];

const box = {
  showElectionDate: true,
  hero: undefined as ResolvedPageHero | undefined,
  texts: {} as Record<string, string>
};

const videoLoad = vi.fn(async () => true);

const context = {
  t: (key: string) => box.texts[key] ?? key,
  getRoute: { current: () => '/' },
  get appSettings() {
    return { info: { showElectionDate: box.showElectionDate } };
  },
  appCustomization: {
    get current() {
      return { pages: box.hero ? { info: { hero: box.hero } } : undefined };
    }
  },
  dataRoot: { elections: ELECTIONS }
};
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: context.t, darkMode: false })
}));

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    video: { hasContent: false, load: videoLoad },
    setRouteTitle: () => undefined,
    pageStyles: { use: () => undefined },
    topBarSettings: { use: () => undefined }
  })
}));

// jsdom ships no `window.matchMedia`, and `svelte/motion` reads it when it is imported. The page reaches it through the `#layouts/main` barrel, so without this the file fails at import. The stub answers "no preference".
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

const InfoPage = (await import('./+page.svelte')).default;

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  box.showElectionDate = true;
  box.hero = undefined;
  box.texts = {};
  videoLoad.mockClear();
});

/** Mount the page and run its effects. */
function render(): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(InfoPage, { target, props: {} as never });
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  flushSync();
  return target;
}

/** The element with a test id, or null. */
function byTestId(target: HTMLElement, id: string): HTMLElement | null {
  return target.querySelector(`[data-testid="${id}"]`);
}

describe('the election list', () => {
  it("shows each election's name, info and date line by default", () => {
    const list = byTestId(render(), 'voter-info-election-list');
    const text = list?.textContent ?? '';
    for (const { name, info } of ELECTIONS) {
      expect(text).toContain(name);
      expect(text).toContain(info);
    }
    expect(text.split('dynamic.info.dateInfo').length - 1).toBe(2);
  });

  it('info.showElectionDate false hides every date line and keeps the names and infos', () => {
    box.showElectionDate = false;
    const text = byTestId(render(), 'voter-info-election-list')?.textContent ?? '';
    expect(text).not.toContain('dynamic.info.dateInfo');
    for (const { name, info } of ELECTIONS) {
      expect(text).toContain(name);
      expect(text).toContain(info);
    }
  });
});

describe('the hero', () => {
  it('is the emoji by default', () => {
    const hero = byTestId(render(), 'voter-info-hero');
    expect(hero?.getAttribute('data-hero-type')).toBe('emoji');
    expect(hero?.textContent).toContain('dynamic.info.heroEmoji');
  });

  it('is not rendered for a none hero', () => {
    box.hero = { type: 'none' };
    const target = render();
    expect(byTestId(target, 'voter-info-hero')).toBeNull();
    expect(target.querySelector('figure')).toBeNull();
  });

  it('shows an image hero with its alt', () => {
    box.hero = { type: 'image', image: { url: '/info.png', alt: 'A ballot box' } };
    const img = byTestId(render(), 'voter-info-hero')?.querySelector('img');
    expect(img?.getAttribute('src')).toBe('/info.png');
    expect(img?.getAttribute('alt')).toBe('A ballot box');
  });

  it('loads a video hero into the layout player and renders no figure', () => {
    box.hero = { type: 'video', video: VIDEO } as ResolvedPageHero;
    const target = render();
    expect(target.querySelector('figure')).toBeNull();
    expect(videoLoad).toHaveBeenCalledWith(VIDEO, undefined);
  });
});

describe('the text', () => {
  it('renders Markdown through the content allow-list', () => {
    box.texts['dynamic.info.content'] = '## Dates\n\nVote **early** <img src=x onerror=alert(1)> [more](https://e.org)';
    const content = byTestId(render(), 'voter-info-content');
    expect(content?.querySelector('h3')?.textContent).toBe('Dates');
    expect(content?.querySelector('strong')?.textContent).toBe('early');
    expect(content?.querySelector('img')).toBeNull();
    expect(content?.innerHTML).not.toContain('onerror');
    expect(content?.querySelector('a')?.getAttribute('rel')).toBe('noopener noreferrer');
  });
});
