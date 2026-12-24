/**
 * `NominationsPanel.svelte`, mounted against a fake context whose `t` returns its key with its parameters, and an `enhance` that hands each submitted form to the panel's `submit`: the rows and their parents' status, the symbol form with its version, confirming and unconfirming one row, Confirm all over the confirmable rows, no confirm for a row with a pending request, the read-only panel, and the changed message.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import type { NominationPanelElement } from '@openvaa/app-shared';
import type { NominationsPanelProps } from './NominationsPanel.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    get locale() {
      return 'en';
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t })
}));

vi.mock('$app/forms', () => ({
  enhance: (form: HTMLFormElement, submit: (input: { action: URL; formData: FormData }) => void) => {
    function handler(event: Event): void {
      event.preventDefault();
      submit({ action: new URL(form.getAttribute('action') ?? '', 'http://localhost/'), formData: new FormData(form) });
    }
    form.addEventListener('submit', handler);
    return { destroy: () => form.removeEventListener('submit', handler) };
  }
}));

const { NominationsPanel } = await import('./index');

const V1 = '2026-12-05T10:00:00.123456+00:00';
const V2 = '2026-12-05T10:01:00.654321+00:00';
const V3 = '2026-12-05T10:02:00.000001+00:00';

function nomination(overrides: Partial<NominationPanelElement>): NominationPanelElement {
  return {
    id: 'n-1',
    election_id: 'e-1',
    election_name: { en: 'Parliament' },
    constituency_id: 'c-1',
    constituency_name: { en: 'Helsinki' },
    election_round: null,
    election_symbol: '12',
    confirmed: false,
    custom_data: null,
    updated_at: V1,
    writable: true,
    parent: { entity_type: 'organization', entity_id: 'o-1', name: { en: 'Green Party' }, short_name: null },
    parent_status: 'linked',
    parent_nomination_id: 'pn-1',
    parent_confirmed: true,
    parent_required: false,
    listed_under: 0,
    ...overrides
  };
}

const LINKED = nomination({});
const CONFIRMED = nomination({
  id: 'n-2',
  election_name: { en: 'Municipal' },
  constituency_name: { en: 'Espoo' },
  confirmed: true,
  updated_at: V2,
  parent: { entity_type: 'organization', entity_id: 'o-2', name: { en: 'Provisional Party' }, short_name: null },
  parent_status: 'provisional',
  parent_confirmed: false
});
const REQUESTED = nomination({
  id: 'n-3',
  election_symbol: null,
  updated_at: V3,
  custom_data: { requestedParentOrganization: 'New Party' },
  parent: null,
  parent_status: 'requested',
  parent_nomination_id: null,
  parent_confirmed: null
});

let restoreDialogs: () => void;
let component: ReturnType<typeof mount> | undefined;
let target: HTMLElement;
let posts: Array<{ action: string; fields: Record<string, string> }> = [];

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
  posts = [];
});

function render(props: Partial<NominationsPanelProps> = {}): HTMLElement {
  target = document.body.appendChild(document.createElement('div'));
  component = mount(NominationsPanel, {
    target,
    props: {
      nominations: [LINKED, CONFIRMED, REQUESTED],
      entityConfirmed: true,
      mayConfirm: true,
      entityType: 'candidate',
      contestantName: 'Anna Aalto',
      pendingTasksHref: (row: NominationPanelElement) => `/admin/pending-tasks?election=${row.election_id}`,
      submit: (({ action, formData }: { action: URL; formData: FormData }) => {
        const fields: Record<string, string> = {};
        formData.forEach((value, key) => (fields[key] = String(value)));
        posts.push({ action: action.search, fields });
      }) as unknown as NominationsPanelProps['submit'],
      ...props
    }
  });
  flushSync();
  return target;
}

function all(root: ParentNode, testId: string): Array<HTMLElement> {
  return [...root.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`)];
}

function one(root: ParentNode, testId: string): HTMLElement {
  const [element] = all(root, testId);
  if (!element) throw new Error(`No element has the test id ${testId}`);
  return element;
}

function rows(root: ParentNode): Array<HTMLElement> {
  return all(root, 'admin-contestant-nomination');
}

describe('NominationsPanel', () => {
  it('renders a labelled section with one row per nomination: election, constituency, parent, status, symbol and confirmed', () => {
    const root = render();
    const section = one(root, 'admin-contestant-nominations');
    expect(section.tagName).toBe('SECTION');
    const heading = section.querySelector('h2');
    expect(heading?.textContent).toContain('adminApp.contestants.nominations.title');
    expect(section.getAttribute('aria-labelledby')).toBe(heading?.id);

    const [linked, provisional, requested] = rows(root);
    expect(rows(root)).toHaveLength(3);
    for (const text of ['Parliament', 'Helsinki', 'Green Party', 'nominations.status.linked', 'confirmed.no'])
      expect(linked.textContent).toContain(text);
    for (const text of ['Municipal', 'Espoo', 'Provisional Party', 'nominations.status.provisional', 'confirmed.yes'])
      expect(provisional.textContent).toContain(text);
    for (const text of ['New Party', 'nominations.status.requested']) expect(requested.textContent).toContain(text);
  });

  it("names an organization's parent as its alliance", () => {
    const root = render({ entityType: 'organization', nominations: [LINKED] });
    expect(rows(root)[0].textContent).toContain('adminApp.contestants.columns.alliance');
  });

  it('says when there are no nominations, and when they could not be read', () => {
    let root = render({ nominations: [] });
    expect(one(root, 'admin-contestant-nominations-empty')).toBeTruthy();
    unmount(component!);
    component = undefined;
    target.remove();
    root = render({ nominations: null });
    expect(one(root, 'admin-contestant-nominations-load-failed').getAttribute('role')).toBe('alert');
  });

  it('posts a symbol with the nomination id and the version the row was read at', () => {
    const root = render();
    const form = one(rows(root)[0], 'admin-contestant-nomination-symbol') as HTMLFormElement;
    const input = form.querySelector<HTMLInputElement>('input[name="symbol"]')!;
    expect(input.value).toBe('12');
    expect(input.maxLength).toBe(50);
    expect(form.querySelector('label')?.htmlFor).toBe(input.id);
    input.value = '7';
    one(form, 'admin-contestant-nomination-symbol-save').click();
    expect(posts).toEqual([
      { action: '?/saveNominationSymbol', fields: { nominationId: 'n-1', version: V1, symbol: '7' } }
    ]);
  });

  it('confirms an unconfirmed row after a prompt that says voters will see it now, as the contestant is confirmed', () => {
    const root = render();
    const row = rows(root)[0];
    one(row, 'admin-contestant-nomination-confirm').click();
    flushSync();
    expect(one(row, 'admin-contestant-nomination-confirm-prompt').textContent).toContain(
      'adminApp.contestants.nominations.dialogs.confirm.bodyVisible'
    );
    one(row, 'admin-contestant-nomination-confirm-confirm').click();
    flushSync();
    expect(posts).toEqual([
      { action: '?/setNominationConfirmed', fields: { nominationId: 'n-1', version: V1, confirmed: 'true' } }
    ]);
  });

  it('says voters will see a confirmed nomination only once the contestant is confirmed too', () => {
    const root = render({ entityConfirmed: false });
    const row = rows(root)[0];
    one(row, 'admin-contestant-nomination-confirm').click();
    flushSync();
    expect(one(row, 'admin-contestant-nomination-confirm-prompt').textContent).toContain(
      'adminApp.contestants.nominations.dialogs.confirm.bodyHidden'
    );
  });

  it('unconfirms a confirmed row', () => {
    const root = render();
    const row = rows(root)[1];
    one(row, 'admin-contestant-nomination-confirm').click();
    flushSync();
    expect(one(row, 'admin-contestant-nomination-confirm-prompt').textContent).toContain(
      'adminApp.contestants.nominations.dialogs.unconfirm.body'
    );
    one(row, 'admin-contestant-nomination-confirm-confirm').click();
    flushSync();
    expect(posts).toEqual([
      { action: '?/setNominationConfirmed', fields: { nominationId: 'n-2', version: V2, confirmed: 'false' } }
    ]);
  });

  it('offers no confirm for a row with a pending request, and links to Pending tasks narrowed to that row', () => {
    const root = render();
    const row = rows(root)[2];
    expect(all(row, 'admin-contestant-nomination-confirm')).toHaveLength(0);
    const note = one(row, 'admin-contestant-nomination-requested');
    expect(note.textContent).toContain('adminApp.contestants.nominations.requestPending');
    expect(note.querySelector('a')?.getAttribute('href')).toBe('/admin/pending-tasks?election=e-1');
  });

  it('confirms every unconfirmed row without a pending request with Confirm all, each at its version', () => {
    const extra = nomination({ id: 'n-4', updated_at: V3 });
    const root = render({ nominations: [LINKED, CONFIRMED, REQUESTED, extra] });
    one(root, 'admin-contestant-nominations-confirm-all').click();
    flushSync();
    const body = one(document.body, 'admin-contestant-nominations-confirm-all-body');
    expect(body.textContent).toContain('"count":2');
    const dialog = body.closest('dialog')!;
    const confirm = [...dialog.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'adminApp.contestants.nominations.actions.confirmAll'
    );
    confirm!.click();
    flushSync();
    expect(posts).toHaveLength(1);
    expect(posts[0].action).toBe('?/confirmAllNominations');
    expect(JSON.parse(posts[0].fields.nominations)).toEqual([
      { id: 'n-1', version: V1 },
      { id: 'n-4', version: V3 }
    ]);
  });

  it('offers no Confirm all when no row is confirmable', () => {
    const root = render({ nominations: [CONFIRMED, REQUESTED] });
    expect(all(root, 'admin-contestant-nominations-confirm-all')).toHaveLength(0);
  });

  it('is read-only without nomination.confirm: no input, no button, and a note', () => {
    const root = render({ mayConfirm: false });
    expect(rows(root)).toHaveLength(3);
    expect(root.querySelectorAll('input, button, form')).toHaveLength(0);
    expect(one(root, 'admin-contestant-nominations-read-only').textContent).toContain(
      'adminApp.contestants.nominations.readOnly'
    );
    expect(rows(root)[0].textContent).toContain('12');
  });

  it('shows the changed message as text, leaving its announcement to the page', () => {
    const root = render({ changed: true });
    const message = one(root, 'admin-contestant-nominations-changed');
    expect(message.getAttribute('role')).toBeNull();
    expect(message.textContent).toContain('adminApp.contestants.nominations.changed');
  });

  it('renders a symbol as text', () => {
    const root = render({ mayConfirm: false, nominations: [nomination({ election_symbol: '<b>x</b>' })] });
    expect(rows(root)[0].querySelector('b')).toBeNull();
    expect(rows(root)[0].textContent).toContain('<b>x</b>');
  });
});
