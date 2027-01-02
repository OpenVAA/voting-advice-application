/**
 * The results election-tab layout, mounted for real against a fake voter context, with the real `MainContent`, `PageHero` and `Markdown` below it.
 *
 * What this file holds: the hero follows `customization.pages.results.hero` (the emoji by default, the image with its alt, nothing for `none`), and a video hero renders no figure and is loaded once into the layout player, kept within the results routes; the ingress renders as Markdown in `voter-results-ingress`, and the browse ingress's questions link is a Markdown link to the Questions route; the election picker lists only the selected elections that have nominations, is shown only when more than one has them, and without an election in the address the only one with nominations is the active one; when the project has several elections and only one of the selected has nominations, the shown election's name is plain text in the picker's place; the info text of the election in view follows the picker or the name; the hint to bookmark and the button to the bookmarks follow the settings for bookmarks and comparing; the button that opens the answers for editing is shown only while there are any; with that setting off, the button in its place clears them, asks first in a dialog, and moves focus to the heading once they are cleared.
 *
 * The fake context's members are getters over one box. Messages are their keys unless a test sets a text, and a route is its name.
 */

import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { drawerHost } from '#lib/components/modal/drawerHost/index.ts';
import { stubMatchMedia } from '#lib/testing/matchMedia.ts';
import { withFlow } from '#lib/voterFlow/voterFlow.testUtils.svelte.ts';
import type { ResolvedPageHero } from '#lib/contexts/app/appCustomization.type.ts';
import type { VoterFlow } from '#lib/voterFlow/voterFlow.svelte.ts';

const VIDEO = {
  title: { en: 'Results' },
  sources: ['/media/results.webm'],
  poster: '/media/results.jpg',
  captions: { en: '/media/results.en.vtt' }
};

type FakeElection = { id: string; name: string; info: string };

const ELECTION: FakeElection = { id: 'e1', name: 'Election', info: '' };
const ELECTION_2: FakeElection = { id: 'e2', name: 'Election 2', info: '' };
const ELECTION_WITH_INFO: FakeElection = { id: 'e1', name: 'Election', info: 'About <b>the election</b>' };
const ELECTION_2_WITH_INFO: FakeElection = { id: 'e2', name: 'Election 2', info: 'About election 2' };

const revertTopBar = vi.fn();
const pushTopBar = vi.fn((_overlay: unknown) => revertTopBar);

const box = $state({
  bookmarks: true,
  comparison: true,
  editInResults: true,
  resultsAvailable: true,
  hero: undefined as ResolvedPageHero | undefined,
  texts: {} as Record<string, string>,
  electionTab: 'e1' as string | undefined,
  allElections: [ELECTION] as Array<FakeElection>,
  selectedElections: [ELECTION] as Array<FakeElection>,
  electionsWithNominations: [ELECTION] as Array<FakeElection>
});

const answers = $state<{ current: Record<string, unknown> }>({ current: {} });

const videoLoad = vi.fn(async () => true);

/** The flow of the fake context, set once the context is built. */
const placed: { flow?: VoterFlow } = {};

const context = withFlow({
  t: (key: string, params?: Record<string, unknown>) => {
    const text = box.texts[key] ?? key;
    return params ? text.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? '')) : text;
  },
  getRoute: { current: (route: string) => `/${route.toLowerCase()}` },
  answers: {
    get answers() {
      return answers.current;
    }
  },
  resetVoterData: () => {
    answers.current = {};
  },
  track: vi.fn(),
  startFeedbackPopupCountdown: () => undefined,
  startSurveyPopupCountdown: () => undefined,
  get appSettings() {
    return { results: { showFeedbackPopup: null }, survey: undefined, matching: { minimumAnswers: 5 } };
  },
  get resultsAvailable() {
    return box.resultsAvailable;
  },
  get voterTools() {
    return { bookmarks: box.bookmarks, comparison: box.comparison, editInResults: box.editInResults };
  },
  bookmarks: { items: [] },
  pinnedQuestions: { ids: [] },
  get nominationsAvailable() {
    return { candidate: true };
  },
  get selectedElections() {
    return box.selectedElections;
  },
  get electionsWithNominations() {
    return box.electionsWithNominations;
  },
  get currentResultsElection() {
    const electionId = placed.flow?.resultsPlace.electionId;
    return box.selectedElections.find((e) => e.id === electionId);
  },
  get nominationCounts() {
    return Object.fromEntries(box.electionsWithNominations.map((e) => [e.id, { candidate: 3 }]));
  },
  get currentResultsEntityType() {
    return 'candidate';
  },
  dataRoot: {
    get elections() {
      return box.allElections;
    }
  },
  appCustomization: {
    get current() {
      return { pages: box.hero ? { results: { hero: box.hero } } : undefined };
    }
  }
});
placed.flow = context.flow;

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
    topBarSettings: { push: pushTopBar, use: () => undefined }
  })
}));
vi.mock('$app/state', () => ({
  page: {
    route: { id: '/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/[[entity=etSg]]/[[id]]' },
    params: {
      get electionTab() {
        return box.electionTab;
      }
    },
    url: new URL('http://localhost/results')
  }
}));
vi.mock('$app/navigation', () => ({ afterNavigate: () => undefined, beforeNavigate: () => undefined, goto: vi.fn() }));

stubMatchMedia();

const Layout = (await import('./ResultsFrame.svelte')).default;

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  answers.current = {};
  box.bookmarks = true;
  box.comparison = true;
  box.editInResults = true;
  box.resultsAvailable = true;
  box.hero = undefined;
  box.texts = {};
  box.electionTab = 'e1';
  box.allElections = [ELECTION];
  box.selectedElections = [ELECTION];
  box.electionsWithNominations = [ELECTION];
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

describe('the button for the bookmarks', () => {
  it('is in the top bar while the results are shown', () => {
    pushTopBar.mockClear();
    render();
    expect(pushTopBar).toHaveBeenCalledWith({ actions: { bookmarks: 'show' } });
    teardown.pop()!();
    expect(revertTopBar).toHaveBeenCalled();
  });

  it('is hidden while bookmarks are off', () => {
    pushTopBar.mockClear();
    Object.assign(box, { bookmarks: false });
    render();
    expect(pushTopBar).toHaveBeenCalledWith({ actions: { bookmarks: 'hide' } });
  });
});

describe('the way to the bookmarks below the ingress', () => {
  it.each([
    ['compare', 'compare', true],
    ['view', 'list', false]
  ])('tells to bookmark and leads to the page, by the setting for comparing: %s', (hint, view, comparison) => {
    Object.assign(box, { comparison });
    const root = render();
    const paragraph = byTestId(root, 'voter-results-bookmark-hint');
    expect(paragraph?.textContent?.trim()).toBe(`bookmarks.hint.${hint}`);
    expect(paragraph?.querySelector('svg')).not.toBeNull();
    const link = byTestId(root, 'voter-results-bookmarks');
    expect(link?.textContent).toContain(`bookmarks.view.${view}`);
    expect(link?.getAttribute('href')).toBe('/bookmarks');
  });

  it('is not shown while bookmarks are off', () => {
    Object.assign(box, { bookmarks: false });
    const root = render();
    expect(byTestId(root, 'voter-results-bookmark-hint')).toBeNull();
    expect(byTestId(root, 'voter-results-bookmarks')).toBeNull();
  });
});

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
    Object.assign(box, { bookmarks: false });
    const ingress = byTestId(render(), 'voter-results-ingress');
    const links = ingress?.querySelectorAll('a') ?? [];
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('/questions');
    expect(links[0].textContent).toBe('at least [5] questions');
    expect(links[0].getAttribute('rel')).toBe('noopener noreferrer');
  });
});

describe('the edit button', () => {
  const BUTTON = 'voter-results-edit-answers';

  it('is not shown without answers', () => {
    expect(byTestId(render(), BUTTON)).toBeNull();
  });

  it('opens the answers, in the place of the clear button', () => {
    const open = vi.spyOn(drawerHost, 'open').mockReturnValue(undefined);
    answers.current = { q1: { value: 1 } };
    const root = render();
    expect(byTestId(root, 'voter-results-clear-answers')).toBeNull();
    byTestId(root, BUTTON)?.click();
    flushSync();
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ testId: 'answer-editor-drawer' }));
    expect(context.track).toHaveBeenCalledWith('answerEditor_open', {
      electionId: 'e1',
      entityType: 'candidate',
      numAnswers: 1
    });
  });
});

describe('the clear button', () => {
  beforeEach(() => {
    teardown.push(polyfillDialogs());
    box.editInResults = false;
  });

  const BUTTON = 'voter-results-clear-answers';
  const DIALOG = 'voter-clear-answers-modal';

  function click(root: ParentNode, id: string): void {
    byTestId(root, id)?.click();
    flushSync();
  }

  it('is not shown without answers', () => {
    expect(byTestId(render(), BUTTON)).toBeNull();
  });

  it('keeps the answers until the voter confirms', () => {
    answers.current = { q1: { value: 1 } };
    const root = render();
    click(root, BUTTON);
    const dialog = byTestId(root, DIALOG) as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain('results.clearAnswers.question');
    [...dialog.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'common.cancel')!.click();
    flushSync();
    expect(dialog.open).toBe(false);
    expect(answers.current).toEqual({ q1: { value: 1 } });
    expect(byTestId(root, BUTTON)).not.toBeNull();
  });

  it('clears the answers on confirmation, goes away and moves focus to the heading, without remounting the list', async () => {
    answers.current = { q1: { value: 1 } };
    const root = render();
    const list = byTestId(root, 'results-children');
    click(root, BUTTON);
    click(root, 'voter-clear-answers-confirm');
    expect(answers.current).toEqual({});
    await vi.waitFor(() => expect(document.activeElement).toBe(root.querySelector('h1')));
    expect(byTestId(root, BUTTON)).toBeNull();
    expect((byTestId(root, DIALOG) as HTMLDialogElement).open).toBe(false);
    expect(byTestId(root, 'results-children')).toBe(list);
  });
});

describe('the election picker', () => {
  const PICKER = 'voter-results-election-select';
  const NAME = 'voter-results-election-name';
  const INFO = 'voter-results-election-info';

  /** The picker's options; while no election is active, the collapsed picker shows them all. */
  function optionsOf(root: ParentNode): Array<string> {
    return [...(byTestId(root, PICKER)?.querySelectorAll('button') ?? [])].map((b) => (b.textContent ?? '').trim());
  }

  it('makes the only selected election with nominations the active one and shows no picker', () => {
    box.electionTab = undefined;
    box.allElections = [ELECTION, ELECTION_2];
    box.selectedElections = [ELECTION, ELECTION_2];
    box.electionsWithNominations = [ELECTION];
    const root = render();
    expect(byTestId(root, PICKER)).toBeNull();
    expect(byTestId(root, NAME)?.textContent).toBe('Election');
    expect(byTestId(root, 'results-children')).not.toBeNull();
    expect(byTestId(root, 'voter-results-ingress')?.textContent).not.toContain('dynamic.results.multipleElections');
  });

  it('asks for an election when several have nominations and the address names none', () => {
    box.electionTab = undefined;
    box.allElections = [ELECTION, ELECTION_2];
    box.selectedElections = [ELECTION, ELECTION_2];
    box.electionsWithNominations = [ELECTION, ELECTION_2];
    const root = render();
    expect(byTestId(root, 'results-children')).toBeNull();
    expect(optionsOf(root)).toEqual(['Election', 'Election 2']);
  });

  it('lists every selected election when each has nominations', () => {
    box.electionTab = undefined;
    box.allElections = [ELECTION, ELECTION_2];
    box.selectedElections = [ELECTION, ELECTION_2];
    box.electionsWithNominations = [ELECTION, ELECTION_2];
    const root = render();
    expect(optionsOf(root)).toEqual(['Election', 'Election 2']);
    expect(byTestId(root, 'voter-results-ingress')?.textContent).toContain('dynamic.results.multipleElections');
  });

  it('is not shown when the voter selected only one of several elections', () => {
    box.allElections = [ELECTION, ELECTION_2];
    box.selectedElections = [ELECTION];
    box.electionsWithNominations = [ELECTION];
    const root = render();
    expect(byTestId(root, PICKER)).toBeNull();
    expect(byTestId(root, NAME)?.textContent).toBe('Election');
  });

  it.each([
    ['several elections are selected', [ELECTION_WITH_INFO, ELECTION_2]],
    ['one election is selected', [ELECTION_WITH_INFO]]
  ])('gives way to the name and info text of the only election with nominations when %s', (_, selected) => {
    box.electionTab = undefined;
    box.allElections = [ELECTION_WITH_INFO, ELECTION_2];
    box.selectedElections = selected;
    box.electionsWithNominations = [ELECTION_WITH_INFO];
    const root = render();
    expect(byTestId(root, NAME)?.tagName).toBe('P');
    expect(byTestId(root, NAME)?.textContent).toBe('Election');
    // The info is text: markup in it is shown, not rendered.
    expect(byTestId(root, INFO)?.textContent).toBe('About <b>the election</b>');
    expect(byTestId(root, PICKER)).toBeNull();
  });

  it('gives way to the name alone when the election has no info text', () => {
    box.allElections = [ELECTION, ELECTION_2];
    box.selectedElections = [ELECTION, ELECTION_2];
    box.electionsWithNominations = [ELECTION];
    const root = render();
    expect(byTestId(root, NAME)?.textContent).toBe('Election');
    expect(byTestId(root, INFO)).toBeNull();
  });

  it("gives way to the name and info text of the address's election when only another one has nominations", () => {
    box.electionTab = 'e2';
    box.allElections = [ELECTION_WITH_INFO, ELECTION_2_WITH_INFO];
    box.selectedElections = box.allElections;
    box.electionsWithNominations = [ELECTION_WITH_INFO];
    const root = render();
    expect(byTestId(root, NAME)?.textContent).toBe('Election 2');
    expect(byTestId(root, INFO)?.textContent).toBe('About election 2');
    expect(byTestId(root, PICKER)).toBeNull();
  });

  it('is shown without the plain name, and with the info text of the active election, when several elections have nominations', () => {
    box.allElections = [ELECTION_WITH_INFO, ELECTION_2_WITH_INFO];
    box.selectedElections = box.allElections;
    box.electionsWithNominations = box.allElections;
    const root = render();
    expect(byTestId(root, PICKER)).not.toBeNull();
    expect(byTestId(root, NAME)).toBeNull();
    expect(byTestId(root, INFO)?.textContent?.trim()).toBe('About <b>the election</b>');
  });

  it('is not shown, nor a name, when no selected election has nominations', () => {
    box.allElections = [ELECTION_WITH_INFO, ELECTION_2_WITH_INFO];
    box.selectedElections = box.allElections;
    box.electionsWithNominations = [];
    const root = render();
    expect(byTestId(root, PICKER)).toBeNull();
    expect(byTestId(root, NAME)).toBeNull();
    expect(byTestId(root, INFO)).toBeNull();
  });

  it('leaves out a selected election without nominations', () => {
    box.electionTab = undefined;
    box.allElections = [ELECTION, ELECTION_2, { id: 'e3', name: 'Election 3', info: '' }];
    box.selectedElections = box.allElections;
    box.electionsWithNominations = [ELECTION, box.allElections[2]];
    expect(optionsOf(render())).toEqual(['Election', 'Election 3']);
  });

  it('is not shown, nor a name, for a single election', () => {
    box.allElections = [ELECTION_WITH_INFO];
    box.selectedElections = [ELECTION_WITH_INFO];
    box.electionsWithNominations = [ELECTION_WITH_INFO];
    const root = render();
    expect(byTestId(root, PICKER)).toBeNull();
    expect(byTestId(root, NAME)).toBeNull();
    expect(byTestId(root, INFO)).toBeNull();
  });
});
