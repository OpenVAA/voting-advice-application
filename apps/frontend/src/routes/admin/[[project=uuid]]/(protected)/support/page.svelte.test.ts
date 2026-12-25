/**
 * The Support page mounted for real: the rows and their details, the action controls only for a holder of `feedback.manage`, the outcome of an action, the contact opt-in switch only for a direct project admin, the filters, the empty states, the pager and the ticket the address opens.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { focusNavigationTarget } from '#lib/utils/focusNavigationTarget.ts';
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
  refreshAll: vi.fn(async (): Promise<void> => undefined),
  afterNavigate: vi.fn(),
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
vi.mock('$app/navigation', () => ({
  afterNavigate: mocks.afterNavigate,
  goto: mocks.goto,
  refreshAll: mocks.refreshAll
}));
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
  mocks.afterNavigate.mockClear();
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

/** The page's props of the latest render, which a reload replaces. */
let pageProps: { data: { page: SupportTicketsPage } };

/** Have the next `refreshAll` answer the queue with the given changes. */
function reloadWith(changes: Partial<SupportTicketsPage>): void {
  mocks.refreshAll.mockImplementationOnce(async () => {
    pageProps.data = { ...pageProps.data, page: { ...pageProps.data.page, ...changes } };
  });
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
  const props = $state({ data: { query: { status: 'open', page: 1, ...query }, page: queuePage, error: false } });
  pageProps = props;
  const mounted = mount(Page as Component<never>, { target, props: props as never });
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

/** Run the enhance callback of the form posting to `action`, as a submission does. `callback` is undefined when it cancelled. */
async function submitOf(target: HTMLElement, action: string) {
  const form = target.querySelector<HTMLFormElement>(`form[action="?/${action}"]`);
  if (!form) throw new Error(`No ${action} form`);
  const { submit } = mocks.enhanced.find((entry) => entry.form === form) ?? {};
  const cancel = vi.fn();
  const callback = (await submit?.({ cancel })) as (input: unknown) => Promise<void>;
  return { form, cancel, callback };
}

/** Focus and press a button of the bulk bar, and answer the fields its form submits, or undefined when it submits none. */
function pressBulk(target: HTMLElement, action: string): Record<string, string> | undefined {
  const button = byTestId(target, `admin-support-bulk-${action}`) as HTMLButtonElement;
  let fields: Record<string, string> | undefined;
  function onSubmit(event: SubmitEvent): void {
    event.preventDefault();
    const formData = new FormData(event.target as HTMLFormElement, event.submitter);
    fields = Object.fromEntries([...formData].map(([key, value]) => [key, String(value)]));
  }
  target.addEventListener('submit', onSubmit, { once: true });
  button.focus();
  button.click();
  target.removeEventListener('submit', onSubmit);
  return fields;
}

/** Type a resolution note into the bulk bar. */
function typeNote(target: HTMLElement, text: string): void {
  const note = byTestId(target, 'admin-support-bulk-note') as HTMLTextAreaElement;
  note.value = text;
  note.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

/** The result of a resolve that updated every given ticket. */
function resolved(rows: Array<SupportTicketRow>) {
  return {
    result: {
      type: 'success',
      status: 200,
      data: { type: 'done', results: rows.map(({ id }) => ({ id, outcome: 'done' })) }
    }
  };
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

  it('names each ticket’s disclosure by its reference', () => {
    const rows = [ticket(), ticket()];
    const target = render({ rows });
    expect([...target.querySelectorAll('summary')].map((summary) => summary.textContent)).toEqual(
      rows.map(({ reference }) => `adminApp.support.details.summary{"reference":"${reference}"}`)
    );
  });

  it.each([
    ['the language the sender used the app in', { locale: 'fi' }, 'fi'],
    ['no language when the ticket names none', {}, null],
    ['no language when the ticket’s is not text', { locale: 7 }, null]
  ])('marks the message with %s', (_name, context, lang) => {
    const target = render({ rows: [ticket({ context })] });
    expect(byTestId(target, 'admin-support-message')?.getAttribute('lang')).toBe(lang);
  });

  it('keeps the opened content readable: a minimum width, and only words too long for a line are broken', () => {
    const target = render({ rows: [ticket({ context: { app: 'voter' }, user_agent: 'Browser/1.0' })] });
    const content = target.querySelector('summary + div');
    expect(content?.classList.contains('min-w-2xs')).toBe(true);
    expect(content?.classList.contains('wrap-anywhere')).toBe(true);
    expect(content?.querySelector('.break-all')).toBeNull();
  });

  it('labels the reply address, the contestant and the browser with no colon added', () => {
    const row = ticket({
      reply_email: 'reporter@example.test',
      entity: { type: 'candidate', id: 'e1', name: 'Alice Ehdokas' },
      user_agent: 'Browser/1.0'
    });
    const target = render({ rows: [row] });
    const labels = [...target.querySelectorAll('details .font-bold')].map((label) => label.textContent);
    for (const key of ['replyEmail', 'entity', 'userAgent'])
      expect(labels).toContain(`adminApp.support.details.${key}`);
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

  it('posts the selected tickets with their versions, the status and the note', () => {
    const rows = [ticket(), ticket()];
    const target = render({ rows });
    selectAll(target);
    typeNote(target, 'Answered by mail.');
    const fields = pressBulk(target, 'resolve');
    expect(JSON.parse(fields?.items ?? '')).toEqual(rows.map(({ id, version }) => ({ id, version })));
    expect(fields?.status).toBe('resolved');
    expect(fields?.note).toBe('Answered by mail.');
  });

  it.each([
    ['reopen', 'open'],
    ['spam', 'spam']
  ])('posts %s as the status %s', (action, status) => {
    const target = render();
    selectAll(target);
    expect(pressBulk(target, action)?.status).toBe(status);
  });

  it('reports the tickets that changed or went since the page was loaded by their references', async () => {
    const rows = [ticket(), ticket(), ticket(), ticket()];
    const target = render({ rows });
    selectAll(target);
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
            { id: rows[2].id, outcome: 'not-found' },
            { id: rows[3].id, outcome: 'changed' }
          ]
        }
      }
    });
    flushSync();
    const banner = byTestId(target, 'admin-support-status');
    expect(banner?.textContent).toContain('adminApp.support.result.done{"count":1}');
    expect(banner?.textContent).toContain(
      `adminApp.support.result.changed{"references":"${rows[1].reference} and ${rows[3].reference}"}`
    );
    expect(banner?.textContent).toContain(`adminApp.support.result.notFound{"references":"${rows[2].reference}"}`);
    expect(banner?.querySelector('[role="status"]') ?? banner?.closest('[role="status"]')).not.toBeNull();
    expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
  });

  it('reports a fully applied action as a success, clears the selection and reloads', async () => {
    const rows = [ticket()];
    const target = render({ rows });
    selectAll(target);
    const { callback } = await submitOf(target, 'resolve');
    await callback(resolved(rows));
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

  it.each([
    [400, 'invalid'],
    [500, 'failed']
  ])('reports a failure with the status %s as %s', async (status, key) => {
    const target = render();
    selectAll(target);
    const { callback } = await submitOf(target, 'resolve');
    await callback({ result: { type: 'failure', status, data: { type: 'error', error: 'x' } } });
    flushSync();
    expect(byTestId(target, 'admin-support-status')?.textContent).toContain(`adminApp.support.result.${key}`);
  });

  it('keeps the note of a refused resolve, and clears it after one that was done', async () => {
    const rows = [ticket(), ticket()];
    const target = render({ rows });
    const note = byTestId(target, 'admin-support-bulk-note') as HTMLTextAreaElement;
    selectAll(target);
    typeNote(target, 'Answered by mail.');

    const refused = await submitOf(target, 'resolve');
    await refused.callback({ result: { type: 'failure', status: 500, data: { type: 'error', error: 'x' } } });
    flushSync();
    expect(note.value).toBe('Answered by mail.');

    const done = await submitOf(target, 'resolve');
    await done.callback(resolved(rows));
    flushSync();
    expect(note.value).toBe('');

    selectAll(target);
    expect(pressBulk(target, 'resolve')?.note).toBe('');
  });

  it('keeps the bulk buttons in the Tab order with nothing selected, described by the count, and posts nothing', async () => {
    const target = render();
    for (const action of ['resolve', 'reopen', 'spam', 'delete']) {
      const button = byTestId(target, `admin-support-bulk-${action}`) as HTMLButtonElement;
      expect(button.disabled).toBe(false);
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(button.getAttribute('aria-describedby')).toBe('admin-support-bulk-count');
      expect(pressBulk(target, action)).toBeUndefined();
    }
    flushSync();
    expect(target.querySelector('dialog[open]')).toBeNull();
    const { cancel, callback } = await submitOf(target, 'resolve');
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(callback).toBeUndefined();
  });

  it('cancels a second action and opens no delete dialog while one runs', async () => {
    const rows = [ticket()];
    const target = render({ rows });
    selectAll(target);
    const first = await submitOf(target, 'resolve');
    expect(first.cancel).not.toHaveBeenCalled();
    expect((await submitOf(target, 'resolve')).cancel).toHaveBeenCalledTimes(1);
    byTestId(target, 'admin-support-bulk-delete')?.click();
    flushSync();
    expect(target.querySelector('dialog[open]')).toBeNull();
    await first.callback(resolved(rows));
    selectAll(target);
    expect((await submitOf(target, 'resolve')).cancel).not.toHaveBeenCalled();
  });

  it('keeps focus on the pressed button through an action', async () => {
    const rows = [ticket(), ticket()];
    const target = render({ rows });
    selectAll(target);
    pressBulk(target, 'resolve');
    const button = byTestId(target, 'admin-support-bulk-resolve') as HTMLButtonElement;
    const { callback } = await submitOf(target, 'resolve');
    flushSync();
    // A browser takes focus off a control that becomes disabled; jsdom does not.
    expect(button.disabled).toBe(false);
    expect(document.activeElement).toBe(button);
    await callback(resolved(rows));
    flushSync();
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(button);
  });

  it('moves focus to the page’s heading when the reload removes the bar', async () => {
    const heading = document.body.appendChild(document.createElement('h1'));
    heading.tabIndex = -1;
    teardown.push(() => heading.remove());
    const rows = [ticket()];
    const target = render({ rows });
    selectAll(target);
    pressBulk(target, 'resolve');
    const { callback } = await submitOf(target, 'resolve');
    reloadWith({ rows: [], total: 0 });
    await callback(resolved(rows));
    expect(byTestId(target, 'admin-support-bulk')).toBeNull();
    expect(document.activeElement).toBe(heading);
  });

  it('deletes the selected tickets after a confirmation and reports how many', async () => {
    const rows = [ticket(), ticket()];
    const target = render({ rows });
    selectAll(target);
    const form = target.querySelector<HTMLFormElement>('form[action="?/deleteTickets"]');
    if (!form) throw new Error('No delete form');
    const posted = new Promise<string>((resolve) => {
      form.requestSubmit = () => resolve(String(new FormData(form).get('ids')));
    });
    byTestId(target, 'admin-support-bulk-delete')?.click();
    flushSync();
    const confirm = byTestId(target, 'admin-support-bulk-delete-confirm');
    expect(confirm?.closest('form[action]')).toBeNull();
    confirm?.click();
    expect(JSON.parse(await posted)).toEqual(rows.map(({ id }) => id));

    const { callback } = await submitOf(target, 'deleteTickets');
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

  it('puts a refused switch back to its stored state', async () => {
    const target = render({ mayOptIn: true, optedIn: true });
    const toggle = byTestId(target, 'admin-support-opt-in') as HTMLInputElement;
    const form = target.querySelector<HTMLFormElement>('form[action="?/optIn"]');
    if (!form) throw new Error('No optIn form');
    form.requestSubmit = vi.fn();
    toggle.click();
    await tick();
    const { callback } = await submitOf(target, 'optIn');
    flushSync();
    expect(toggle.checked).toBe(false);
    await callback({ result: { type: 'failure', status: 500, data: { type: 'error', error: 'x' } } });
    flushSync();
    expect(toggle.checked).toBe(true);
  });

  it('keeps the switch focused and in its state when it is pressed while its change is saved', async () => {
    const target = render({ mayOptIn: true, optedIn: false });
    const toggle = byTestId(target, 'admin-support-opt-in') as HTMLInputElement;
    const form = target.querySelector<HTMLFormElement>('form[action="?/optIn"]');
    if (!form) throw new Error('No optIn form');
    form.requestSubmit = vi.fn();
    toggle.focus();
    toggle.click();
    await tick();
    const { callback } = await submitOf(target, 'optIn');
    flushSync();
    // A browser takes focus off a control that becomes disabled; jsdom does not.
    expect(toggle.disabled).toBe(false);
    expect(document.activeElement).toBe(toggle);
    toggle.click();
    await tick();
    expect(toggle.checked).toBe(true);
    expect(form.requestSubmit).toHaveBeenCalledTimes(1);
    reloadWith({ opted_in: true });
    await callback({ result: { type: 'success', status: 200, data: { type: 'done', optedIn: true } } });
    flushSync();
    expect(toggle.checked).toBe(true);
    expect(document.activeElement).toBe(toggle);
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

  it('links the previous and the next page, carrying the query, and names the current one', () => {
    const query = { status: 'all' as const, category: 'results' as const, q: 'tulos', page: 2 };
    const target = render({ total: 120, query });
    const pager = byTestId(target, 'admin-support-pager');
    expect(pager?.tagName).toBe('NAV');
    expect(pager?.textContent).toContain('adminApp.components.pagination.pageOf{"page":2,"pages":3}');
    expect(byTestId(target, 'admin-support-previous')?.getAttribute('href')).toBe(
      '/admin/support?status=all&category=results&q=tulos'
    );
    expect(byTestId(target, 'admin-support-next')?.getAttribute('href')).toBe(
      '/admin/support?status=all&category=results&q=tulos&page=3'
    );
  });

  it('shows no pager when every ticket fits on one page', () => {
    const target = render({ total: 50 });
    expect(byTestId(target, 'admin-support-pager')).toBeNull();
  });

  it('shows a page past the last as empty, with a link to the first page that keeps the query', () => {
    const target = render({ rows: [], total: 120, query: { page: 4, status: 'spam', q: 'x' } });
    const empty = byTestId(target, 'admin-support-out-of-range');
    expect(empty?.textContent).toContain('adminApp.components.collectionList.outOfRange');
    expect(empty?.querySelector('a')?.getAttribute('href')).toBe('/admin/support?status=spam&q=x');
  });

  it('opens the ticket the address names, as the target of the navigation’s focus reset, and scrolls to it', () => {
    const rows = [ticket(), ticket()];
    const target = render({ rows, query: { ticket: rows[1].id, q: rows[1].id } });
    const [first, second] = allByTestId(target, 'admin-support-details') as Array<HTMLDetailsElement>;
    expect(first.open).toBe(false);
    expect(second.open).toBe(true);
    const summary = second.querySelector('summary') as HTMLElement;
    expect([...target.querySelectorAll('[data-focus-on-nav]')]).toEqual([summary]);
    focusNavigationTarget({ schedule: (callback) => callback() });
    expect(document.activeElement).toBe(summary);

    summary.scrollIntoView = vi.fn();
    mocks.afterNavigate.mock.calls[0][0]();
    expect(summary.scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
  });

  it('has no axe violation with the actions, the switch, an opened ticket and the pager', async () => {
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
