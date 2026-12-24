/**
 * The contestant list's actions on many: which contestants they are done to, the codes in one file with what already exists kept through a failure on the way, and the announcement sent under one request until nobody is left.
 */
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { ContestantListRow } from '@openvaa/app-shared';
import type { RowSelection } from '#lib/admin/components/selection/index.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const mocks = vi.hoisted(() => ({
  postAction: vi.fn(),
  goto: vi.fn(),
  writeXlsxBlob: vi.fn(async (_header: unknown, _rows: Array<Array<string>>) => new Blob()),
  downloadBlob: vi.fn()
}));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t, locale: 'en' }) }));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({ t, locale: 'en', getRoute: { current: ({ id }: { id: string }) => `/mailings/${id}` } })
}));
vi.mock('$app/navigation', () => ({ goto: mocks.goto }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, locale: 'en' }) }));
vi.mock('#lib/admin/utils/postAction.ts', () => ({ postAction: mocks.postAction }));
vi.mock('#lib/admin/collections/import/xlsx.ts', () => ({ writeXlsxBlob: mocks.writeXlsxBlob }));
vi.mock('#lib/admin/collections/import/writeExportFile.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  downloadBlob: mocks.downloadBlob
}));
vi.mock('../contestantTargets', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  CODES_BATCH_SIZE: 2
}));

const { ContestantBulkActions } = await import('./index');

let restoreDialogs: () => void;
let component: ReturnType<typeof mount> | undefined;
beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});
afterAll(() => restoreDialogs());
afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
  for (const mock of Object.values(mocks)) mock.mockClear();
  mocks.postAction.mockReset();
});

function row(id: string): ContestantListRow {
  return {
    id,
    first_name: id.toUpperCase(),
    last_name: 'L',
    name: null,
    short_name: null,
    external_id: `x-${id}`
  } as ContestantListRow;
}

function render(ids: Array<string>, { total = ids.length, modes = ['email', 'code'] as Array<'email' | 'code'> } = {}) {
  const state = $state({ rows: ids.map(row), query: '?q=a' });
  const onDone = vi.fn();
  const clear = vi.fn(() => (state.rows = []));
  component = mount(ContestantBulkActions, {
    target: document.body,
    props: {
      type: 'candidate',
      selection: {
        get rows() {
          return state.rows;
        },
        selectPage: () => (state.rows = ['a', 'b'].map(row)),
        clear
      } as unknown as RowSelection<ContestantListRow>,
      get query() {
        return state.query;
      },
      total,
      modes,
      onDone
    }
  });
  flushSync();
  return { state, onDone, clear };
}

function byTestId<TElement extends HTMLElement = HTMLElement>(testId: string): TElement | null {
  return document.querySelector<TElement>(`[data-testid="${testId}"]`);
}
async function press(testId: string): Promise<void> {
  byTestId<HTMLButtonElement>(testId)!.click();
  await vi.waitFor(() => flushSync());
}
function count(): string | null {
  return byTestId('admin-contestants-bulk-count')!.textContent;
}
function code(id: string) {
  return { id, outcome: 'created', invitation_id: 'i', code: `CODE-${id}` };
}
function codes(...ids: Array<string>) {
  return { type: 'success', data: { codes: ids.map(code), projectName: 'Example' } };
}

describe('the selection', () => {
  it('offers the actions of the allowed ways of registering, disabled while nobody is selected', async () => {
    render([], { modes: ['code'] });
    expect(byTestId('admin-contestants-bulk-announce')).toBeNull();
    expect(byTestId('admin-contestants-bulk-codes')!.getAttribute('aria-disabled')).toBe('true');
    await expectNoAxeViolations(document.body);
  });

  it('takes every match in place of the ticked rows and ticks the page, until the search or a tick changes', async () => {
    const { state } = render(['a'], { total: 3 });
    mocks.postAction.mockResolvedValue({ type: 'success', data: { contestants: ['a', 'b', 'c'].map(row) } });
    await press('admin-contestants-bulk-all');
    await vi.waitFor(() => expect(count()).toContain('"count":3'));
    expect(mocks.postAction).toHaveBeenCalledWith('collectContestants', { query: '?q=a' });
    expect(byTestId('admin-contestants-bulk-all')).toBeNull();
    expect(state.rows.map(({ id }) => id)).toEqual(['a', 'b']);
    state.rows = ['a'].map(row);
    flushSync();
    expect(count()).toContain('"count":1');
  });

  it('takes too many to list for a mail alone', async () => {
    render([], { total: 9000 });
    mocks.postAction.mockResolvedValue({ type: 'failure', data: { reason: 'too-many' } });
    await press('admin-contestants-bulk-all');
    await vi.waitFor(() => expect(count()).toContain('tooMany{"count":9000}'));
    expect(byTestId('admin-contestants-bulk-codes')!.getAttribute('aria-disabled')).toBe('true');
    mocks.postAction.mockResolvedValue({ type: 'success', data: { id: 'm' } });
    await press('admin-contestants-bulk-mail');
    expect(mocks.postAction).toHaveBeenLastCalledWith('writeMail', { query: '?q=a' });
    await vi.waitFor(() => expect(mocks.goto).toHaveBeenCalledWith('/mailings/m'));
  });

  it('can be written a mail in a project that allows no way of registering', async () => {
    render(['a', 'b'], { modes: [] });
    mocks.postAction.mockResolvedValue({ type: 'success', data: { id: 'm' } });
    await press('admin-contestants-bulk-mail');
    expect(mocks.postAction).toHaveBeenCalledWith('writeMail', { entityType: 'candidate', ids: '["a","b"]' });
  });
});

describe('the registration codes', () => {
  it('are made some at a time and downloaded in one file with who each is for', async () => {
    const { onDone } = render(['a', 'b', 'c']);
    await press('admin-contestants-bulk-codes');
    await expectNoAxeViolations(document.body);
    mocks.postAction.mockResolvedValueOnce(codes('a', 'b')).mockResolvedValueOnce({
      type: 'success',
      data: { codes: [{ id: 'c', outcome: 'account', invitation_id: null, code: null }], projectName: 'Example' }
    });
    await press('admin-codes-confirm');
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(mocks.postAction.mock.calls.map(([, { ids }]) => JSON.parse(ids))).toEqual([['a', 'b'], ['c']]);
    expect(mocks.writeXlsxBlob).toHaveBeenCalledOnce();
    expect(mocks.writeXlsxBlob.mock.calls[0][1]).toEqual([
      ['A L', 'x-a', 'CODE-a'],
      ['B L', 'x-b', 'CODE-b']
    ]);
    expect(onDone.mock.calls[0][0]).toContain('codes.left{"count":1}');
  });

  it('are kept after a failure on the way, and the next press goes on with the rest', async () => {
    const { onDone } = render(['a', 'b', 'c']);
    await press('admin-contestants-bulk-codes');
    mocks.postAction.mockResolvedValueOnce(codes('a', 'b')).mockResolvedValueOnce(null);
    await press('admin-codes-confirm');
    await vi.waitFor(() => expect(mocks.downloadBlob).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(document.body.textContent).toContain('codes.stopped{"done":2,"total":3}'));
    expect(onDone).not.toHaveBeenCalled();
    mocks.postAction.mockResolvedValueOnce(codes('c'));
    await press('admin-codes-confirm');
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(mocks.postAction).toHaveBeenLastCalledWith('createCodes', expect.objectContaining({ ids: '["c"]' }));
    expect(mocks.writeXlsxBlob.mock.calls[1][1]).toHaveLength(3);
  });
});

describe('the announcement', () => {
  function audience(addresses: number) {
    return {
      type: 'success',
      data: { audience: { entities: 2, accounts: 0, codes: 0, emails: addresses, addresses } }
    };
  }

  it('is not sent to nobody', async () => {
    render(['a', 'b']);
    mocks.postAction.mockResolvedValueOnce(audience(0));
    await press('admin-contestants-bulk-announce');
    await vi.waitFor(() => expect(byTestId('admin-announce-audience')!.textContent).toContain('"count":0'));
    expect(byTestId('admin-announce-confirm')!.getAttribute('aria-disabled')).toBe('true');
    await expectNoAxeViolations(document.body);
  });

  it('is sent under one request until nobody is left, and says how many it reached', async () => {
    const { onDone } = render(['a', 'b']);
    mocks.postAction
      .mockResolvedValueOnce(audience(1))
      .mockResolvedValueOnce({ type: 'success', data: { mailed: 25, failed: 0, more: true } })
      .mockResolvedValueOnce({ type: 'success', data: { mailed: 4, failed: 1, more: false } });
    await press('admin-contestants-bulk-announce');
    await vi.waitFor(() => expect(byTestId('admin-announce-left')).not.toBeNull());
    await press('admin-announce-confirm');
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(onDone.mock.calls[0][0]).toContain('sent{"count":29}');
    expect(onDone.mock.calls[0][0]).toContain('unsent{"count":1}');
    const sent = mocks.postAction.mock.calls.filter(([action]) => action === 'announce');
    expect(new Set(sent.map(([, { requestId }]) => requestId)).size).toBe(1);
  });
});
