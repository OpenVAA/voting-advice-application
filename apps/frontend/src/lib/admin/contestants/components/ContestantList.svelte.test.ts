/**
 * `ContestantList.svelte` and `NominationCell.svelte`: the contestant list's table, with a caption, column headers, one row per contestant linking to that contestant's page, the columns in a labelled, focusable scroll region, and a nomination cell per election.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockLayout, press } from '#lib/admin/components/popup/popup.testUtils.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import { contestantColumns } from '../columns';
import type { ContestantListNomination, ContestantListRow, ServedEntityType } from '@openvaa/app-shared';

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t: (key: string, params?: Record<string, unknown>) => (params ? `${key}${JSON.stringify(params)}` : key),
    getRoute: {
      current: (options: { route: string; entityType?: string; entityId?: string }) =>
        `/route/${options.route}/${options.entityType}/${options.entityId}`
    },
    get locale() {
      return 'en';
    }
  })
}));

vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({ commands: fakeAdminCommands(() => undefined), t: (key: string) => key, track: vi.fn() })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key })
}));

mockLayout();

const { ContestantList } = await import('./index');

const EL_REG = '00000000-0000-4000-8000-0000000000e1';
const EL_MUN = '00000000-0000-4000-8000-0000000000e2';
const ELECTIONS = [
  { id: EL_REG, name: { en: 'Regional election' }, sort_order: 1 },
  { id: EL_MUN, name: { en: 'Municipal election' }, sort_order: 2 }
];

function nomination(electionId: string, symbol: string, confirmed = false): ContestantListNomination {
  return {
    election_id: electionId,
    election_symbol: symbol,
    parent_name: { en: 'Party of Tests' },
    constituency_name: { en: 'North' },
    confirmed
  };
}

function row(overrides: Partial<ContestantListRow>): ContestantListRow {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    first_name: 'Alpha',
    last_name: 'Listed',
    name: null,
    short_name: null,
    image: null,
    confirmed: false,
    external_id: 'candidate-1',
    updated_at: '2026-12-01T00:00:00.000Z',
    account_state: 'none',
    account_count: 0,
    accounts: [],
    nominations: [],
    ...overrides
  };
}

let component: ReturnType<typeof mount> | undefined;
let target: HTMLElement;

beforeEach(() => sessionStorage.setItem('adminApp-columns-admin-contestants', '{"identifier":true,"externalId":true}'));

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

function render(
  type: ServedEntityType,
  rows: Array<ContestantListRow>,
  extra: Record<string, unknown> = {}
): HTMLElement {
  target = document.body.appendChild(document.createElement('div'));
  const columns = contestantColumns(type, {
    elections: ELECTIONS,
    electionFilter: undefined
  });
  component = mount(ContestantList, {
    target,
    props: { type, rows, columns, caption: 'The contestants', onLinkSent: () => {}, ...extra }
  });
  flushSync();
  return target;
}

function cells(target: HTMLElement, rowIndex: number): Array<HTMLElement> {
  const tr = target.querySelectorAll<HTMLElement>('[data-testid="admin-contestants-row"]')[rowIndex];
  return Array.from(tr.querySelectorAll<HTMLElement>('th, td'));
}

describe('ContestantList', () => {
  it("shows each row's picture beside its name: the image where there is one, else the initials", () => {
    const other = '00000000-0000-4000-8000-000000000002';
    const target = render('candidate', [row({}), row({ id: other, first_name: 'Beta' })], {
      portraits: { [other]: { url: 'http://x/beta.png' } }
    });
    const [initials, image] = Array.from(target.querySelectorAll('[data-testid="admin-contestants-portrait"]'));
    expect(initials.textContent?.trim()).toBe('AL');
    expect(initials.querySelector('img')).toBeNull();
    expect(image.querySelector('img')?.getAttribute('src')).toBe('http://x/beta.png');
    for (const portrait of [initials, image]) expect(portrait.getAttribute('aria-hidden')).toBe('true');
  });

  it('renders a captioned table with a column header per column and a row per contestant', () => {
    const target = render('candidate', [row({}), row({ id: '00000000-0000-4000-8000-000000000002', first_name: 'B' })]);
    const table = target.querySelector('table')!;
    expect(table.getAttribute('data-testid')).toBe('admin-contestants-table');
    expect(table.querySelector('caption')?.textContent?.trim()).toBe('The contestants');
    const headers = Array.from(table.querySelectorAll('thead th'));
    expect(headers).toHaveLength(8);
    for (const header of headers) expect(header.getAttribute('scope')).toBe('col');
    expect(headers.map((h) => h.textContent?.trim())).toEqual([
      'adminApp.contestants.columns.name',
      'adminApp.contestants.columns.state',
      'adminApp.contestants.columns.confirmed',
      'adminApp.contestants.columns.email',
      'adminApp.contestants.columns.identifier',
      'adminApp.contestants.columns.externalId',
      'Regional election',
      'Municipal election'
    ]);
    expect(target.querySelectorAll('[data-testid="admin-contestants-row"]')).toHaveLength(2);
  });

  it("links the name to the contestant's page", () => {
    const target = render('candidate', [row({})]);
    const link = cells(target, 0)[0].querySelector('a')!;
    expect(link.textContent?.trim()).toBe('Alpha Listed');
    expect(link.getAttribute('href')).toBe('/route/AdminAppContestant/candidate/00000000-0000-4000-8000-000000000001');
  });

  it("names a party by its name in the page's locale", () => {
    const target = render('organization', [
      row({ first_name: null, last_name: null, name: { fi: 'Testipuolue', en: 'Test Party' } })
    ]);
    const link = cells(target, 0)[0].querySelector('a')!;
    expect(link.textContent?.trim()).toBe('Test Party');
    expect(link.getAttribute('href')).toContain('/organization/');
  });

  it('gives the link of a party without a name its short name, or the text for no name', () => {
    const target = render('organization', [
      row({ first_name: null, last_name: null, name: null, short_name: { en: 'TP' } }),
      row({ id: '00000000-0000-4000-8000-000000000002', first_name: null, last_name: null, name: null })
    ]);
    expect(cells(target, 0)[0].querySelector('a')!.textContent?.trim()).toBe('TP');
    expect(cells(target, 1)[0].querySelector('a')!.textContent?.trim()).toBe('adminApp.contestants.noName');
  });

  it('puts the columns in one labelled, focusable region', () => {
    const target = render('candidate', [row({})]);
    const regions = target.querySelectorAll('[role="region"]');
    expect(regions).toHaveLength(1);
    const region = regions[0];
    expect(region.getAttribute('data-testid')).toBe('admin-contestants-scroll-region');
    expect(region.getAttribute('tabindex')).toBe('0');
    expect(region.getAttribute('aria-label')).toBe('adminApp.contestants.columns.nominationsRegion');
    expect(region.querySelectorAll('[data-testid="admin-contestants-nomination-cell"]')).toHaveLength(2);
  });

  it('shows the account state and the confirmation', () => {
    const target = render('candidate', [row({ account_state: 'identity-provider', confirmed: true })]);
    const row0 = cells(target, 0);
    expect(row0[1].textContent?.trim()).toBe('adminApp.contestants.states.identityProvider');
    expect(row0[2].textContent?.trim()).toBe('adminApp.contestants.confirmed.yes');
  });

  it('shows the first address and how many accounts more', () => {
    const target = render('organization', [
      row({
        first_name: null,
        last_name: null,
        name: { en: 'Test Party' },
        account_state: 'email',
        account_count: 3,
        accounts: [
          { user_id: 'u1', email: 'first@example.org', masked_identifier: null },
          { user_id: 'u2', email: 'second@example.org', masked_identifier: null },
          { user_id: 'u3', email: 'third@example.org', masked_identifier: null }
        ]
      })
    ]);
    const email = cells(target, 0)[3].textContent ?? '';
    expect(email).toContain('first@example.org');
    expect(email).toContain('adminApp.contestants.emailMore{"count":2}');
    expect(email).not.toContain('second@example.org');
  });

  it('offers a link in the menu of a contestant whom one can reach', async () => {
    const target = render('candidate', [
      row({ account_state: 'invited' }),
      row({ id: '00000000-0000-4000-8000-000000000002', first_name: 'B' })
    ]);
    const menus = [...target.querySelectorAll<HTMLElement>('[data-testid="admin-contestants-row-actions"]')];
    expect(menus[0].getAttribute('aria-label')).toBe('adminApp.components.table.rowActions{"name":"Alpha Listed"}');
    for (const [menu, count] of [
      [menus[0], 2],
      [menus[1], 1]
    ] as const) {
      menu.focus();
      await press('Enter');
      expect(document.querySelectorAll('[role="menuitem"]')).toHaveLength(count);
      await press('Escape');
    }
  });

  it('shows no address and the masked identifier for an identity-provider account', () => {
    const target = render('candidate', [
      row({
        account_state: 'identity-provider',
        account_count: 1,
        accounts: [{ user_id: 'u1', email: null, masked_identifier: '010190-***X' }]
      })
    ]);
    const row0 = cells(target, 0);
    expect(row0[3].textContent?.trim()).toBe('');
    expect(row0[4].textContent?.trim()).toBe('010190-***X');
  });

  it('shows the external id after the identifier', () => {
    const target = render('candidate', [row({ external_id: 'ext-1' })]);
    const headers = Array.from(target.querySelectorAll('thead th')).map((h) => h.textContent?.trim());
    expect(headers).toContain('adminApp.contestants.columns.externalId');
    expect(cells(target, 0)[5].textContent?.trim()).toBe('ext-1');
  });

  it('passes the pagination and the texts of an empty list', () => {
    const pagination = { page: 2, pageCount: 3, href: (page: number) => `/list?page=${page}` };
    const target = render('candidate', [], { pagination, total: 60 });
    expect(target.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(target.querySelector('tbody [data-testid="admin-contestants-no-result"]')?.textContent).toContain(
      'adminApp.contestants.noResults'
    );
    expect(target.querySelector('[data-testid="admin-contestants-previous"]')?.getAttribute('href')).toBe(
      '/list?page=1'
    );
    expect(target.querySelector('[data-testid="admin-contestants-next"]')?.getAttribute('href')).toBe('/list?page=3');
  });
});

describe('NominationCell', () => {
  function nominationCells(target: HTMLElement): Array<HTMLElement> {
    return Array.from(target.querySelectorAll<HTMLElement>('[data-testid="admin-contestants-nomination-cell"]'));
  }

  it('reads one nomination as symbol, parent and constituency', () => {
    const target = render('candidate', [row({ nominations: [nomination(EL_REG, '801')] })]);
    const [reg, mun] = nominationCells(target);
    const text = reg.textContent ?? '';
    expect(text).toContain('adminApp.contestants.nomination.symbol{"symbol":"801"}');
    expect(text).toContain('Party of Tests');
    expect(text).toContain('North');
    expect(text).toContain('adminApp.contestants.nomination.unconfirmed');
    expect(text).not.toContain('adminApp.contestants.nomination.confirmed');
    expect(mun.textContent?.trim()).toBe('');
  });

  it('marks a confirmed nomination with a check that has accessible text', () => {
    const target = render('candidate', [row({ nominations: [nomination(EL_REG, '801', true)] })]);
    const [reg] = nominationCells(target);
    expect(reg.querySelector('[aria-hidden="true"]')?.textContent).toBe('✓');
    expect(reg.querySelector('.sr-only')?.textContent).toBe('adminApp.contestants.nomination.confirmed');
  });

  it('counts two nominations in one election', () => {
    const target = render('candidate', [row({ nominations: [nomination(EL_MUN, '803'), nomination(EL_MUN, '804')] })]);
    const [reg, mun] = nominationCells(target);
    expect(reg.textContent?.trim()).toBe('');
    expect(mun.textContent?.trim()).toBe('adminApp.contestants.nomination.count{"count":2}');
  });
});
