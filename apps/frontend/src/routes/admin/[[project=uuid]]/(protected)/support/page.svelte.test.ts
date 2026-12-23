/**
 * The Support page mounted for real: the rows and their details, the action controls only for a holder of `feedback.manage`, the outcome of an action, the contact opt-in switch only for a direct project admin, the filters, the empty states, the page links and the ticket the address opens.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { SupportTicketRow, SupportTicketsPage } from '@openvaa/app-shared';
import type { Component } from 'svelte';
import type { SupportQuery } from '#lib/admin/support/listQuery.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const context = {
  t,
  getRoute: { current: () => '/admin/contestants/x' },
  get locale() {
    return 'en';
  }
};

const mocks = vi.hoisted(() => ({
  goto: vi.fn(),
  refreshAll: vi.fn(async () => undefined),
  applyAction: vi.fn(),
  /** The enhance callback of each enhanced form, and the form. */
  enhanced: [] as Array<{ form: HTMLFormElement; submit: (input: unknown) => unknown }>
}));

vi.mock('#lib/contexts/admin/index.ts', () => ({ getAdminContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t }) }));
vi.mock('#layouts/main/index.ts', () => ({
  MainContent: (anchor: unknown, props: { children?: (anchor: unknown) => void }) => props.children?.(anchor)
}));
vi.mock('$app/navigation', () => ({ goto: mocks.goto, refreshAll: mocks.refreshAll }));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/admin/support') } }));
vi.mock('$app/forms', () => ({
  applyAction: mocks.applyAction,
  enhance: (form: HTMLFormElement, submit: (input: unknown) => unknown) => {
    mocks.enhanced.push({ form, submit });
    return { destroy: () => undefined };
  }
}));

const Page = (await import('./+page.svelte')).default;

let restoreDialogs: () => void;
let teardown: Array<() => void> = [];

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

beforeEach(() => {
  mocks.goto.mockClear();
  mocks.refreshAll.mockClear();
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  mocks.enhanced.length = 0;
});

let sequence = 0;

/** A ticket row with the given overrides. */
function ticket(overrides: Partial<SupportTicketRow> = {}): SupportTicketRow {
  sequence += 1;
  const id = `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`;
  return {
    id,
    reference: `REF${String(sequence).padStart(5, '0')}`,
    version: `"2026-12-18T10:00:0${sequence % 10}.000000+00:00"`,
    created_at: '2026-12-18T10:00:00+00:00',
    status: 'open',
    category: 'sign-in',
    message: 'I cannot sign in.',
    reply_email: null,
    reply_verified: false,
    reporter_signed_in: false,
    entity: null,
    context: {},
    user_agent: null,
    notify_claimed_at: null,
    notify_state: null,
    resolved_at: null,
    resolution_note: null,
    purged: false,
    ...overrides
  };
}

interface RenderOptions {
  rows?: Array<SupportTicketRow>;
  total?: number;
  mayResolve?: boolean;
  optedIn?: boolean;
  mayOptIn?: boolean;
  query?: Partial<SupportQuery>;
}

function render({
  rows = [ticket(), ticket()],
  total,
  mayResolve = true,
  optedIn = false,
  mayOptIn = false,
  query = {}
}: RenderOptions = {}): HTMLElement {
  const queuePage: SupportTicketsPage = {
    rows,
    total: total ?? rows.length,
    may_resolve: mayResolve,
    opted_in: optedIn,
    may_opt_in: mayOptIn,
    default_locale: 'en'
  };
  const target = document.body.appendChild(document.createElement('div'));
  const mounted = mount(Page as Component<never>, {
    target,
    props: { data: { query: { status: 'open', page: 1, ...query }, page: queuePage, error: false } } as never
  });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  return target;
}

function byTestId(root: ParentNode, testId: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

function allByTestId(root: ParentNode, testId: string): Array<HTMLElement> {
  return [...root.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`)];
}

/** The enhance callback of the form posting to `action`. */
async function submitOf(target: HTMLElement, action: string) {
  const form = target.querySelector<HTMLFormElement>(`form[action="?/${action}"]`);
  if (!form) throw new Error(`No ${action} form`);
  const { submit } = mocks.enhanced.find((entry) => entry.form === form) ?? {};
  return { form, callback: (await submit?.({})) as (input: unknown) => Promise<void> };
}

/** Select every ticket on the page through the header's checkbox. */
function selectAll(target: HTMLElement): void {
  target.querySelector<HTMLInputElement>('input[type="checkbox"][aria-label="adminApp.support.select.all"]')?.click();
  flushSync();
}

describe('the Support page', () => {
  it('lists each ticket with its reference, category, time, state and notification state', () => {
    const rows = [ticket({ notify_state: 'sent' }), ticket({ status: 'spam', notify_state: 'no-recipient' })];
    const target = render({ rows });
    const rendered = allByTestId(target, 'admin-support-row');
    expect(rendered).toHaveLength(2);
    expect(byTestId(rendered[0], 'admin-support-cell-reference')?.textContent?.trim()).toBe(rows[0].reference);
    expect(byTestId(rendered[0], 'admin-support-cell-category')?.textContent?.trim()).toBe('support.category.signIn');
    expect(rendered[0].querySelector('time')?.getAttribute('datetime')).toBe(rows[0].created_at);
    expect(byTestId(rendered[0], 'admin-support-cell-status')?.textContent?.trim()).toBe(
      'adminApp.support.status.open'
    );
    expect(byTestId(rendered[0], 'admin-support-cell-notification')?.textContent?.trim()).toBe(
      'adminApp.support.notify.sent'
    );
    expect(byTestId(rendered[1], 'admin-support-cell-status')?.textContent?.trim()).toBe(
      'adminApp.support.status.spam'
    );
    expect(byTestId(rendered[1], 'admin-support-cell-notification')?.textContent?.trim()).toBe(
      'adminApp.support.notify.noRecipient'
    );
  });

  it.each([
    [null, 'adminApp.support.notify.pending'],
    ['sending', 'adminApp.support.notify.sending'],
    ['deferred', 'adminApp.support.notify.deferred'],
    ['failed', 'adminApp.support.notify.failed']
  ] as const)('names the notification state %s', (state, key) => {
    const target = render({ rows: [ticket({ notify_state: state })] });
    expect(byTestId(target, 'admin-support-cell-notification')?.textContent?.trim()).toBe(key);
  });

  it('shows a row’s message, its reply address marked unverified, its context and its sender when expanded', () => {
    const row = ticket({
      message: 'Line one\nLine two',
      reply_email: 'reporter@example.test',
      reply_verified: false,
      reporter_signed_in: true,
      context: { app: 'contestant', route_id: '/contestant/login', error_status: 500, signed_in: true },
      entity: { type: 'candidate', id: 'e1', name: 'Alice Ehdokas' }
    });
    const target = render({ rows: [row] });
    const details = target.querySelector<HTMLDetailsElement>('[data-testid="admin-support-details"]');
    expect(details?.open).toBe(false);
    details?.querySelector('summary')?.click();
    flushSync();
    expect(byTestId(target, 'admin-support-message')?.textContent).toBe('Line one\nLine two');
    const reply = byTestId(target, 'admin-support-reply')?.textContent ?? '';
    expect(reply).toContain('reporter@example.test');
    expect(reply).toContain('adminApp.support.details.unverified');
    expect(byTestId(target, 'admin-support-signed-in')).not.toBeNull();
    expect(byTestId(target, 'admin-support-entity')?.textContent).toContain('Alice Ehdokas');
    const context = byTestId(target, 'admin-support-context')?.textContent ?? '';
    for (const text of [
      'support.details.key.app',
      'contestant',
      'support.details.key.routeId',
      '/contestant/login',
      'support.details.key.errorStatus',
      '500',
      'support.details.key.signedIn',
      'support.details.yes'
    ])
      expect(context).toContain(text);
  });

  it('marks a verified reply address verified and says when there is none', () => {
    const target = render({
      rows: [ticket({ reply_email: 'reporter@example.test', reply_verified: true }), ticket()]
    });
    const [verified, none] = allByTestId(target, 'admin-support-row');
    expect(byTestId(verified, 'admin-support-reply')?.textContent).toContain('adminApp.support.details.verified');
    expect(byTestId(verified, 'admin-support-reply')?.textContent).not.toContain('adminApp.support.details.unverified');
    expect(byTestId(none, 'admin-support-reply')?.textContent).toContain('adminApp.support.details.noReply');
  });

  it('says a purged ticket was purged', () => {
    const target = render({ rows: [ticket({ message: null, purged: true, status: 'resolved' })] });
    expect(byTestId(target, 'admin-support-purged')).not.toBeNull();
    expect(byTestId(target, 'admin-support-message')).toBeNull();
  });

  it('renders a message as its literal text, creating no element from it', () => {
    const message = '<script>alert(1)</script><b>x</b>';
    const target = render({ rows: [ticket({ message })] });
    const rendered = byTestId(target, 'admin-support-message');
    expect(rendered?.textContent).toBe(message);
    expect(rendered?.querySelector('script, b')).toBeNull();
    expect(target.querySelector('script')).toBeNull();
  });

  it('gives a holder of feedback.manage a checkbox per row, a select-all and the bulk bar', () => {
    const target = render({ mayResolve: true });
    expect(target.querySelectorAll('input[type="checkbox"]').length).toBe(3);
    const bar = byTestId(target, 'admin-support-bulk');
    expect(bar?.getAttribute('role')).toBe('group');
    expect(bar?.getAttribute('aria-label')).toBe('adminApp.support.bulk.label');
    for (const action of ['resolve', 'reopen', 'spam', 'delete'])
      expect(byTestId(target, `admin-support-bulk-${action}`)).not.toBeNull();
    expect(byTestId(target, 'admin-support-bulk-note')).not.toBeNull();
  });

  it('shows a user without feedback.manage no checkbox, no bulk bar, no action and no action form', () => {
    const target = render({ mayResolve: false });
    expect(allByTestId(target, 'admin-support-row')).toHaveLength(2);
    expect(target.querySelectorAll('input[type="checkbox"]').length).toBe(0);
    expect(byTestId(target, 'admin-support-bulk')).toBeNull();
    expect(target.querySelector('form[method="POST"]')).toBeNull();
    expect(target.querySelector('[data-testid="admin-support-row"] button')).toBeNull();
  });

  it('posts the selected tickets with their versions, the status and the note', async () => {
    const rows = [ticket(), ticket()];
    const target = render({ rows });
    selectAll(target);
    const note = byTestId(target, 'admin-support-bulk-note') as HTMLTextAreaElement;
    note.value = 'Answered by mail.';
    note.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    const form = target.querySelector<HTMLFormElement>('form[action="?/resolve"]');
    if (!form) throw new Error('No resolve form');
    const posted = new Promise<Record<string, string>>((resolve) => {
      form.requestSubmit = () =>
        resolve(Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, String(value)])));
    });
    byTestId(target, 'admin-support-bulk-resolve')?.click();
    const fields = await posted;
    expect(JSON.parse(fields.items)).toEqual(rows.map(({ id, version }) => ({ id, version })));
    expect(fields.status).toBe('resolved');
    expect(fields.note).toBe('Answered by mail.');
  });

  it.each([
    ['reopen', 'open'],
    ['spam', 'spam']
  ])('posts %s as the status %s', async (action, status) => {
    const target = render();
    selectAll(target);
    const form = target.querySelector<HTMLFormElement>('form[action="?/resolve"]');
    if (!form) throw new Error('No resolve form');
    const posted = new Promise<string>((resolve) => {
      form.requestSubmit = () => resolve(String(new FormData(form).get('status')));
    });
    byTestId(target, `admin-support-bulk-${action}`)?.click();
    expect(await posted).toBe(status);
  });

  it('reports the tickets that changed or went since the page was loaded by their references', async () => {
    const rows = [ticket(), ticket(), ticket()];
    const target = render({ rows });
    selectAll(target);
    const form = target.querySelector<HTMLFormElement>('form[action="?/resolve"]');
    if (!form) throw new Error('No resolve form');
    form.requestSubmit = () => undefined;
    byTestId(target, 'admin-support-bulk-resolve')?.click();
    await tick();
    const { callback } = await submitOf(target, 'resolve');
    await callback({
      result: {
        type: 'success',
        status: 200,
        data: {
          type: 'done',
          results: [
            { id: rows[0].id, outcome: 'done' },
            { id: rows[1].id, outcome: 'changed' },
            { id: rows[2].id, outcome: 'not-found' }
          ]
        }
      }
    });
    flushSync();
    const banner = byTestId(target, 'admin-support-status');
    expect(banner?.textContent).toContain('adminApp.support.result.done{"count":1}');
    expect(banner?.textContent).toContain(`adminApp.support.result.changed{"references":"${rows[1].reference}"}`);
    expect(banner?.textContent).toContain(`adminApp.support.result.notFound{"references":"${rows[2].reference}"}`);
    expect(banner?.querySelector('[role="status"]') ?? banner?.closest('[role="status"]')).not.toBeNull();
    expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
  });

  it('reports a fully applied action as a success, clears the selection and reloads', async () => {
    const rows = [ticket()];
    const target = render({ rows });
    selectAll(target);
    const form = target.querySelector<HTMLFormElement>('form[action="?/resolve"]');
    if (!form) throw new Error('No resolve form');
    form.requestSubmit = () => undefined;
    byTestId(target, 'admin-support-bulk-resolve')?.click();
    await tick();
    const { callback } = await submitOf(target, 'resolve');
    await callback({
      result: { type: 'success', status: 200, data: { type: 'done', results: [{ id: rows[0].id, outcome: 'done' }] } }
    });
    flushSync();
    expect(byTestId(target, 'admin-support-status')?.textContent).toContain('adminApp.support.result.done{"count":1}');
    expect(byTestId(target, 'admin-support-status')?.textContent).not.toContain('changed');
    expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
    expect(byTestId(target, 'admin-support-bulk-count')?.textContent?.trim()).toBe(
      'adminApp.support.bulk.selected{"count":0}'
    );
  });

  it('announces a refused action and keeps the selection', async () => {
    const target = render();
    selectAll(target);
    const { callback } = await submitOf(target, 'resolve');
    await callback({ result: { type: 'failure', status: 403, data: { type: 'error', error: 'x' } } });
    flushSync();
    expect(byTestId(target, 'admin-support-status')?.textContent).toContain('adminApp.support.result.forbidden');
    expect(byTestId(target, 'admin-support-bulk-count')?.textContent?.trim()).toBe(
      'adminApp.support.bulk.selected{"count":2}'
    );
  });

  it('deletes the selected tickets after a confirmation and reports how many', async () => {
    const rows = [ticket(), ticket()];
    const target = render({ rows });
    selectAll(target);
    const form = target.querySelector<HTMLFormElement>('form[action="?/remove"]');
    if (!form) throw new Error('No remove form');
    const posted = new Promise<string>((resolve) => {
      form.requestSubmit = () => resolve(String(new FormData(form).get('ids')));
    });
    byTestId(target, 'admin-support-bulk-delete')?.click();
    flushSync();
    byTestId(target, 'admin-support-bulk-delete-confirm')?.click();
    expect(JSON.parse(await posted)).toEqual(rows.map(({ id }) => id));

    const { callback } = await submitOf(target, 'remove');
    await callback({ result: { type: 'success', status: 200, data: { type: 'done', deleted: 2 } } });
    flushSync();
    expect(byTestId(target, 'admin-support-status')?.textContent).toContain(
      'adminApp.support.result.deleted{"count":2}'
    );
    expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
  });

  it('gives a direct project admin the opt-in switch in its state, and posts a toggle', async () => {
    const target = render({ mayOptIn: true, optedIn: true });
    const toggle = byTestId(target, 'admin-support-opt-in') as HTMLInputElement;
    expect(toggle.type).toBe('checkbox');
    expect(toggle.getAttribute('role')).toBe('switch');
    expect(toggle.checked).toBe(true);
    const label =
      target.querySelector(`label[for="${toggle.id}"]`)?.textContent ?? toggle.closest('label')?.textContent;
    expect(label).toContain('adminApp.support.optIn.label');

    const form = target.querySelector<HTMLFormElement>('form[action="?/optIn"]');
    if (!form) throw new Error('No optIn form');
    const posted = new Promise<string>((resolve) => {
      form.requestSubmit = () => resolve(String(new FormData(form).get('optIn')));
    });
    toggle.click();
    expect(await posted).toBe('false');

    const { callback } = await submitOf(target, 'optIn');
    await callback({ result: { type: 'success', status: 200, data: { type: 'done', optedIn: false } } });
    flushSync();
    expect(byTestId(target, 'admin-support-status')?.textContent).toContain('adminApp.support.optIn.off');
    expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
  });

  it('shows the switch unchecked for an admin who has not opted in', () => {
    const target = render({ mayOptIn: true, optedIn: false });
    expect((byTestId(target, 'admin-support-opt-in') as HTMLInputElement).checked).toBe(false);
  });

  it('shows no switch to a user without a direct project-admin grant', () => {
    const target = render({ mayOptIn: false });
    expect(byTestId(target, 'admin-support-opt-in')).toBeNull();
    expect(target.querySelector('form[action="?/optIn"]')).toBeNull();
  });

  it('writes the filters and the search into the address, from the first page', () => {
    const target = render({ query: { page: 3 } });
    const status = byTestId(target, 'admin-support-filter-status') as HTMLSelectElement;
    const category = byTestId(target, 'admin-support-filter-category') as HTMLSelectElement;
    const search = byTestId(target, 'admin-support-search-input') as HTMLInputElement;
    status.value = 'resolved';
    category.value = 'results';
    search.value = 'tulos';
    target.querySelector<HTMLFormElement>('form[role="search"]')?.requestSubmit();
    expect(mocks.goto).toHaveBeenCalledWith('/admin/support?status=resolved&category=results&q=tulos', {
      reset: false
    });
  });

  it('says there are no tickets when the queue is empty', () => {
    const target = render({ rows: [], total: 0 });
    expect(byTestId(target, 'admin-support-empty')).not.toBeNull();
    expect(target.querySelector('table')).toBeNull();
  });

  it('says nothing matches when a narrowed view is empty', () => {
    const target = render({ rows: [], total: 0, query: { q: 'nothing' } });
    expect(byTestId(target, 'admin-support-no-result')).not.toBeNull();
  });

  it('links every page, carrying the query, and marks the current one', () => {
    const query = { status: 'all' as const, category: 'results' as const, q: 'tulos' };
    const target = render({ total: 120, query });
    const pager = byTestId(target, 'admin-support-pages');
    expect(pager?.tagName).toBe('NAV');
    expect(pager?.getAttribute('aria-label')).toBe('adminApp.support.pager.label');
    const links = [...(pager?.querySelectorAll('a') ?? [])];
    expect(links.map((link) => link.textContent?.trim())).toEqual(['1', '2', '3']);
    expect(links.map((link) => link.getAttribute('aria-current'))).toEqual(['page', null, null]);
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/admin/support?status=all&category=results&q=tulos',
      '/admin/support?status=all&category=results&q=tulos&page=2',
      '/admin/support?status=all&category=results&q=tulos&page=3'
    ]);
  });

  it('links no page when every ticket fits on one', () => {
    const target = render({ total: 50 });
    expect(byTestId(target, 'admin-support-pages')).toBeNull();
  });

  it('shows a page past the last as empty, with a link to the first page that keeps the query', () => {
    const target = render({ rows: [], total: 120, query: { page: 4, status: 'spam', q: 'x' } });
    const empty = byTestId(target, 'admin-support-out-of-range');
    expect(empty?.textContent).toContain('adminApp.support.pageOutOfRange');
    expect(empty?.querySelector('a')?.getAttribute('href')).toBe('/admin/support?status=spam&q=x');
  });

  it('opens and focuses the ticket the address names', async () => {
    const rows = [ticket(), ticket()];
    const target = render({ rows, query: { ticket: rows[1].id, q: rows[1].id } });
    await tick();
    const [first, second] = allByTestId(target, 'admin-support-details') as Array<HTMLDetailsElement>;
    expect(first.open).toBe(false);
    expect(second.open).toBe(true);
    expect(document.activeElement).toBe(second.querySelector('summary'));
  });

  it('has no axe violation with the actions, the switch, an opened ticket and the page links', async () => {
    const rows = [ticket({ reply_email: 'reporter@example.test', context: { app: 'voter' } }), ticket()];
    const target = render({ rows, total: 120, mayOptIn: true, query: { ticket: rows[0].id, q: rows[0].id } });
    await expectNoAxeViolations(target);
  });

  it('names the table by a caption and keeps a polite status region mounted', () => {
    const target = render();
    expect(target.querySelector('caption')?.textContent).toContain('adminApp.support.title');
    const status = byTestId(target, 'admin-support-status');
    expect(status).not.toBeNull();
    expect(status?.getAttribute('role') ?? status?.querySelector('[role]')?.getAttribute('role')).toBe('status');
  });
});
