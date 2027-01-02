/**
 * `AdminNav`, mounted for real against fake contexts, a fake `page` and a stand-in navigation registry.
 *
 * What this file holds: with no registry the item list is the upstream one, unchanged. The pages are listed in groups under headings; those of a feature the protected load answers as disabled, or that need a permission the admin lacks, are left out. A downstream's navigation entries are drawn after upstream's last item and before the language selection, in the signed-in group only, with their label translated by `$extension`'s `t` and their icon and an href to the dispatcher that keeps the current project and drops the current page's rest of path. A registered project selection is drawn at the top of the signed-in group with the protected load's `projectChoices`, the request's project and `hrefFor`, which answers the project's Admin home (`/admin/<id>` on the central host, `/admin` with a pinned project); it is not drawn when the choices are `null` or no component is registered. The pages module is mocked to throw, so loading it from the navigation, directly or through a module this file does not mock, fails the file.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_FEATURE_PAGES, ADMIN_PAGE_GROUPS, pageRoute } from '#lib/admin/features.ts';
import { buildRoute } from '#lib/routes/index.ts';
import type { Component } from 'svelte';
import type { AdminNavEntry, ProjectChoice, ProjectSelectionProps } from '#lib/extension/types.ts';

const PROJECT = '00000000-0000-4000-8000-00000000000a';

const fake = vi.hoisted(() => ({
  isAuthenticated: true,
  params: {} as Record<string, string | undefined>,
  routeId: '/admin/[[project=uuid]]/(protected)' as string | null,
  data: {} as Record<string, unknown>,
  nav: [] as Array<unknown>,
  ProjectSelection: null as unknown
}));

vi.mock('$app/state', () => ({
  page: {
    get data() {
      return fake.data;
    },
    get params() {
      return fake.params;
    },
    get route() {
      return { id: fake.routeId };
    },
    url: new URL('http://localhost/admin')
  }
}));

vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({
    t: (key: string) => key,
    getRoute: {
      current: (options: Parameters<typeof buildRoute>[0]) =>
        buildRoute(options, { params: fake.params as Record<string, string>, route: { id: fake.routeId } })
    },
    get isAuthenticated() {
      return fake.isAuthenticated;
    }
  })
}));

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({ navigation: { close: () => undefined } })
}));

vi.mock('../languages', async () => ({
  LanguageSelection: (await import('./__tests__/LanguageSelectionStub.svelte')).default
}));

vi.mock('#lib/extension/translate.ts', () => ({
  t: (key: string) => `downstream:${key}`
}));

vi.mock('virtual:openvaa/admin-extension-nav', () => ({
  get nav() {
    return fake.nav;
  },
  get ProjectSelection() {
    return fake.ProjectSelection;
  }
}));

vi.mock('virtual:openvaa/admin-extension', () => {
  throw new Error(
    'The Admin navigation must not load downstream pages: every Admin page would bundle them. Read `virtual:openvaa/admin-extension-nav` instead.'
  );
});

const { default: AdminNav } = await import('./AdminNav.svelte');
const { default: ProjectSelectionProbe } = await import('./__tests__/ProjectSelectionProbe.svelte');

/** The user's own settings, the last item of the menu. */
const OWN: [string, string] = ['/admin/your-settings', 'adminApp.userSettings.title'];

/** The upstream items of the signed-in group before the downstream's, as `[href, text]`, in their order. */
const UPSTREAM_ITEMS: Array<[string, string]> = [
  ['/admin', 'adminApp.common.home'],
  ...ADMIN_FEATURE_PAGES.filter(({ unlisted }) => !unlisted).map((page): [string, string] => [
    buildRoute(pageRoute(page)),
    page.titleKey
  ])
];

const ENTRIES: Array<AdminNavEntry> = [
  { page: 'overview', label: 'ext.fixture.overview', icon: 'list' },
  { page: 'people', label: 'ext.fixture.people', icon: 'candidates' }
];

const CHOICES: Array<ProjectChoice> = [
  { id: PROJECT, name: 'Alpha', status: 'active', current: true },
  { id: 'other', name: 'Beta', status: 'archived', current: false }
];

let component: ReturnType<typeof mount> | undefined;

beforeEach(() => {
  fake.isAuthenticated = true;
  fake.params = {};
  fake.routeId = '/admin/[[project=uuid]]/(protected)';
  fake.data = {};
  fake.nav = [];
  fake.ProjectSelection = null;
});

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.innerHTML = '';
});

function render(): void {
  component = mount(AdminNav, { target: document.body, props: {} });
  flushSync();
}

/** Every link item of the menu as `[href, text]`, the close button left out. */
function items(): Array<[string | null, string]> {
  return [...document.querySelectorAll('a[data-testid="nav-menu-item"]')].map((a) => [
    a.getAttribute('href'),
    a.textContent?.trim() ?? ''
  ]);
}

function selection(): {
  projects: Array<ProjectChoice>;
  currentProjectId: string;
  hrefs: Record<string, string>;
} | null {
  const probe = document.querySelector('[data-testid="selection-probe"]');
  return probe ? JSON.parse(probe.textContent ?? '') : null;
}

/** Whether `a` comes before `b` in the document. */
function precedes(a: Element | null, b: Element | null): boolean {
  if (!a || !b) return false;
  return (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
}

describe('AdminNav: with no downstream registry', () => {
  it("draws upstream's items alone, unchanged", () => {
    render();
    expect(items()).toEqual([...UPSTREAM_ITEMS, OWN]);
    expect(selection()).toBeNull();
  });
});

describe('AdminNav: a user with no project', () => {
  it("lists the user's own settings alone on the start page, and offers no login", () => {
    fake.routeId = '/admin/start';
    render();
    expect(items()).toEqual([OWN]);
  });

  it("adds the way home on the user's own settings", () => {
    fake.routeId = '/admin/[[project=uuid]]/(protected)/your-settings';
    fake.data = { projectId: null };
    render();
    expect(items()).toEqual([UPSTREAM_ITEMS[0], OWN]);
  });

  it("lists the project's pages on the user's own settings once there is one", () => {
    fake.routeId = '/admin/[[project=uuid]]/(protected)/your-settings';
    fake.data = { projectId: PROJECT };
    render();
    expect(items()).toEqual([...UPSTREAM_ITEMS, OWN]);
  });
});

describe('AdminNav: a project whose setup waits', () => {
  it('leaves open only the pages that come before the setup, and says why at the others', () => {
    fake.data = { setupPending: true };
    render();
    expect(items()).toEqual([
      UPSTREAM_ITEMS[0],
      ['/admin/settings', 'adminApp.settings.title'],
      ['/admin/project-file', 'adminApp.project.transfer.title'],
      OWN
    ]);
    const closed = [
      ...document.querySelectorAll<HTMLElement>('button[data-testid="nav-menu-item"][aria-disabled="true"]')
    ];
    expect(closed).toHaveLength(ADMIN_FEATURE_PAGES.filter(({ unlisted }) => !unlisted).length - 2);
    closed[0].click();
    flushSync();
    expect(document.body.textContent).toContain('adminApp.setup.home.pending');
  });
});

describe('AdminNav: a feature the project has disabled', () => {
  it('leaves its pages out and keeps the others', () => {
    fake.data = { disabledFeatures: ['llm'] };
    render();
    expect(items()).toEqual([
      ...UPSTREAM_ITEMS.filter(([href]) => !['/admin/question-info', '/admin/argument-condensation'].includes(href)),
      OWN
    ]);
  });

  it('draws every page when none is disabled', () => {
    fake.data = { disabledFeatures: [] };
    render();
    expect(items()).toEqual([...UPSTREAM_ITEMS, OWN]);
  });
});

describe('AdminNav: the programs that may act for the admin', () => {
  it('are linked to, after every page of the project, when the deployment allows them', () => {
    fake.data = { connectedProgramsEnabled: true };
    render();
    expect(items()).toEqual([...UPSTREAM_ITEMS, ['/admin/programs', 'adminApp.programs.list.title'], OWN]);
  });

  it('are linked to inside the project the address names', () => {
    fake.data = { connectedProgramsEnabled: true };
    fake.params = { project: PROJECT };
    render();
    expect(items().at(-2)).toEqual([`/admin/${PROJECT}/programs`, 'adminApp.programs.list.title']);
  });
});

describe('AdminNav: the groups', () => {
  /** The headings of the menu's groups with the text of each group's links. */
  function groups(): Array<[string, Array<string>]> {
    return [...document.querySelectorAll('[role="list"][aria-labelledby]')].map((list) => [
      document.getElementById(list.getAttribute('aria-labelledby') ?? '')?.textContent?.trim() ?? '',
      [...list.querySelectorAll('a')].map((a) => a.textContent?.trim() ?? '')
    ]);
  }

  it('name their pages under a heading', () => {
    render();
    expect(groups()).toEqual(
      ADMIN_PAGE_GROUPS.map((group) => [
        `adminApp.common.groups.${group}`,
        ADMIN_FEATURE_PAGES.filter((page) => page.group === group && !page.unlisted).map(({ titleKey }) => titleKey)
      ])
    );
  });

  it('leave out a page whose permission the admin lacks, and a group left with none', () => {
    fake.data = { permissions: ['project.edit_entities'] };
    render();
    const listed = ADMIN_FEATURE_PAGES.filter(({ unlisted }) => !unlisted);
    const permitted = listed.filter(({ permission }) => permission === 'project.edit_entities');
    const withheld = listed.filter(({ permission }) => permission !== 'project.edit_entities');
    const drawn = groups();
    const titles = drawn.flatMap(([, pages]) => pages);

    expect(titles.toSorted()).toEqual(permitted.map(({ titleKey }) => titleKey).toSorted());
    for (const { titleKey } of withheld) expect(titles).not.toContain(titleKey);
    expect(drawn.filter(([, pages]) => pages.length === 0)).toEqual([]);
  });

  it('leave nothing out when the permissions could not be read', () => {
    fake.data = { permissions: null };
    render();
    expect(items()).toEqual([...UPSTREAM_ITEMS, OWN]);
  });
});

describe("AdminNav: a downstream's navigation entries", () => {
  it("are drawn after the project's pages and before the user's own settings, with their label", () => {
    fake.nav = ENTRIES;
    render();
    expect(items()).toEqual([
      ...UPSTREAM_ITEMS,
      ['/admin/ext/overview', 'downstream:ext.fixture.overview'],
      ['/admin/ext/people', 'downstream:ext.fixture.people'],
      OWN
    ]);
    const links = document.querySelectorAll('a[data-testid="nav-menu-item"]');
    expect(precedes(links[links.length - 1], document.querySelector('[data-testid="language-selection-stub"]'))).toBe(
      true
    );
  });

  it('keep the project the URL names, and drop the rest of the current page', () => {
    fake.nav = ENTRIES;
    fake.params = { project: PROJECT, extPage: 'people', extRest: 'a/b' };
    fake.routeId = '/admin/[[project=uuid]]/(protected)/ext/[extPage=extPage]/[...extRest]';
    render();
    expect(items().slice(-3, -1)).toEqual([
      [`/admin/${PROJECT}/ext/overview`, 'downstream:ext.fixture.overview'],
      [`/admin/${PROJECT}/ext/people`, 'downstream:ext.fixture.people']
    ]);
  });

  it.each([
    ['more than one project', CHOICES, true],
    ['one project', CHOICES.slice(0, 1), false],
    ['no choices that could be read', null, false],
    ['no choices', undefined, false]
  ])('with severalProjects are drawn, or not, for a caller with %s', (_label, projectChoices, drawn) => {
    fake.nav = [ENTRIES[0], { ...ENTRIES[1], severalProjects: true }];
    fake.data = { projectChoices, projectId: PROJECT };
    render();
    expect(items().slice(UPSTREAM_ITEMS.length, -1)).toEqual([
      ['/admin/ext/overview', 'downstream:ext.fixture.overview'],
      ...(drawn ? [['/admin/ext/people', 'downstream:ext.fixture.people']] : [])
    ]);
  });

  it('are not drawn for a signed-out user', () => {
    fake.nav = ENTRIES;
    fake.isAuthenticated = false;
    fake.ProjectSelection = ProjectSelectionProbe;
    fake.data = { projectChoices: CHOICES, projectId: PROJECT };
    render();
    expect(items().map(([href]) => href)).toEqual(['/admin/login']);
    expect(selection()).toBeNull();
  });
});

describe("AdminNav: a downstream's project selection", () => {
  beforeEach(() => {
    fake.ProjectSelection = ProjectSelectionProbe as unknown as Component<ProjectSelectionProps>;
    fake.data = { projectChoices: CHOICES, projectId: PROJECT };
  });

  it('is drawn at the top of the signed-in group with the choices, the current project and hrefFor (central host)', () => {
    fake.params = { project: PROJECT };
    render();
    expect(selection()).toEqual({
      projects: CHOICES,
      currentProjectId: PROJECT,
      hrefs: { x: '/admin/x', current: `/admin/${PROJECT}` }
    });
    const probe = document.querySelector('[data-testid="selection-probe"]');
    expect(precedes(document.querySelector('#drawerCloseButton'), probe)).toBe(true);
    expect(precedes(probe, document.querySelector('a[data-testid="nav-menu-item"]'))).toBe(true);
  });

  it('gets hrefFor answering the Admin home with a pinned project', () => {
    render();
    expect(selection()?.hrefs).toEqual({ x: '/admin', current: '/admin' });
  });

  it('is not drawn when the choices are null', () => {
    fake.data = { projectChoices: null, projectId: PROJECT };
    render();
    expect(selection()).toBeNull();
    expect(items()).toEqual([...UPSTREAM_ITEMS, OWN]);
  });

  it('stands in place of the project chooser', () => {
    render();
    expect(document.querySelector('[data-testid="admin-project-chooser"]')).toBeNull();
  });
});

describe('AdminNav: the project chooser', () => {
  function chooserLinks(): Array<string | null> {
    return [...document.querySelectorAll('a[data-testid="admin-project-link"]')].map((a) => a.getAttribute('href'));
  }

  it('is drawn above the pages for a caller with more than one project, each project a link to its Admin home', () => {
    fake.params = { project: PROJECT };
    fake.data = { projectChoices: CHOICES, projectId: PROJECT };
    render();
    const chooser = document.querySelector('[data-testid="admin-project-chooser"]');
    expect(precedes(chooser, document.querySelector('a[data-testid="nav-menu-item"]'))).toBe(true);
    expect(chooserLinks()).toEqual(CHOICES.map(({ id }) => `/admin/${id}`));
    expect(items()).toEqual(
      [...UPSTREAM_ITEMS, OWN].map(([href, text]) => [href.replace('/admin', `/admin/${PROJECT}`), text])
    );
  });

  it.each([
    ['one project', CHOICES.slice(0, 1)],
    ['no choices that could be read', null],
    ['no choices', undefined]
  ])('is not drawn for a caller with %s', (_label, projectChoices) => {
    fake.data = { projectChoices, projectId: PROJECT };
    render();
    expect(document.querySelector('[data-testid="admin-project-chooser"]')).toBeNull();
  });
});
