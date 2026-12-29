/**
 * The contestant page's load: the contestant, its nominations with what they can be made of, what the caller may do with them, and the address of the Contestant App.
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
  const getPrimaryHost = vi.fn();
  const getVoterVisibility = vi.fn();
  return {
    getContestantEntity,
    getContestantAccount,
    getNominationPanel,
    callerMayOnProject,
    listCollectionRows,
    getPrimaryHost,
    getVoterVisibility,
    createAdminWriter: vi.fn(() => ({
      getContestantEntity,
      getContestantAccount,
      getNominationPanel,
      callerMayOnProject,
      listCollectionRows,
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

const { load } = await import('./+page.server');
const { t } = await import('#lib/i18n/index.ts');

const ENTITY_ID = '11111111-1111-4111-8111-111111111111';
const NOMINATION = '22222222-2222-4222-8222-222222222222';
const VERSION = '2026-12-05T10:00:00.123456+00:00';

const ENTITY = { entityType: 'candidate', id: ENTITY_ID, version: VERSION };
const SUMMARY = { accounts: [], invitations: [], history: [] };
const PANEL = [{ id: NOMINATION, updated_at: VERSION, confirmed: false }];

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

const VISIBILITY = { open: true, nomination: 'shown' };

beforeEach(() => {
  for (const mock of [
    mocks.getContestantEntity,
    mocks.getContestantAccount,
    mocks.getNominationPanel,
    mocks.getVoterVisibility,
    mocks.callerMayOnProject,
    mocks.listCollectionRows,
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
