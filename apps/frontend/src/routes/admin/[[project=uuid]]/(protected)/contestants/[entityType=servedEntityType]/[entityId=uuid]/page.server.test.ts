/**
 * The contestant page's nominations: the load's panel and `mayConfirm`, and the three nomination actions; and the fields save's named refusal of an empty required name. Each action runs the admin gate before the form is read, refuses malformed input with 400 before any write, sends the posted versions as received, and answers `done`, `partial`, `changed` (409, with the nominations read again) or a refusal.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const getContestantEntity = vi.fn();
  const getContestantAccount = vi.fn();
  const getNominationPanel = vi.fn();
  const callerMayOnProject = vi.fn();
  const listCollectionRows = vi.fn();
  const createCodes = vi.fn();
  const nominationActions = vi.fn();
  const notifyOutcome = vi.fn();
  const requireAdminIdentity = vi.fn();
  const updateEntity = vi.fn();
  const getPrimaryHost = vi.fn();
  const getVoterVisibility = vi.fn();
  return {
    getContestantEntity,
    getContestantAccount,
    getNominationPanel,
    callerMayOnProject,
    listCollectionRows,
    createCodes,
    nominationActions,
    notifyOutcome,
    requireAdminIdentity,
    updateEntity,
    getPrimaryHost,
    getVoterVisibility,
    createAdminWriter: vi.fn(() => ({
      getContestantEntity,
      getContestantAccount,
      getNominationPanel,
      callerMayOnProject,
      listCollectionRows,
      createCodes,
      nominationActions,
      notifyOutcome,
      updateEntity,
      getPrimaryHost,
      getVoterVisibility
    }))
  };
});

/** The deployment's project resolution, `single` unless a case sets host mode. */
const { resolution } = vi.hoisted(() => ({ resolution: { current: { mode: 'single' } as unknown } }));
vi.mock('#lib/server/project/resolution.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  projectResolution: () => resolution.current
}));
vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: mocks.createAdminWriter }));
vi.mock('#lib/server/admin/requireAdminIdentity.ts', () => ({ requireAdminIdentity: mocks.requireAdminIdentity }));

const { actions, load } = await import('./+page.server');
const { t } = await import('#lib/i18n/index.ts');
const { inProject } = await import('#lib/server/i18n/requestScope.testUtils.ts');

const ENTITY_ID = '11111111-1111-4111-8111-111111111111';
const NOMINATION = '22222222-2222-4222-8222-222222222222';
const OTHER_NOMINATION = '33333333-3333-4333-8333-333333333333';
const VERSION = '2026-12-05T10:00:00.123456+00:00';
const OTHER_VERSION = '2026-12-05T10:01:00.654321+00:00';
const BATCH = '44444444-4444-4444-8444-444444444444';

const ENTITY = { entityType: 'candidate', id: ENTITY_ID, version: VERSION };
const SUMMARY = { accounts: [], invitations: [], history: [] };
const PANEL = [{ id: NOMINATION, updated_at: VERSION, confirmed: false }];
const REREAD = [{ id: NOMINATION, updated_at: OTHER_VERSION, confirmed: true }];

const params = { entityType: 'candidate', entityId: ENTITY_ID };

function runLoad(admitted = true) {
  const event = {
    fetch,
    locals: {},
    params,
    parent: async () => ({ admitted }),
    url: new URL('https://admin.zone.example/admin'),
    untrack: <TValue>(fn: () => TValue) => fn()
  };
  return load(event as unknown as Parameters<typeof load>[0]);
}

type ActionName =
  'setNominationConfirmed' | 'saveNominationSymbol' | 'confirmAllNominations' | 'saveFields' | 'createCode';

/** Post one of the actions with the given fields, recording when the form is read. */
async function post(
  name: ActionName,
  fields: Record<string, string>,
  order: Array<string> = [],
  eventParams: Record<string, string> = params
) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const event = {
    fetch,
    locals: {},
    params: eventParams,
    request: {
      formData: async () => {
        order.push('formData');
        return form;
      }
    }
  };
  return actions[name](event as unknown as Parameters<(typeof actions)[ActionName]>[0]);
}

const VISIBILITY = { open: true, nomination: 'shown' };

beforeEach(() => {
  for (const mock of [
    mocks.getContestantEntity,
    mocks.getContestantAccount,
    mocks.getNominationPanel,
    mocks.getVoterVisibility,
    mocks.callerMayOnProject,
    mocks.listCollectionRows,
    mocks.createCodes,
    mocks.nominationActions,
    mocks.notifyOutcome,
    mocks.requireAdminIdentity,
    mocks.updateEntity,
    mocks.getPrimaryHost
  ])
    mock.mockReset();
  resolution.current = { mode: 'single' };
  mocks.createAdminWriter.mockClear();
  mocks.getContestantEntity.mockResolvedValue({ type: 'success', entity: ENTITY });
  mocks.getContestantAccount.mockResolvedValue({ type: 'success', summary: SUMMARY });
  mocks.getNominationPanel.mockResolvedValue({ type: 'success', nominations: PANEL });
  mocks.getVoterVisibility.mockResolvedValue({ type: 'success', visibility: VISIBILITY });
  mocks.callerMayOnProject.mockResolvedValue(true);
  mocks.listCollectionRows.mockResolvedValue({ type: 'success', rows: [] });
  mocks.requireAdminIdentity.mockResolvedValue({ outcome: 'allowed' });
});

describe('the contestant page load', () => {
  it('answers the contestant, the nominations and mayConfirm from the database', async () => {
    const data = await runLoad();
    expect(Object.keys(data).sort()).toEqual([
      'choices',
      'contestant',
      'contestantAppOrigin',
      'mayConfirm',
      'mayEdit',
      'nominations',
      'visibility'
    ]);
    expect(data).toMatchObject({
      nominations: PANEL,
      choices: { elections: [], constituencies: {}, parents: [] },
      mayEdit: true,
      mayConfirm: true,
      contestantAppOrigin: '',
      visibility: VISIBILITY
    });
    expect(mocks.getVoterVisibility).toHaveBeenCalledWith('candidates', ENTITY_ID);
    expect(mocks.getPrimaryHost, 'one host serves both apps').not.toHaveBeenCalled();
    expect(mocks.getContestantAccount).toHaveBeenCalledWith('candidate', ENTITY_ID);
    expect(mocks.getNominationPanel).toHaveBeenCalledWith('candidate', ENTITY_ID);
    expect(mocks.callerMayOnProject).toHaveBeenCalledWith('nomination.confirm');
  });

  it.each([
    ["the project host's origin", { type: 'success', host: 't1.zone.example' }, 'https://t1.zone.example'],
    ['null for a project with no host', { type: 'success', host: null }, null],
    ['null for a failed read', { type: 'failure' }, null]
  ])('answers %s in host mode', async (_, read, expected) => {
    resolution.current = { mode: 'host', deploymentHosts: new Set(['admin.zone.example']) };
    mocks.getPrimaryHost.mockResolvedValue(read);
    expect(await runLoad()).toMatchObject({ contestantAppOrigin: expected });
  });

  it('answers mayConfirm false for a project editor without nomination.confirm', async () => {
    mocks.callerMayOnProject.mockResolvedValue(false);
    expect(await runLoad()).toMatchObject({ nominations: PANEL, mayConfirm: false });
  });

  it.each([['failure'], ['not-found']])(
    'answers null nominations when the panel read is %s, and the page still renders',
    async (type) => {
      mocks.getNominationPanel.mockResolvedValue({ type });
      const data = await runLoad();
      expect(data).toMatchObject({ contestant: { type: 'candidate', entity: ENTITY }, nominations: null });
    }
  );

  it.each([
    ['the entity', () => mocks.getContestantEntity.mockResolvedValue({ type: 'not-found' })],
    ['the account', () => mocks.getContestantAccount.mockResolvedValue({ type: 'refused', reason: 'not-found' })]
  ])('answers 404 with the catalogue message when %s is not found', async (_, notFound) => {
    notFound();
    await expect(runLoad()).rejects.toMatchObject({ status: 404, body: { message: t('error.404') } });
  });

  it('makes no call for a user the layout does not admit', async () => {
    expect(await runLoad(false)).toEqual({ contestant: null });
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
  });
});

describe('a new registration code', () => {
  it('is told in the answer, beside those there are', async () => {
    mocks.createCodes.mockResolvedValue({
      type: 'success',
      codes: [{ id: ENTITY_ID, outcome: 'created', code: 'ABCD-EFGH' }]
    });
    expect(await post('createCode', {})).toEqual({ type: 'done', notice: 'codeCreated', code: 'ABCD-EFGH' });
    expect(mocks.createCodes).toHaveBeenCalledWith('candidate', [ENTITY_ID], 'add');
  });

  it('is refused by name where the project does not take codes', async () => {
    mocks.createCodes.mockResolvedValue({ type: 'mode' });
    expect(await post('createCode', {})).toMatchObject({ status: 422, data: { type: 'refused', reason: 'mode' } });
  });
});

describe('the fields save', () => {
  const CANDIDATE = {
    entityType: 'candidate',
    id: ENTITY_ID,
    version: VERSION,
    firstName: 'Anna',
    lastName: 'Aalto',
    shortName: null
  };
  const ORGANIZATION = {
    entityType: 'organization',
    id: ENTITY_ID,
    version: VERSION,
    name: { en: 'Party' },
    shortName: null
  };
  const NAME_MISSING = { status: 422, data: { type: 'refused', reason: 'name-missing' } };

  it.each([
    ['a blank first name', { first_name: '  ', last_name: 'Aalto' }],
    ['a blank last name', { first_name: 'Anna', last_name: '' }]
  ])("refuses a candidate's %s as name-missing and makes no write", async (_, names) => {
    mocks.getContestantEntity.mockResolvedValue({ type: 'success', entity: CANDIDATE });
    expect(await post('saveFields', { expectedVersion: VERSION, ...names })).toMatchObject(NAME_MISSING);
    expect(mocks.updateEntity).not.toHaveBeenCalled();
  });

  it("answers 400 for a candidate's absent name, which is malformed rather than empty", async () => {
    mocks.getContestantEntity.mockResolvedValue({ type: 'success', entity: CANDIDATE });
    expect(await post('saveFields', { expectedVersion: VERSION, first_name: 'Anna' })).toMatchObject({
      status: 400,
      data: { type: 'error' }
    });
  });

  it("refuses an organization's name left with no text in any locale as name-missing and makes no write", async () => {
    mocks.getContestantEntity.mockResolvedValue({ type: 'success', entity: ORGANIZATION });
    const answer = await post('saveFields', { expectedVersion: VERSION, 'name.en': ' ' }, [], {
      entityType: 'organization',
      entityId: ENTITY_ID
    });
    expect(answer).toMatchObject(NAME_MISSING);
    expect(mocks.updateEntity).not.toHaveBeenCalled();
  });

  describe("in the requesting project's locales", () => {
    const STORED = { ...ORGANIZATION, name: { fi: 'Puolue', en: 'Party', sv: 'S' } };
    const POSTED = { expectedVersion: VERSION, 'name.fi': 'Uusi', 'name.en': 'New', 'name.sv': 'Ny' };
    const organization = { entityType: 'organization', entityId: ENTITY_ID };

    beforeEach(() => {
      mocks.getContestantEntity.mockResolvedValue({ type: 'success', entity: STORED });
      mocks.updateEntity.mockResolvedValue({ type: 'failure' });
    });

    it("reads only the offered locales' fields and keeps a stored name outside them", async () => {
      await inProject('fi', ['fi', 'en'], () => post('saveFields', POSTED, [], organization));
      const [[, , changes]] = mocks.updateEntity.mock.calls;
      expect(changes.name).toEqual({ fi: 'Uusi', en: 'New', sv: 'S' });
    });

    it("reads every pool locale's field when the project offers the whole pool", async () => {
      await inProject('en', null, () => post('saveFields', POSTED, [], organization));
      const [[, , changes]] = mocks.updateEntity.mock.calls;
      expect(changes.name).toEqual({ fi: 'Uusi', en: 'New', sv: 'Ny' });
    });

    it('reads each request in its own scope', async () => {
      await Promise.all([
        inProject('fi', ['fi', 'en'], () => post('saveFields', POSTED, [], organization)),
        inProject('sv', ['sv'], () => post('saveFields', POSTED, [], organization))
      ]);
      const names = mocks.updateEntity.mock.calls.map(([, , changes]) => changes.name);
      expect(names).toEqual(
        expect.arrayContaining([
          { fi: 'Uusi', en: 'New', sv: 'S' },
          { fi: 'Puolue', en: 'Party', sv: 'Ny' }
        ])
      );
    });
  });
});

describe('the nomination actions', () => {
  it.each<[ActionName, Record<string, string>]>([
    ['setNominationConfirmed', { nominationId: NOMINATION, version: VERSION, confirmed: 'true' }],
    ['saveNominationSymbol', { nominationId: NOMINATION, version: VERSION, symbol: '12' }],
    ['confirmAllNominations', { nominations: JSON.stringify([{ id: NOMINATION, version: VERSION }]) }]
  ])(
    '%s runs the admin gate before the form is read, and answers its refusal without reading it',
    async (name, fields) => {
      const order: Array<string> = [];
      const denial = { status: 403, data: { type: 'error', error: 'Administrator access required' } };
      mocks.requireAdminIdentity.mockImplementation(async () => {
        order.push('gate');
        return { outcome: 'forbidden' };
      });
      expect(await post(name, fields, order)).toMatchObject(denial);
      expect(order).toEqual(['gate']);
      expect(mocks.createAdminWriter).not.toHaveBeenCalled();
    }
  );

  it.each<[string, ActionName, Record<string, string>]>([
    ['no nomination id', 'setNominationConfirmed', { version: VERSION, confirmed: 'true' }],
    [
      'a nomination id that is not a uuid',
      'setNominationConfirmed',
      { nominationId: 'x', version: VERSION, confirmed: 'true' }
    ],
    ['no version', 'setNominationConfirmed', { nominationId: NOMINATION, confirmed: 'true' }],
    ['a blank version', 'setNominationConfirmed', { nominationId: NOMINATION, version: ' ', confirmed: 'true' }],
    [
      'a confirmed that is not true or false',
      'setNominationConfirmed',
      { nominationId: NOMINATION, version: VERSION, confirmed: 'yes' }
    ],
    ['no symbol', 'saveNominationSymbol', { nominationId: NOMINATION, version: VERSION }],
    [
      'a symbol over 50 characters',
      'saveNominationSymbol',
      { nominationId: NOMINATION, version: VERSION, symbol: 'x'.repeat(51) }
    ],
    ['a symbol without a version', 'saveNominationSymbol', { nominationId: NOMINATION, symbol: '1' }],
    ['no nominations', 'confirmAllNominations', {}],
    ['nominations that are not JSON', 'confirmAllNominations', { nominations: '[{' }],
    ['an empty list', 'confirmAllNominations', { nominations: '[]' }],
    [
      'an object instead of a list',
      'confirmAllNominations',
      { nominations: JSON.stringify({ id: NOMINATION, version: VERSION }) }
    ],
    [
      'an entry with a key it does not take',
      'confirmAllNominations',
      { nominations: JSON.stringify([{ id: NOMINATION, version: VERSION, confirmed: false }]) }
    ],
    [
      'an entry whose id is not a uuid',
      'confirmAllNominations',
      { nominations: JSON.stringify([{ id: 'x', version: VERSION }]) }
    ],
    ['an entry without a version', 'confirmAllNominations', { nominations: JSON.stringify([{ id: NOMINATION }]) }],
    [
      'the same nomination twice',
      'confirmAllNominations',
      {
        nominations: JSON.stringify([
          { id: NOMINATION, version: VERSION },
          { id: NOMINATION, version: VERSION }
        ])
      }
    ],
    [
      'more than 1000 entries',
      'confirmAllNominations',
      {
        nominations: JSON.stringify(
          Array.from({ length: 1001 }, (_, i) => ({
            id: `${NOMINATION.slice(0, -4)}${String(i).padStart(4, '0')}`,
            version: VERSION
          }))
        )
      }
    ]
  ])('answers 400 for %s and makes no write', async (_, name, fields) => {
    expect(await post(name, fields)).toMatchObject({ status: 400, data: { type: 'error' } });
    expect(mocks.nominationActions).not.toHaveBeenCalled();
  });

  it('setNominationConfirmed sends one confirm with the version as received, and answers done with the nominations read again', async () => {
    mocks.nominationActions.mockResolvedValue({
      type: 'success',
      batchId: null,
      results: [{ index: 0, outcome: 'done' }]
    });
    mocks.getNominationPanel.mockResolvedValue({ type: 'success', nominations: REREAD });
    const answer = await post('setNominationConfirmed', {
      nominationId: NOMINATION,
      version: VERSION,
      confirmed: 'true'
    });
    expect(mocks.nominationActions).toHaveBeenCalledWith([{ action: 'confirm', id: NOMINATION, version: VERSION }]);
    expect(answer).toEqual({ type: 'done', notice: 'nominationConfirmed', nominations: REREAD });
    expect(mocks.notifyOutcome).not.toHaveBeenCalled();
  });

  it('confirms what the nominations are under too when asked', async () => {
    mocks.nominationActions.mockResolvedValue({ type: 'success', batchId: null, results: [] });
    const entry = { id: NOMINATION, version: VERSION };
    await post('setNominationConfirmed', {
      nominationId: NOMINATION,
      version: VERSION,
      confirmed: 'true',
      withParents: 'true'
    });
    await post('confirmAllNominations', { nominations: JSON.stringify([entry]), withParents: 'true' });
    const confirm = [{ action: 'confirm', ...entry, with_parents: true }];
    expect(mocks.nominationActions.mock.calls).toEqual([[confirm], [confirm]]);
  });

  it('setNominationConfirmed sends one unconfirm for confirmed=false', async () => {
    mocks.nominationActions.mockResolvedValue({
      type: 'success',
      batchId: null,
      results: [{ index: 0, outcome: 'done' }]
    });
    const answer = await post('setNominationConfirmed', {
      nominationId: NOMINATION,
      version: VERSION,
      confirmed: 'false'
    });
    expect(mocks.nominationActions).toHaveBeenCalledWith([{ action: 'unconfirm', id: NOMINATION, version: VERSION }]);
    expect(answer).toMatchObject({ type: 'done', notice: 'nominationUnconfirmed' });
  });

  it('saveNominationSymbol sends one symbol, trimmed, and a blank symbol as null', async () => {
    mocks.nominationActions.mockResolvedValue({
      type: 'success',
      batchId: null,
      results: [{ index: 0, outcome: 'done' }]
    });
    expect(
      await post('saveNominationSymbol', { nominationId: NOMINATION, version: VERSION, symbol: ' 12 ' })
    ).toMatchObject({
      type: 'done',
      notice: 'symbolSaved'
    });
    expect(mocks.nominationActions).toHaveBeenLastCalledWith([
      { action: 'symbol', id: NOMINATION, version: VERSION, symbol: '12' }
    ]);
    await post('saveNominationSymbol', { nominationId: NOMINATION, version: VERSION, symbol: '  ' });
    expect(mocks.nominationActions).toHaveBeenLastCalledWith([
      { action: 'symbol', id: NOMINATION, version: VERSION, symbol: null }
    ]);
  });

  it('answers a changed row with 409 and the nominations read again', async () => {
    mocks.nominationActions.mockResolvedValue({
      type: 'success',
      batchId: null,
      results: [{ index: 0, outcome: 'changed' }]
    });
    mocks.getNominationPanel.mockResolvedValue({ type: 'success', nominations: REREAD });
    const answer = await post('saveNominationSymbol', { nominationId: NOMINATION, version: VERSION, symbol: '7' });
    expect(answer).toMatchObject({ status: 409, data: { type: 'changed', nominations: REREAD } });
  });

  it('answers a refused row with 422 and its outcome', async () => {
    mocks.nominationActions.mockResolvedValue({
      type: 'success',
      batchId: null,
      results: [{ index: 0, outcome: 'failed' }]
    });
    const answer = await post('setNominationConfirmed', {
      nominationId: NOMINATION,
      version: VERSION,
      confirmed: 'true'
    });
    expect(answer).toMatchObject({
      status: 422,
      data: { type: 'nominationRefused', outcome: 'failed', nominations: PANEL }
    });
  });

  it('answers a row outcome of forbidden with 403', async () => {
    mocks.nominationActions.mockResolvedValue({
      type: 'success',
      batchId: null,
      results: [{ index: 0, outcome: 'forbidden' }]
    });
    const answer = await post('setNominationConfirmed', {
      nominationId: NOMINATION,
      version: VERSION,
      confirmed: 'true'
    });
    expect(answer).toMatchObject({ status: 403, data: { type: 'error' } });
  });

  it.each([
    ['forbidden', 403],
    ['invalid', 400],
    ['failure', 500]
  ])('answers a call the writer answers %s with %i', async (type, status) => {
    mocks.nominationActions.mockResolvedValue({ type });
    const answer = await post('setNominationConfirmed', {
      nominationId: NOMINATION,
      version: VERSION,
      confirmed: 'true'
    });
    expect(answer).toMatchObject({ status, data: { type: 'error' } });
  });

  it('answers done with null nominations when the read after a landed write fails', async () => {
    mocks.nominationActions.mockResolvedValue({
      type: 'success',
      batchId: null,
      results: [{ index: 0, outcome: 'done' }]
    });
    mocks.getNominationPanel.mockResolvedValue({ type: 'failure' });
    const answer = await post('setNominationConfirmed', {
      nominationId: NOMINATION,
      version: VERSION,
      confirmed: 'true'
    });
    expect(answer).toEqual({ type: 'done', notice: 'nominationConfirmed', nominations: null });
  });

  it('mails the batch when a call recorded notices', async () => {
    mocks.nominationActions.mockResolvedValue({
      type: 'success',
      batchId: BATCH,
      results: [{ index: 0, outcome: 'done' }]
    });
    mocks.notifyOutcome.mockResolvedValue({ type: 'success', mailed: 1, failed: 0 });
    await post('setNominationConfirmed', { nominationId: NOMINATION, version: VERSION, confirmed: 'true' });
    expect(mocks.notifyOutcome).toHaveBeenCalledWith(BATCH);
  });

  it('confirmAllNominations sends one confirm per entry with its version, and answers done when every one landed', async () => {
    const entries = [
      { id: NOMINATION, version: VERSION },
      { id: OTHER_NOMINATION, version: OTHER_VERSION }
    ];
    mocks.nominationActions.mockResolvedValue({
      type: 'success',
      batchId: null,
      results: [
        { index: 0, outcome: 'done' },
        { index: 1, outcome: 'done' }
      ]
    });
    mocks.getNominationPanel.mockResolvedValue({ type: 'success', nominations: REREAD });
    const answer = await post('confirmAllNominations', { nominations: JSON.stringify(entries) });
    expect(mocks.nominationActions).toHaveBeenCalledWith([
      { action: 'confirm', id: NOMINATION, version: VERSION },
      { action: 'confirm', id: OTHER_NOMINATION, version: OTHER_VERSION }
    ]);
    expect(answer).toEqual({ type: 'done', notice: 'nominationsConfirmed', nominations: REREAD });
  });

  it('confirmAllNominations answers partial with the results when only some landed', async () => {
    const results = [
      { index: 0, outcome: 'done' },
      { index: 1, outcome: 'changed' }
    ];
    mocks.nominationActions.mockResolvedValue({ type: 'success', batchId: null, results });
    mocks.getNominationPanel.mockResolvedValue({ type: 'success', nominations: REREAD });
    const answer = await post('confirmAllNominations', {
      nominations: JSON.stringify([
        { id: NOMINATION, version: VERSION },
        { id: OTHER_NOMINATION, version: OTHER_VERSION }
      ])
    });
    expect(answer).toEqual({ type: 'partial', results, nominations: REREAD });
  });

  it('confirmAllNominations answers 409 when every row had changed', async () => {
    mocks.nominationActions.mockResolvedValue({
      type: 'success',
      batchId: null,
      results: [{ index: 0, outcome: 'changed' }]
    });
    const answer = await post('confirmAllNominations', {
      nominations: JSON.stringify([{ id: NOMINATION, version: VERSION }])
    });
    expect(answer).toMatchObject({ status: 409, data: { type: 'changed', nominations: PANEL } });
  });
});
