/**
 * The voter app's About page, mounted for real against a fake app context.
 *
 * The fake context's `t` returns its key, except for the texts a test sets in `box.texts`. Each test can set the matching mode, the About settings, the source link and the page's hero before mounting; `afterEach` restores them. Assertions are on the DOM.
 *
 * What this file holds:
 *
 * 1. **The sections** — the content, the party-matching section and the source link are shown by default, and `about.showOrganizationMatching` and `about.showSource` hide theirs; each case has its control.
 * 2. **The hero** — the emoji by default, nothing for `none`, the image with its alt, and a video loaded into the layout player instead of a figure.
 * 3. **The text** — the project's text renders as Markdown through the content allow-list.
 * 4. **The heading** — it can take the focus the root layout moves to it after a navigation.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ResolvedPageHero } from '#lib/contexts/app/appCustomization.type.ts';

const VIDEO = {
  title: { en: 'About' },
  sources: ['/media/about.webm'],
  poster: '/media/about.jpg',
  captions: { en: '/media/about.en.vtt' }
};

const box = {
  organizationMatching: 'answersOnly' as 'none' | 'answersOnly' | 'impute',
  showOrganizationMatching: true,
  showSource: true,
  source: 'https://github.com/OpenVAA/voting-advice-application' as string | undefined,
  hero: undefined as ResolvedPageHero | undefined,
  texts: {} as Record<string, string>
};

const videoLoad = vi.fn(async () => true);

const context = {
  t: (key: string) => box.texts[key] ?? key,
  getRoute: { current: () => '/' },
  get appSettings() {
    return {
      matching: { organizationMatching: box.organizationMatching },
      about: { showOrganizationMatching: box.showOrganizationMatching, showSource: box.showSource },
      appVersion: { source: box.source }
    };
  },
  appCustomization: {
    get current() {
      return { pages: box.hero ? { about: { hero: box.hero } } : undefined };
    }
  }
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

const AboutPage = (await import('./+page.svelte')).default;

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  box.organizationMatching = 'answersOnly';
  box.showOrganizationMatching = true;
  box.showSource = true;
  box.source = 'https://github.com/OpenVAA/voting-advice-application';
  box.hero = undefined;
  box.texts = {};
  videoLoad.mockClear();
});

/** Mount the page and run its effects. */
function render(): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(AboutPage, { target, props: {} as never });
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

describe('the sections', () => {
  it('shows the content, the party-matching section and the source link by default', () => {
    const target = render();
    expect(byTestId(target, 'voter-about-content')).not.toBeNull();
    expect(byTestId(target, 'voter-about-organization-matching')).not.toBeNull();
    expect(target.textContent).toContain('about.organizationMatching.title');
    expect(byTestId(target, 'voter-about-source-link')?.getAttribute('href')).toBe(box.source);
  });

  it('about.showOrganizationMatching false hides the party-matching section and keeps the source link', () => {
    box.showOrganizationMatching = false;
    const target = render();
    expect(byTestId(target, 'voter-about-organization-matching')).toBeNull();
    expect(target.textContent).not.toContain('about.organizationMatching.title');
    expect(byTestId(target, 'voter-about-source-link')).not.toBeNull();
  });

  it('about.showSource false hides the source heading and link and keeps the party-matching section', () => {
    box.showSource = false;
    const target = render();
    expect(byTestId(target, 'voter-about-source-link')).toBeNull();
    expect(target.textContent).not.toContain('about.source.title');
    expect(byTestId(target, 'voter-about-organization-matching')).not.toBeNull();
  });

  it('organization matching none hides the party-matching section whatever the setting', () => {
    box.organizationMatching = 'none';
    const target = render();
    expect(byTestId(target, 'voter-about-organization-matching')).toBeNull();
  });
});

describe('the hero', () => {
  it('is the emoji by default', () => {
    const target = render();
    const hero = byTestId(target, 'voter-about-hero');
    expect(hero?.getAttribute('data-hero-type')).toBe('emoji');
    expect(hero?.textContent).toContain('dynamic.about.heroEmoji');
  });

  it('is not rendered for a none hero', () => {
    box.hero = { type: 'none' };
    const target = render();
    expect(byTestId(target, 'voter-about-hero')).toBeNull();
    expect(target.querySelector('figure')).toBeNull();
  });

  it('shows an image hero with its alt', () => {
    box.hero = { type: 'image', image: { url: '/about.png', alt: 'Our team' } };
    const target = render();
    const img = byTestId(target, 'voter-about-hero')?.querySelector('img');
    expect(img?.getAttribute('src')).toBe('/about.png');
    expect(img?.getAttribute('alt')).toBe('Our team');
  });

  it('loads a video hero into the layout player and renders no figure', () => {
    box.hero = { type: 'video', video: VIDEO } as ResolvedPageHero;
    const target = render();
    expect(byTestId(target, 'voter-about-hero')).toBeNull();
    expect(target.querySelector('figure')).toBeNull();
    expect(videoLoad).toHaveBeenCalledWith(VIDEO, undefined);
  });
});

describe('the text', () => {
  it('renders Markdown through the content allow-list', () => {
    box.texts['about.content'] = 'Hello <b>x</b> <img src=x onerror=alert(1)> [l](https://e.org)';
    const content = byTestId(render(), 'voter-about-content');
    expect(content?.querySelector('b')?.textContent).toBe('x');
    expect(content?.querySelector('img')).toBeNull();
    expect(content?.innerHTML).not.toContain('onerror');
    const link = content?.querySelector('a');
    expect(link?.getAttribute('href')).toBe('https://e.org');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('renders the party-matching text as Markdown', () => {
    box.texts['about.organizationMatching.content'] = 'First\n\nSecond';
    const section = byTestId(render(), 'voter-about-organization-matching');
    expect([...(section?.querySelectorAll('p') ?? [])].map((p) => p.textContent)).toEqual(['First', 'Second']);
  });
});

describe('the heading', () => {
  it('can take focus from a script and is no tab stop', () => {
    const heading = render().querySelector('h1');
    heading?.focus();
    expect(document.activeElement).toBe(heading);
    expect(heading?.tabIndex).toBe(-1);
  });
});
