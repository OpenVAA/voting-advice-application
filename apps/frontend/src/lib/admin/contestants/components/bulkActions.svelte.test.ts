/**
 * The contestant list's actions on many: which contestants they are done to, the codes in one file with what already exists kept through a failure on the way or a closed dialog, and the announcement started under one request.
 */
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands, UNANSWERED } from '#lib/testing/fakeCommands.testUtils.ts';
import type { ContestantListRow } from '@openvaa/app-shared';
import type { RowSelection } from '#lib/admin/components/selection/index.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const mocks = vi.hoisted(() => ({
  track: vi.fn(),
  runCommand: vi.fn(),
  goto: vi.fn(),
  writeXlsxBlob: vi.fn(async (_header: unknown, _rows: Array<Array<string>>) => new Blob()),
  downloadBlob: vi.fn()
}));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t, locale: 'en', track: mocks.track }) }));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({
    commands: fakeAdminCommands(mocks.runCommand),
    track: mocks.track,
    t,
    locale: 'en',
    getRoute: { current: ({ id }: { id: string }) => `/mailings/${id}` }
  })
}));
vi.mock('$app/navigation', () => ({ goto: mocks.goto }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, locale: 'en' }) }));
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
  mocks.runCommand.mockReset();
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
async function cancel(dialog: HTMLElement): Promise<void> {
  const button = [...dialog.querySelectorAll('button')].find(
    ({ textContent }) => textContent?.trim() === 'common.cancel'
  );
  button!.click();
  await vi.waitFor(() => flushSync());
}
function code(id: string) {
  return { id, outcome: 'created', invitation_id: 'i', code: `CODE-${id}` };
}
function codes(...ids: Array<string>) {
  return { type: 'success', data: { codes: ids.map(code), contestants: ids.map(row), projectName: 'Example' } };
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
    mocks.runCommand.mockResolvedValue({ type: 'success', data: { ids: ['a', 'b', 'c'] } });
    const selectAll = byTestId('admin-contestants-bulk-all')!;
    selectAll.focus();
    await press('admin-contestants-bulk-all');
    await vi.waitFor(() => expect(count()).toContain('"count":3'));
    expect(mocks.runCommand).toHaveBeenCalledWith('findContestants', { query: '?q=a' });
    expect(selectAll.isConnected).toBe(true);
    expect(selectAll.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(selectAll);
    expect(state.rows.map(({ id }) => id)).toEqual(['a', 'b']);
    state.rows = ['a'].map(row);
    flushSync();
    expect(count()).toContain('"count":1');
  });

  it('takes too many to list for a mail alone', async () => {
    render([], { total: 9000 });
    mocks.runCommand.mockResolvedValue({ type: 'failure', data: { reason: 'too-many' } });
    await press('admin-contestants-bulk-all');
    await vi.waitFor(() => expect(count()).toContain('tooMany{"count":9000}'));
    expect(byTestId('admin-contestants-bulk-codes')!.getAttribute('aria-disabled')).toBe('true');
    mocks.runCommand.mockResolvedValue({ type: 'success', data: { id: 'm' } });
    await press('admin-contestants-bulk-mail');
    expect(mocks.runCommand).toHaveBeenLastCalledWith('createMailing', { recipients: { query: '?q=a' } });
    await vi.waitFor(() => expect(mocks.goto).toHaveBeenCalledWith('/mailings/m'));
  });

  it('keeps the clear button in place once it has cleared', async () => {
    render(['a']);
    const clear = byTestId('admin-contestants-bulk-clear')!;
    clear.focus();
    await press('admin-contestants-bulk-clear');
    expect(count()).toContain('"count":0');
    expect(clear.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(clear);
  });

  it('says that the caller is not allowed when the session or the access has ended', async () => {
    render(['a'], { total: 3 });
    mocks.runCommand.mockResolvedValue({ type: 'failure', status: 403, data: { type: 'error' } });
    for (const action of ['all', 'mail']) {
      await press(`admin-contestants-bulk-${action}`);
      await vi.waitFor(() => expect(count()).toBe('adminApp.contestants.refusals.forbidden'));
    }
  });

  it('can be written a mail in a project that allows no way of registering', async () => {
    render(['a', 'b'], { modes: [] });
    mocks.runCommand.mockResolvedValue({ type: 'success', data: { id: 'm' } });
    await press('admin-contestants-bulk-mail');
    expect(mocks.runCommand).toHaveBeenCalledWith('createMailing', {
      recipients: { entityType: 'candidate', ids: ['a', 'b'] }
    });
  });
});

describe('the registration codes', () => {
  it('are made some at a time and downloaded in one file with who each is for', async () => {
    const { onDone } = render(['a', 'b', 'c']);
    await press('admin-contestants-bulk-codes');
    await expectNoAxeViolations(document.body);
    mocks.runCommand.mockResolvedValueOnce(codes('a', 'b')).mockResolvedValueOnce({
      type: 'success',
      data: {
        codes: [{ id: 'c', outcome: 'account', invitation_id: null, code: null }],
        contestants: ['c'].map(row),
        projectName: 'Example'
      }
    });
    await press('admin-codes-confirm');
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(mocks.runCommand.mock.calls.map(([, { ids }]) => ids)).toEqual([['a', 'b'], ['c']]);
    expect(mocks.writeXlsxBlob).toHaveBeenCalledOnce();
    expect(mocks.writeXlsxBlob.mock.calls[0][1]).toEqual([
      ['A L', 'x-a', 'CODE-a'],
      ['B L', 'x-b', 'CODE-b']
    ]);
    expect(onDone.mock.calls[0][0]).toContain('codes.left{"count":1}');
    expect(mocks.track.mock.calls).toEqual([
      ['adminContestants_codesCreated', { entityType: 'candidate', created: 2 }]
    ]);
  });

  it('are kept after a failure on the way, and the next press goes on with the rest', async () => {
    const { onDone } = render(['a', 'b', 'c']);
    await press('admin-contestants-bulk-codes');
    mocks.runCommand.mockResolvedValueOnce(codes('a', 'b')).mockResolvedValueOnce(UNANSWERED);
    await press('admin-codes-confirm');
    await vi.waitFor(() => expect(mocks.downloadBlob).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(document.body.textContent).toContain('codes.stopped{"done":2,"total":3}'));
    expect(onDone).not.toHaveBeenCalled();
    expect(mocks.track).not.toHaveBeenCalled();
    mocks.runCommand.mockResolvedValueOnce(codes('c'));
    await press('admin-codes-confirm');
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(mocks.runCommand).toHaveBeenLastCalledWith('createCodes', expect.objectContaining({ ids: ['c'] }));
    expect(mocks.writeXlsxBlob.mock.calls[1][1]).toHaveLength(3);
  });

  it('go on with the rest after a stopped run was closed and opened again, and start over for others', async () => {
    const { state } = render(['a', 'b', 'c']);
    await press('admin-contestants-bulk-codes');
    mocks.runCommand.mockResolvedValueOnce(codes('a', 'b')).mockResolvedValueOnce(UNANSWERED);
    await press('admin-codes-confirm');
    const dialog = byTestId('admin-codes-dialog')!;
    await vi.waitFor(() => expect(dialog.textContent).toContain('codes.stopped'));
    await cancel(dialog);
    await press('admin-contestants-bulk-codes');
    expect(byTestId('admin-codes-progress')!.textContent).toContain('"done":2,"total":3');
    mocks.runCommand.mockResolvedValueOnce(UNANSWERED);
    await press('admin-codes-confirm');
    await vi.waitFor(() => expect(dialog.textContent).toContain('codes.stopped'));
    expect(mocks.runCommand).toHaveBeenLastCalledWith('createCodes', expect.objectContaining({ ids: ['c'] }));

    await cancel(dialog);
    state.rows = ['a'].map(row);
    flushSync();
    await press('admin-contestants-bulk-codes');
    expect(byTestId('admin-codes-progress')!.textContent?.trim()).toBe('');
  });

  it('are kept when the file could not be made, and the next press makes it', async () => {
    const { onDone } = render(['a']);
    await press('admin-contestants-bulk-codes');
    mocks.runCommand.mockResolvedValueOnce(codes('a'));
    mocks.writeXlsxBlob.mockRejectedValueOnce(new Error('No memory'));
    await press('admin-codes-confirm');
    const dialog = byTestId('admin-codes-dialog')!;
    await vi.waitFor(() => expect(dialog.textContent).toContain('adminApp.entities.transfer.codes.failed'));
    expect(onDone).not.toHaveBeenCalled();
    await press('admin-codes-confirm');
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(mocks.runCommand).toHaveBeenCalledOnce();
    expect(mocks.downloadBlob).toHaveBeenCalledOnce();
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
    mocks.runCommand.mockResolvedValueOnce(audience(0));
    await press('admin-contestants-bulk-announce');
    await vi.waitFor(() => expect(byTestId('admin-announce-audience')!.textContent).toContain('"count":0'));
    expect(byTestId('admin-announce-confirm')!.getAttribute('aria-disabled')).toBe('true');
    await expectNoAxeViolations(document.body);
  });

  it('is started once and says how many addresses it is being sent to', async () => {
    const { onDone } = render(['a', 'b']);
    mocks.runCommand
      .mockResolvedValueOnce(audience(1))
      .mockResolvedValueOnce({ type: 'success', data: { recipients: 29 } });
    await press('admin-contestants-bulk-announce');
    await vi.waitFor(() => expect(byTestId('admin-announce-left')).not.toBeNull());
    await press('admin-announce-confirm');
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(onDone.mock.calls[0][0]).toBe('adminApp.invitations.announce.started{"count":29}');
    expect(mocks.track.mock.calls).toEqual([
      ['adminMailing_started', { kind: 'announcement', entityType: 'candidate', recipients: 29 }]
    ]);
    expect(mocks.runCommand.mock.calls.filter(([name]) => name === 'announceInvitations')).toHaveLength(1);
  });

  it('stays open with the reason of a refusal, and the next press asks under the same request', async () => {
    const { onDone } = render(['a', 'b']);
    mocks.runCommand
      .mockResolvedValueOnce(audience(1))
      .mockResolvedValueOnce({ type: 'failure', status: 422, data: { reason: 'limit' } })
      .mockResolvedValueOnce({ type: 'failure', status: 422, data: { reason: 'changed' } })
      .mockResolvedValueOnce(UNANSWERED)
      .mockResolvedValueOnce({ type: 'success', data: { recipients: 1 } });
    await press('admin-contestants-bulk-announce');
    await vi.waitFor(() => expect(byTestId('admin-announce-left')).not.toBeNull());
    await press('admin-announce-confirm');
    const dialog = byTestId('admin-announce-dialog')!;
    await vi.waitFor(() => expect(dialog.textContent).toContain('adminApp.mailings.refusals.limit'));
    expect(onDone).not.toHaveBeenCalled();
    expect(mocks.track).not.toHaveBeenCalled();
    await expectNoAxeViolations(document.body);
    await press('admin-announce-confirm');
    await vi.waitFor(() => expect(dialog.textContent).toContain('adminApp.mailings.refusals.changed'));
    await press('admin-announce-confirm');
    await vi.waitFor(() => expect(dialog.textContent).toContain('adminApp.contestants.refusals.failure'));
    await press('admin-announce-confirm');
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    const asked = mocks.runCommand.mock.calls.filter(([name]) => name === 'announceInvitations');
    expect(asked).toHaveLength(4);
    expect(new Set(asked.map(([, { requestId }]) => requestId)).size).toBe(1);
  });

  it('asks under the same request after a failed one was closed and opened again', async () => {
    render(['a', 'b']);
    mocks.runCommand
      .mockResolvedValueOnce(audience(1))
      .mockResolvedValueOnce(UNANSWERED)
      .mockResolvedValueOnce(audience(1))
      .mockResolvedValueOnce({ type: 'success', data: { recipients: 1 } });
    const dialog = byTestId('admin-announce-dialog')!;
    for (const answered of [2, 4]) {
      await press('admin-contestants-bulk-announce');
      await vi.waitFor(() => expect(byTestId('admin-announce-left')).not.toBeNull());
      await press('admin-announce-confirm');
      await vi.waitFor(() => expect(mocks.runCommand).toHaveBeenCalledTimes(answered));
      if (answered === 2) {
        await vi.waitFor(() => expect(dialog.textContent).toContain('adminApp.contestants.refusals.failure'));
        await cancel(dialog);
      }
    }
    const asked = mocks.runCommand.mock.calls.filter(([name]) => name === 'announceInvitations');
    expect(new Set(asked.map(([, { requestId }]) => requestId)).size).toBe(1);
  });

  it('says that the caller is not allowed to count the addresses', async () => {
    render(['a']);
    mocks.runCommand.mockResolvedValueOnce({ type: 'failure', status: 403, data: { type: 'error' } });
    await press('admin-contestants-bulk-announce');
    await vi.waitFor(() =>
      expect(byTestId('admin-announce-dialog')!.textContent).toContain('adminApp.contestants.refusals.forbidden')
    );
  });
});
