/**
 * The top-bar actions of each app, mounted for real against fake contexts and a fake `page`, with the real `Button` and the one `LogoutButton` below them, given each app's sign-out.
 *
 * What this file holds: when the header shows Log out. The action must be on and the user signed in, in either app that has one. Signed in means that `page.data` holds the session the app's outermost load provides. In the Voter App, the link to the results is disabled until results are available, unless the page leads there without them, the link to the bookmarks tells their number, and feedback, help and share follow their actions.
 *
 * It also holds what the Admin App's button does with the answer of its sign-out. After one that failed it logs, stays and shows nothing of its own, because the message comes from the Admin App's layout. It navigates nowhere itself: the Admin App's `logout` goes to the login page, and that is the admin context's to test. Two presses are one sign-out.
 */

import { log } from '@openvaa/app-shared';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Component } from 'svelte';

type App = 'contestant' | 'admin';

type Toggle = 'show' | 'hide';

/** The address the page is at when a case starts. */
const PAGE_ADDRESS = 'http://localhost/admin/jobs';

/** What the case sets before it mounts an app's actions. */
const fake: {
  logoutAction: Toggle;
  feedbackAction: Toggle;
  helpAction: Toggle;
  resultsAction: Toggle | 'showAlways';
  bookmarksAction: Toggle;
  numBookmarks: number;
  shareAction: Toggle;
  resultsAvailable: boolean;
  data: { session?: { userId: string; expiresAt: number | null } | null };
  url: URL;
} = {
  logoutAction: 'show',
  feedbackAction: 'hide',
  helpAction: 'hide',
  resultsAction: 'hide',
  bookmarksAction: 'hide',
  numBookmarks: 0,
  shareAction: 'hide',
  resultsAvailable: false,
  data: {},
  url: new URL(PAGE_ADDRESS)
};

const SESSION = { userId: 'a-user', expiresAt: 1 };

const contestantLogout = vi.fn(async () => undefined);
const adminLogout = vi.fn(async (): Promise<void> => undefined);
// By default the page moves, as a navigation that went ahead does.
const goto = vi.fn(async (address: string): Promise<void> => {
  fake.url = new URL(address, PAGE_ADDRESS);
});

vi.mock('$app/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  goto: (...args: Array<unknown>) => (goto as (...args: Array<unknown>) => Promise<void>)(...args)
}));

vi.mock('$app/state', () => ({
  page: {
    get data() {
      return fake.data;
    },
    get url() {
      return fake.url;
    },
    params: {}
  }
}));

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    getRoute: { current: (route: string) => `/route/${route}` },
    openFeedbackModal: { current: () => undefined },
    t: (key: string) => key
  })
}));

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    topBarSettings: {
      get current() {
        return {
          actions: {
            logout: fake.logoutAction,
            feedback: fake.feedbackAction,
            help: fake.helpAction,
            results: fake.resultsAction,
            bookmarks: fake.bookmarksAction,
            share: fake.shareAction,
            return: 'hide',
            cancel: 'hide'
          }
        };
      }
    },
    video: { hasContent: false, mode: undefined, player: undefined }
  })
}));

vi.mock('#lib/contexts/voter/index.ts', () => ({
  getVoterContext: () => ({
    getRoute: { current: (route: string) => `/route/${route}` },
    t: (key: string) => key,
    bookmarks: {
      get items() {
        return Array(fake.numBookmarks);
      }
    },
    flow: { href: ({ view }: { view: string }) => `/${view}` },
    get resultsAvailable() {
      return fake.resultsAvailable;
    }
  })
}));

vi.mock('#lib/contexts/contestant/index.ts', () => ({
  getContestantContext: () => ({
    t: (key: string) => key,
    homeRoute: '/route/ContestantHome',
    logout: contestantLogout,
    appSettings: { entities: {} },
    userData: { savedEntityData: undefined },
    answersLocked: false,
    taskState: { tasks: [] },
    unansweredOpinionQuestions: [],
    unansweredRequiredInfoQuestions: []
  })
}));

vi.mock('#lib/contexts/admin/getAdminContext.ts', () => ({
  getAdminContext: () => ({
    logout: adminLogout,
    getRoute: { current: (route: string) => `/route/${route}` },
    t: (key: string) => key
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

// jsdom has no `window.matchMedia`, and `svelte/motion` reads it when the modal is imported. The stub answers "no preference".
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

const { AdminTopBarActions, ContestantTopBarActions, VoterTopBarActions } = await import('./index.ts');

const COMPONENTS = { contestant: ContestantTopBarActions, admin: AdminTopBarActions };

const APPS: Array<App> = ['contestant', 'admin'];

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  contestantLogout.mockClear();
  adminLogout.mockClear();
  goto.mockClear();
  fake.logoutAction = 'show';
  fake.feedbackAction = 'hide';
  fake.helpAction = 'hide';
  fake.resultsAction = 'hide';
  fake.bookmarksAction = 'hide';
  fake.numBookmarks = 0;
  fake.shareAction = 'hide';
  fake.resultsAvailable = false;
  fake.data = {};
  fake.url = new URL(PAGE_ADDRESS);
});

/** Mount a component as the case has set it up and return the element it is mounted in. */
function mountActions(component: Component): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const mounted = mount(component, { target });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  return target;
}

/** Mount the actions of the app as the case has set it up and return the header's Log out, or `null` when it has none. */
function headerLogout(app: App): HTMLButtonElement | null {
  return mountActions(COMPONENTS[app]).querySelector<HTMLButtonElement>('[data-testid="header-logout"]');
}

/** Let settled promises' reactions run, and the DOM follow them. */
async function settle(): Promise<void> {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  flushSync();
}

/** The message that a sign-out could not be confirmed, or `null` when it is not shown. */
function failureMessage(): Element | null {
  const alert = document.querySelector('[role="alert"]');
  return alert?.textContent?.includes('common.logoutFailed') ? alert : null;
}

describe('the top-bar actions — the header’s Log out', () => {
  it.each(APPS)('the %s app shows it to a signed-in user, and pressing it signs out in that app', async (app) => {
    fake.data = { session: SESSION };

    const button = headerLogout(app);

    expect(button).not.toBeNull();
    expect(button!.disabled).toBe(false);
    button!.click();
    await Promise.resolve();
    expect(contestantLogout).toHaveBeenCalledTimes(app === 'contestant' ? 1 : 0);
    expect(adminLogout).toHaveBeenCalledTimes(app === 'admin' ? 1 : 0);
  });

  it.each(APPS)('the %s app does not show it when the session is null', (app) => {
    fake.data = { session: null };

    expect(headerLogout(app)).toBeNull();
  });

  it.each(APPS)('the %s app does not show it to a signed-in user while the action is hidden', (app) => {
    fake.logoutAction = 'hide';
    fake.data = { session: SESSION };

    expect(headerLogout(app)).toBeNull();
  });
});

describe('the top-bar actions — the Admin App’s Log out on the answer of its sign-out', () => {
  const FAILURE = new Error('the sign-out failed');

  /** Mount the Admin App's actions for a signed-in user and return its Log out. */
  function adminLogoutButton(): HTMLButtonElement {
    fake.data = { session: SESSION };
    return headerLogout('admin')!;
  }

  it('a press signs out with no reason, and the button itself navigates nowhere and shows no message', async () => {
    const button = adminLogoutButton();

    button.click();
    await settle();

    expect(adminLogout).toHaveBeenCalledTimes(1);
    expect(adminLogout.mock.calls[0]).toEqual([]);
    expect(goto).not.toHaveBeenCalled();
    expect(failureMessage()).toBeNull();
  });

  it('a sign-out that fails is logged, with no message from the button', async () => {
    const logError = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    adminLogout.mockRejectedValueOnce(FAILURE);
    const button = adminLogoutButton();

    button.click();
    await settle();

    expect(failureMessage()).toBeNull();
    expect(goto).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledTimes(1);
    logError.mockRestore();
  });

  it('a press after a sign-out that failed signs out again', async () => {
    const logError = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    adminLogout.mockRejectedValueOnce(FAILURE);
    const button = adminLogoutButton();
    button.click();
    await settle();

    button.click();
    await settle();

    expect(adminLogout).toHaveBeenCalledTimes(2);
    logError.mockRestore();
  });

  it('a press during the sign-out changes nothing: one sign-out', async () => {
    let endSignOut!: () => void;
    adminLogout.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          endSignOut = resolve;
        })
    );
    const button = adminLogoutButton();

    button.click();
    await settle();
    button.click();
    await settle();
    endSignOut();
    await settle();

    expect(adminLogout).toHaveBeenCalledTimes(1);
  });
});

describe('the top-bar actions — the Voter App', () => {
  it('shows no Log out, even to a session, with the action on', () => {
    fake.data = { session: SESSION };

    const target = mountActions(VoterTopBarActions);

    expect(target.querySelector('[data-testid="header-logout"]')).toBeNull();
  });

  it('the link to the results is disabled until results are available', () => {
    fake.resultsAction = 'show';

    const link = mountActions(VoterTopBarActions).querySelector('[data-testid="voter-banner-results"]');

    expect(link).not.toBeNull();
    expect(link!.getAttribute('aria-disabled')).toBe('true');
  });

  it('the link to the results is enabled without results on a page that leads there without them', () => {
    fake.resultsAction = 'showAlways';

    const link = mountActions(VoterTopBarActions).querySelector('[data-testid="voter-banner-results"]');

    expect(link?.getAttribute('aria-disabled')).not.toBe('true');
  });

  it.each([
    [0, 'bookmarks.title'],
    [3, 'bookmarks.openList']
  ])('the link to the bookmarks, with %i of them, is named %s', (numBookmarks, name) => {
    fake.bookmarksAction = 'show';
    fake.numBookmarks = numBookmarks;

    const link = mountActions(VoterTopBarActions).querySelector('[data-testid="voter-banner-bookmarks"]');

    expect(link?.getAttribute('href')).toBe('/route/Bookmarks');
    expect(link?.getAttribute('aria-label') ?? link?.textContent).toContain(name);
    expect(link?.textContent?.includes('3')).toBe(numBookmarks === 3);
  });

  it('the link to the results is enabled once results are available', () => {
    fake.resultsAction = 'show';
    fake.resultsAvailable = true;

    const link = mountActions(VoterTopBarActions).querySelector('[data-testid="voter-banner-results"]');

    expect(link).not.toBeNull();
    expect(link!.getAttribute('aria-disabled')).not.toBe('true');
  });

  it.each(['show', 'hide'] as const)('feedback and help follow their actions while they are %s', (toggle) => {
    fake.feedbackAction = toggle;
    fake.helpAction = toggle;

    const target = mountActions(VoterTopBarActions);

    expect(target.querySelector('[data-testid="header-feedback"]') !== null).toBe(toggle === 'show');
    expect(target.querySelector('[data-testid="header-help"]') !== null).toBe(toggle === 'show');
  });

  it.each(['show', 'hide'] as const)('share follows its action while it is %s, placed before help', (toggle) => {
    fake.shareAction = toggle;
    fake.helpAction = 'show';

    const target = mountActions(VoterTopBarActions);
    const share = target.querySelector('[data-testid="header-share"]');

    expect(share !== null).toBe(toggle === 'show');
    if (share) {
      const help = target.querySelector('[data-testid="header-help"]')!;
      expect(share.compareDocumentPosition(help) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });
});
