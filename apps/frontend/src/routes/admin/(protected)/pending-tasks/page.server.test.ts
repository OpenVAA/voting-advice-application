/**
 * The pending-tasks load: admission, the parsed query passed to the writer, a failed read, `mayResolve` from the database's answer, the nomination rows and the name changes each by its own flag, and the parent lists read only for a user who may resolve nominations. The `apply` action: the admin gate before the form is read, the bounds of the posted actions, the writer's refusals and the outcome mail after a call that recorded notices. The `uploadPartyImage` action: the admin gate before the form is read, the checks of the id, the version and the file, and the upload to the organization named.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PendingTasksPage } from '@openvaa/app-shared';

const mocks = vi.hoisted(() => {
  const listPendingTasks = vi.fn();
  const listParentEntities = vi.fn();
  const nominationActions = vi.fn();
  const notifyOutcome = vi.fn();
  const uploadEntityImage = vi.fn();
  const requireAdminAction = vi.fn();
  return {
    listPendingTasks,
    listParentEntities,
    nominationActions,
    notifyOutcome,
    uploadEntityImage,
    requireAdminAction,
    createAdminWriter: vi.fn(() => ({
      listPendingTasks,
      listParentEntities,
      nominationActions,
      notifyOutcome,
      uploadEntityImage
    }))
  };
});

vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: mocks.createAdminWriter }));
vi.mock('#lib/server/admin/requireAdminAction.ts', () => ({ requireAdminAction: mocks.requireAdminAction }));

const { actions, load } = await import('./+page.server');

const ELECTION = '11111111-1111-4111-8111-111111111111';

const PAGE: PendingTasksPage = {
  rows: [],
  total: 0,
  may_resolve_nominations: true,
  may_resolve_names: true,
  default_locale: 'en',
  elections: []
};

/** Run the load for a search string with the given admission. */
function run(search: string, admitted: boolean) {
  const event = {
    fetch,
    locals: {},
    parent: async () => ({ admitted }),
    url: new URL(`http://localhost/admin/pending-tasks${search}`)
  };
  return load(event as unknown as Parameters<typeof load>[0]);
}

const PARTIES = [{ id: 'p1', name: { en: 'Party' } }];
const ALLIANCES = [{ id: 'a1', name: null }];

beforeEach(() => {
  mocks.listPendingTasks.mockReset();
  mocks.listParentEntities.mockReset();
  mocks.nominationActions.mockReset();
  mocks.notifyOutcome.mockReset();
  mocks.uploadEntityImage.mockReset();
  mocks.requireAdminAction.mockReset();
  mocks.createAdminWriter.mockClear();
  mocks.listParentEntities.mockImplementation(async (kind: string) => ({
    type: 'success',
    entities: kind === 'organization' ? PARTIES : ALLIANCES
  }));
});

describe('the pending-tasks load', () => {
  it('answers a user the layout does not admit with no page and makes no call', async () => {
    expect(await run('?kind=provisional', false)).toEqual({
      query: { kind: 'provisional', page: 1 },
      page: null,
      mayResolve: { nominations: false, names: false },
      parents: null,
      error: false
    });
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
  });

  it('passes the parsed query to the writer and answers the page with its rights', async () => {
    mocks.listPendingTasks.mockResolvedValue({ type: 'success', page: { ...PAGE, may_resolve_nominations: false } });
    const data = await run(`?kind=name-change&election=${ELECTION}&q=Uusi&page=2`, true);
    expect(mocks.listPendingTasks).toHaveBeenCalledWith({
      kind: 'name-change',
      electionId: ELECTION,
      search: 'Uusi',
      page: 2
    });
    expect(data).toEqual({
      query: { kind: 'name-change', election: ELECTION, q: 'Uusi', page: 2 },
      page: { ...PAGE, may_resolve_nominations: false },
      mayResolve: { nominations: false, names: true },
      parents: null,
      error: false
    });
    expect(mocks.listParentEntities).not.toHaveBeenCalled();
  });

  it('answers both rights when the database does, with the parties and alliances to link or merge to', async () => {
    mocks.listPendingTasks.mockResolvedValue({ type: 'success', page: PAGE });
    const data = await run('', true);
    expect(data.mayResolve).toEqual({ nominations: true, names: true });
    expect(data.parents).toEqual({ organization: PARTIES, alliance: ALLIANCES });
  });

  it('reads no parent lists for a user who may decide names but not resolve nominations', async () => {
    mocks.listPendingTasks.mockResolvedValue({ type: 'success', page: { ...PAGE, may_resolve_nominations: false } });
    const data = await run('', true);
    expect(data.mayResolve).toEqual({ nominations: false, names: true });
    expect(data.parents).toBeNull();
    expect(mocks.listParentEntities).not.toHaveBeenCalled();
  });

  it('answers no parent lists when either could not be read, and the page still', async () => {
    mocks.listPendingTasks.mockResolvedValue({ type: 'success', page: PAGE });
    mocks.listParentEntities.mockResolvedValueOnce({ type: 'success', entities: PARTIES });
    mocks.listParentEntities.mockResolvedValueOnce({ type: 'failure' });
    const data = await run('', true);
    expect(data.page).toEqual(PAGE);
    expect(data.parents).toBeNull();
  });

  it('never lets an unknown or hostile parameter reach the writer', async () => {
    mocks.listPendingTasks.mockResolvedValue({ type: 'success', page: PAGE });
    await run('?kind=bogus&election=x&page=-1&limit=1000&offset=9&p_project_id=other', true);
    expect(mocks.listPendingTasks).toHaveBeenCalledWith({ page: 1 });
  });

  it('answers a failed read with no page and error', async () => {
    mocks.listPendingTasks.mockResolvedValue({ type: 'failure' });
    expect(await run('', true)).toEqual({
      query: { page: 1 },
      page: null,
      mayResolve: { nominations: false, names: false },
      parents: null,
      error: true
    });
  });
});

const CONFIRM = {
  action: 'confirm',
  id: '22222222-2222-4222-8222-222222222222',
  version: '2026-12-04T10:00:00.123456+00:00'
};
const BATCH = '33333333-3333-4333-8333-333333333333';

/** Post the `apply` action with the given `actions` field, recording when the form is read. */
async function apply(field: string | null, order: Array<string> = []) {
  const form = new FormData();
  if (field !== null) form.set('actions', field);
  const event = {
    fetch,
    locals: {},
    request: {
      formData: async () => {
        order.push('formData');
        return form;
      }
    }
  };
  return actions.apply(event as unknown as Parameters<typeof actions.apply>[0]);
}

describe('the apply action', () => {
  beforeEach(() => {
    mocks.requireAdminAction.mockResolvedValue(undefined);
  });

  it('runs the admin gate before the form is read, and answers its refusal without reading it', async () => {
    const order: Array<string> = [];
    const denial = { status: 403, data: { type: 'error', error: 'Administrator access required' } };
    mocks.requireAdminAction.mockImplementation(async () => {
      order.push('gate');
      return denial;
    });
    expect(await apply(JSON.stringify([CONFIRM]), order)).toBe(denial);
    expect(order).toEqual(['gate']);
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
  });

  it.each([
    ['a missing field', null],
    ['text that is not JSON', '[{'],
    ['no actions', '[]'],
    ['an object instead of a list', JSON.stringify(CONFIRM)],
    ['an action of an unknown kind', JSON.stringify([{ ...CONFIRM, action: 'erase' }])],
    ['an action with a key it does not take', JSON.stringify([{ ...CONFIRM, project_id: 'other' }])],
    ['more than 1000 actions', JSON.stringify(Array.from({ length: 1001 }, () => CONFIRM))],
    [
      'a reason over 1000 characters',
      JSON.stringify([{ action: 'delete', id: CONFIRM.id, version: CONFIRM.version, reason: 'x'.repeat(1001) }])
    ]
  ])('answers 400 for %s and makes no call', async (_, field) => {
    const result = await apply(field);
    expect(result).toMatchObject({ status: 400, data: { type: 'error' } });
    expect(mocks.nominationActions).not.toHaveBeenCalled();
  });

  it('answers 403 when the writer is refused', async () => {
    mocks.nominationActions.mockResolvedValue({ type: 'forbidden' });
    expect(await apply(JSON.stringify([CONFIRM]))).toMatchObject({ status: 403, data: { type: 'error' } });
    expect(mocks.notifyOutcome).not.toHaveBeenCalled();
  });

  it('answers 400 for an argument the database refuses and 500 for a failure', async () => {
    mocks.nominationActions.mockResolvedValueOnce({ type: 'invalid' });
    expect(await apply(JSON.stringify([CONFIRM]))).toMatchObject({ status: 400 });
    mocks.nominationActions.mockResolvedValueOnce({ type: 'failure' });
    expect(await apply(JSON.stringify([CONFIRM]))).toMatchObject({ status: 500 });
  });

  it('applies the actions as posted and answers done without mailing when no notice was recorded', async () => {
    const results = [{ index: 0, outcome: 'done' }];
    mocks.nominationActions.mockResolvedValue({ type: 'success', batchId: null, results });
    expect(await apply(JSON.stringify([CONFIRM]))).toEqual({ type: 'done', results, noticeFailed: false });
    expect(mocks.nominationActions).toHaveBeenCalledWith([CONFIRM]);
    expect(mocks.notifyOutcome).not.toHaveBeenCalled();
  });

  it('mails the batch once after a call that recorded notices', async () => {
    const results = [{ index: 0, outcome: 'done' }];
    mocks.nominationActions.mockResolvedValue({ type: 'success', batchId: BATCH, results });
    mocks.notifyOutcome.mockResolvedValue({ type: 'success', mailed: 1, failed: 0 });
    expect(await apply(JSON.stringify([CONFIRM]))).toEqual({ type: 'done', results, noticeFailed: false });
    expect(mocks.notifyOutcome).toHaveBeenCalledTimes(1);
    expect(mocks.notifyOutcome).toHaveBeenCalledWith(BATCH);
  });

  it.each([
    ['the mail call failed', { type: 'failure' }],
    ['a mail was not accepted', { type: 'success', mailed: 1, failed: 1 }]
  ])('answers done with noticeFailed when %s, and the resolution stands', async (_, notify) => {
    const results = [{ index: 0, outcome: 'done' }];
    mocks.nominationActions.mockResolvedValue({ type: 'success', batchId: BATCH, results });
    mocks.notifyOutcome.mockResolvedValue(notify);
    expect(await apply(JSON.stringify([CONFIRM]))).toEqual({ type: 'done', results, noticeFailed: true });
  });

  it('answers done with noticeFailed when the mail call throws', async () => {
    const results = [{ index: 0, outcome: 'done' }];
    mocks.nominationActions.mockResolvedValue({ type: 'success', batchId: BATCH, results });
    mocks.notifyOutcome.mockRejectedValue(new Error('network'));
    expect(await apply(JSON.stringify([CONFIRM]))).toEqual({ type: 'done', results, noticeFailed: true });
  });
});

const PARTY = '44444444-4444-4444-8444-444444444444';
const PARTY_VERSION = '2026-12-05T08:00:00.123456+00:00';

function logo(type = 'image/png', size = 4): File {
  return new File([new Uint8Array(size)], 'logo.png', { type });
}

/** Post the `uploadPartyImage` action with the given fields, recording when the form is read. */
async function upload(fields: Record<string, string | File>, order: Array<string> = []) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const event = {
    fetch,
    locals: {},
    request: {
      formData: async () => {
        order.push('formData');
        return form;
      }
    }
  };
  return actions.uploadPartyImage(event as unknown as Parameters<typeof actions.uploadPartyImage>[0]);
}

describe('the uploadPartyImage action', () => {
  beforeEach(() => {
    mocks.requireAdminAction.mockResolvedValue(undefined);
  });

  it('runs the admin gate before the form is read, and answers its refusal without reading it', async () => {
    const order: Array<string> = [];
    const denial = { status: 403, data: { type: 'error', error: 'Administrator access required' } };
    mocks.requireAdminAction.mockImplementation(async () => {
      order.push('gate');
      return denial;
    });
    expect(await upload({ id: PARTY, expectedVersion: PARTY_VERSION, image: logo() }, order)).toBe(denial);
    expect(order).toEqual(['gate']);
    expect(mocks.uploadEntityImage).not.toHaveBeenCalled();
  });

  it.each([
    ['no id', { expectedVersion: PARTY_VERSION, image: logo() }],
    ['an id that is not a uuid', { id: 'org-1', expectedVersion: PARTY_VERSION, image: logo() }],
    ['no version', { id: PARTY, image: logo() }],
    ['a blank version', { id: PARTY, expectedVersion: ' ', image: logo() }],
    ['no file', { id: PARTY, expectedVersion: PARTY_VERSION }],
    ['a file that is not an image', { id: PARTY, expectedVersion: PARTY_VERSION, image: logo('text/html') }],
    ['an empty file', { id: PARTY, expectedVersion: PARTY_VERSION, image: logo('image/png', 0) }],
    ['a text instead of a file', { id: PARTY, expectedVersion: PARTY_VERSION, image: 'logo.png' }]
  ])('answers 400 for %s and makes no call', async (_, fields) => {
    expect(await upload(fields)).toMatchObject({ status: 400, data: { type: 'error' } });
    expect(mocks.uploadEntityImage).not.toHaveBeenCalled();
  });

  it('uploads the logo to the organization named, at the version posted, and answers saved', async () => {
    const image = logo();
    mocks.uploadEntityImage.mockResolvedValue({ type: 'saved', version: 'v2', changed: ['image'] });
    expect(await upload({ id: PARTY, expectedVersion: PARTY_VERSION, image })).toEqual({
      type: 'saved',
      version: 'v2'
    });
    expect(mocks.uploadEntityImage).toHaveBeenCalledTimes(1);
    const [type, id, file, version] = mocks.uploadEntityImage.mock.calls[0];
    expect([type, id, version]).toEqual(['organization', PARTY, PARTY_VERSION]);
    expect(file).toBeInstanceOf(File);
    expect((file as File).name).toBe('logo.png');
  });

  it.each([
    ['changed', 409],
    ['forbidden', 403],
    ['failure', 500]
  ])('answers %s from the writer with %i', async (outcome, status) => {
    mocks.uploadEntityImage.mockResolvedValue({ type: outcome });
    expect(await upload({ id: PARTY, expectedVersion: PARTY_VERSION, image: logo() })).toMatchObject({
      status,
      data: { type: 'error' }
    });
  });
});
