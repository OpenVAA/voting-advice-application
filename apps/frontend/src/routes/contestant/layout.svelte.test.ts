/**
 * The Contestant App's outermost layout, mounted for real against a fake contestant context and a fake page, with the real `Alert` below it.
 *
 * What this file holds:
 *
 * 1. When the layout withdraws the message that a sign-out could not be confirmed. While the session reads as alive and the route is no entry route of the app's gate the message stays. On an entry route, or once the session reads as gone, the layout asks the context to clear it.
 * 2. The closed app: while `access.contestantApp` is off the layout renders the maintenance page, except for a holder of a grant to administer or edit the project and for a request in which an administrator acts as an entity, which render the app.
 * 3. The top bar's Log out: hidden while an administrator acts as an entity, shown otherwise, following the page data as it changes, and gone when the layout is.
 * 4. The app's drawers, in which the extended question info opens: the layout is asked for them.
 *
 * The context is the shared `fakeContestantContext`, whose flags are raw state behind getters, as the real accessors are, and the page's route and data are rune state behind getters. The layout context's top-bar settings are a real overlay registry over a base whose Log out is hidden, as the application's is.
 */

import { mergeSettings } from '@openvaa/app-shared';
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeContestantContext } from '#lib/contexts/contestant/contestantContext.testUtils.svelte.ts';
import { settingsOverlay } from '#lib/contexts/utils/settingsOverlay.svelte.ts';
import { APP_GATES } from '#lib/routes/appGates.ts';
import { ROUTE } from '#lib/routes/route.ts';
import type { DeepPartial } from '@openvaa/app-shared';
import type { ActAsState } from '#lib/auth/actAs.ts';
import type { TopBarSettings } from '#lib/contexts/layout/layoutContext.type.ts';
import type { SettingsOverlayApi } from '#lib/contexts/utils/settingsOverlay.svelte.ts';
import type { AppPreview } from '#lib/preview/preview.ts';

/** The route of a page only a signed-in user is shown. */
const PROTECTED_ROUTE = ROUTE.ContestantAppSettings;
/** The route of another such page. */
const OTHER_PROTECTED_ROUTE = ROUTE.ContestantAppEntityHome;

/** The entry routes of the Contestant App's row of the gate table. */
const ENTRY_ROUTES = APP_GATES.find((gate) => gate.name === 'Contestant App')?.entryRoutes ?? [];

const MESSAGE = 'common.logoutFailed';

/** The page's route and data, rune state behind getters of the stubbed page. */
const state = $state({
  routeId: PROTECTED_ROUTE as string | null,
  data: {} as { actAs?: ActAsState; adminsSignInHere?: boolean; appPreview?: AppPreview },
  search: ''
});

/** What the page data holds while an administrator acts as a candidate. */
const ACT_AS: ActAsState = {
  entityType: 'candidate',
  entityId: '11111111-1111-4111-8111-111111111111',
  contestantLock: 'open'
};

/** The app settings the layout reads, set by a case before it mounts the layout. */
const settings = {
  access: { contestantApp: true },
  notifications: {}
};

/** The top bar's settings before any overlay: the application's base, whose Log out is hidden. */
const TOP_BAR_BASE: TopBarSettings = {
  progress: 'hide',
  actions: {
    cancel: 'hide',
    cancelButtonLabel: '',
    feedback: 'hide',
    help: 'hide',
    logout: 'hide',
    bookmarks: 'hide',
    results: 'hide',
    return: 'hide',
    returnButtonLabel: '',
    share: 'hide'
  }
};

/** The layout context's top-bar settings, a fresh registry for each case. */
let topBarSettings: SettingsOverlayApi<TopBarSettings, DeepPartial<TopBarSettings>>;

/** The stand-ins of the app's layout and of the maintenance page, which record that they were rendered and render nothing. */
const rendered = { layout: vi.fn<(drawers?: boolean) => void>(), maintenance: vi.fn() };

/** The context's flags as they are before a case changes them. */
const SIGNED_IN = { logoutFailed: false, isAuthenticated: true };

const { context, box } = fakeContestantContext(SIGNED_IN, (held) => ({
  /** What the real context does when the flag is cleared, as a spy. */
  clearLogoutFailure: vi.fn(() => {
    held.set({ logoutFailed: false });
  })
}));
const { clearLogoutFailure } = context;

vi.mock('$app/state', () => ({
  page: {
    get route() {
      return { id: state.routeId };
    },
    get data() {
      return state.data;
    },
    get url() {
      return new URL(`http://localhost/contestant${state.search}`);
    }
  }
}));

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    appType: { set: () => undefined },
    popupQueue: { push: () => undefined },
    t: (key: string) => key,
    appSettings: settings
  })
}));

vi.mock('#lib/contexts/contestant/index.ts', () => ({ initContestantContext: () => context }));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    navigation: {},
    topBarSettings,
    useTopBar: (overlay: DeepPartial<TopBarSettings>) => topBarSettings.use(overlay)
  })
}));

// The components the layout renders around its page and its message. Each stand-in renders nothing; the two layouts record that they were rendered.
vi.mock('#layouts/main/index.ts', () => ({
  Layout: (_anchor: unknown, props: { drawers?: boolean }) => rendered.layout(props.drawers),
  MaintenancePage: (_anchor: unknown, props: { reason?: string }) => rendered.maintenance(props.reason)
}));
vi.mock('#lib/components/notification/index.ts', () => ({ Notification: () => undefined }));
vi.mock('#lib/dynamic-components/navigation/contestant/index.ts', () => ({ ContestantNav: () => undefined }));
vi.mock('#lib/dynamic-components/topBarActions/index.ts', () => ({ ContestantTopBarActions: () => undefined }));
vi.mock('#contestant/utils/contestantAppName.ts', () => ({ getContestantAppName: () => 'contestant app' }));

const ContestantLayout = (await import('./+layout.svelte')).default;

let teardown: (() => void) | undefined;

beforeEach(() => {
  topBarSettings = settingsOverlay<TopBarSettings, DeepPartial<TopBarSettings>>(TOP_BAR_BASE, (acc, ov) =>
    mergeSettings(acc, ov)
  );
});

/** Mount the layout, and return the element it was mounted into. */
function mountLayout(): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const children = createRawSnippet(() => ({ render: () => '<div data-testid="page"></div>' }));
  const component = mount(ContestantLayout, { target, props: { children } as never });
  flushSync();
  teardown = () => {
    void unmount(component);
    target.remove();
  };
  return target;
}

/** The message, or `null` when the layout renders none. */
function message(target: HTMLElement): Element | null {
  const alert = target.querySelector('[role="alert"]');
  return alert?.textContent?.includes(MESSAGE) ? alert : null;
}

afterEach(() => {
  teardown?.();
  teardown = undefined;
  clearLogoutFailure.mockClear();
  box.current = SIGNED_IN;
  state.routeId = PROTECTED_ROUTE;
  state.data = {};
  settings.access.contestantApp = true;
  rendered.layout.mockClear();
  rendered.maintenance.mockClear();
});

describe('the contestant layout and the message of a failed sign-out', () => {
  it('shows the message and leaves it there while the session reads as alive on a protected route', () => {
    box.set({ logoutFailed: true });

    const target = mountLayout();

    expect(message(target), 'the message should be shown').not.toBeNull();
    expect(clearLogoutFailure).not.toHaveBeenCalled();
  });

  it('leaves the message there across a route change while the session reads as alive', () => {
    box.set({ logoutFailed: true });
    const target = mountLayout();

    state.routeId = OTHER_PROTECTED_ROUTE;
    flushSync();

    expect(message(target), 'the message should still be shown').not.toBeNull();
    expect(clearLogoutFailure).not.toHaveBeenCalled();
  });

  it('has entry routes to read', () => {
    expect(ENTRY_ROUTES).toContain('ContestantAppLogin');
  });

  it.each(ENTRY_ROUTES)(
    'withdraws the message on the entry route %s, where only a request with no session arrives, though the page data still reads as signed in',
    (entryRoute) => {
      box.set({ logoutFailed: true });
      const target = mountLayout();

      state.routeId = ROUTE[entryRoute];
      flushSync();

      expect(clearLogoutFailure).toHaveBeenCalledTimes(1);
      expect(message(target), 'the message should be gone').toBeNull();
    }
  );

  it.each([ROUTE.ContestantAppHelp, ROUTE.ContestantAppPrivacy, ROUTE.ContestantAppForgotPassword])(
    'leaves the message on %s, which has no server load and is no entry route, so nothing there can tell whether the session has gone',
    (route) => {
      box.set({ logoutFailed: true });
      const target = mountLayout();

      state.routeId = route;
      flushSync();

      expect(clearLogoutFailure).not.toHaveBeenCalled();
      expect(message(target), 'the message should still be shown').not.toBeNull();
    }
  );

  it('leaves the message on the "email sent" screen, which is no entry route, while the page data reads as signed in', () => {
    box.set({ logoutFailed: true });
    const target = mountLayout();

    state.routeId = ROUTE.ContestantAppEmailSent;
    flushSync();

    expect(clearLogoutFailure).not.toHaveBeenCalled();
    expect(message(target), 'the message should still be shown').not.toBeNull();
  });

  it('withdraws the message on a protected route once the session reads as gone', () => {
    box.set({ logoutFailed: true });
    const target = mountLayout();

    box.set({ isAuthenticated: false });
    flushSync();

    expect(clearLogoutFailure).toHaveBeenCalledTimes(1);
    expect(message(target), 'the message should be gone').toBeNull();
  });

  it('asks nothing of the context on the login route when no sign-out has failed', () => {
    state.routeId = ROUTE.ContestantAppLogin;
    box.set({ isAuthenticated: false });

    mountLayout();

    expect(clearLogoutFailure).not.toHaveBeenCalled();
  });
});

describe('the contestant layout while the Contestant App is closed', () => {
  it('renders the maintenance page and not the app for a request outside act-as', () => {
    settings.access.contestantApp = false;

    mountLayout();

    expect(rendered.maintenance).toHaveBeenCalledWith('closed');
    expect(rendered.layout).not.toHaveBeenCalled();
  });

  describe('the sign-in pages', () => {
    const CONTESTANT = 'contestant/candidate/11111111-1111-4111-8111-111111111111';
    afterEach(() => {
      state.routeId = PROTECTED_ROUTE;
      state.data = {};
      state.search = '';
    });

    it.each([
      ['a link to a contestant, on the sign-in page', ROUTE.ContestantAppLoginEmail, CONTESTANT, true, true],
      [
        'a link to a contestant’s own page, on the login page',
        ROUTE.ContestantAppLogin,
        `${CONTESTANT}/nominations`,
        true,
        true
      ],
      ['such a link where one host serves both apps', ROUTE.ContestantAppLoginEmail, CONTESTANT, false, false],
      ['a link to the app’s root', ROUTE.ContestantAppLoginEmail, 'contestant', true, false],
      ['no link', ROUTE.ContestantAppLogin, '', true, false],
      ['such a link on another page', ROUTE.ContestantAppSettings, CONTESTANT, true, false]
    ])('for %s', (_, routeId, redirectTo, adminsSignInHere, shown) => {
      settings.access.contestantApp = false;
      state.routeId = routeId;
      state.data = { adminsSignInHere };
      state.search = redirectTo ? `?redirectTo=${encodeURIComponent(redirectTo)}` : '';
      mountLayout();
      expect(rendered.layout.mock.calls.length > 0).toBe(shown);
      expect(rendered.maintenance.mock.calls.length > 0).toBe(!shown);
    });
  });

  it('renders the app and not the maintenance page for a request in which an administrator acts as an entity', () => {
    settings.access.contestantApp = false;
    state.data = { actAs: ACT_AS };

    mountLayout();

    expect(rendered.layout).toHaveBeenCalled();
    expect(rendered.maintenance).not.toHaveBeenCalled();
  });

  it.each<[string, AppPreview, boolean]>([
    ['a holder of a grant', { by: 'grant', voterAppOpenWithoutPreview: true, adminHref: '/admin' }, true],
    ['a visitor with a preview link', { by: 'link', voterAppOpenWithoutPreview: false }, false]
  ])('for %s, renders the app: %s', (_, appPreview, shown) => {
    settings.access.contestantApp = false;
    state.data = { appPreview };

    mountLayout();

    expect(rendered.layout.mock.calls.length > 0).toBe(shown);
    expect(rendered.maintenance.mock.calls.length > 0).toBe(!shown);
  });

  it('renders the app while it is open, outside act-as', () => {
    mountLayout();

    expect(rendered.layout).toHaveBeenCalled();
    expect(rendered.maintenance).not.toHaveBeenCalled();
  });
});

describe("the contestant layout and the app's drawer", () => {
  it('asks its layout for the drawer that the question info opens in', () => {
    mountLayout();

    expect(rendered.layout).toHaveBeenCalledWith(true);
  });
});

describe("the contestant layout and the top bar's Log out", () => {
  it('shows Log out outside act-as', () => {
    mountLayout();

    expect(topBarSettings.current.actions.logout).toBe('show');
  });

  it('hides Log out while an administrator acts as an entity, from the first render', () => {
    state.data = { actAs: ACT_AS };

    mountLayout();

    expect(topBarSettings.current.actions.logout).toBe('hide');
  });

  it('follows act-as as the page data changes under the mounted layout', () => {
    mountLayout();
    expect(topBarSettings.current.actions.logout).toBe('show');

    state.data = { actAs: ACT_AS };
    flushSync();
    expect(topBarSettings.current.actions.logout).toBe('hide');

    state.data = {};
    flushSync();
    expect(topBarSettings.current.actions.logout).toBe('show');
  });

  it('leaves the base, with Log out hidden, once the layout is gone', () => {
    mountLayout();
    expect(topBarSettings.current.actions.logout).toBe('show');

    teardown?.();
    teardown = undefined;
    flushSync();

    expect(topBarSettings.current.actions.logout).toBe('hide');
    expect(topBarSettings.size).toBe(0);
  });
});
