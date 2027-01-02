/**
 * The Commands on contestants' accounts, invitations, links and nominations: the bounds of their payloads, what each hands to the writer, and the status and the reason each refusal keeps.
 *
 * @vitest-environment node
 */
import { MAX_ANNOUNCED_ENTITIES } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CODES_BATCH_SIZE } from '#lib/admin/contestants/contestantTargets.ts';
import { runTestCommand } from '#lib/testing/adminCommands.testUtils.ts';
import type { AdminCommandName } from './index';

const { contestantAppOrigin } = vi.hoisted(() => ({ contestantAppOrigin: vi.fn() }));
vi.mock('#lib/server/project/appOrigins.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  contestantAppOrigin
}));

const ID = '11111111-1111-4111-8111-111111111111';
const NOMINATION = { id: '22222222-2222-4222-8222-222222222222', version: '2026-12-05T10:00:00.123456+00:00' };
const OTHER_NOMINATION = { id: '33333333-3333-4333-8333-333333333333', version: '2026-12-05T10:01:00.654321+00:00' };
const BATCH = '44444444-4444-4444-8444-444444444444';
const USER = '55555555-5555-4555-8555-555555555555';
const contestant = { type: 'candidate', id: ID };

const writer = {
  applyNominationActions: vi.fn(),
  notifyOutcome: vi.fn(),
  detachAccount: vi.fn(),
  removeAccountSecondFactor: vi.fn(),
  createInvitation: vi.fn(),
  replaceInvitation: vi.fn(),
  createCodes: vi.fn(),
  listContestantNames: vi.fn(),
  listContestantIds: vi.fn(),
  getProjectName: vi.fn(),
  getContestantAccount: vi.fn(),
  changeAccountEmail: vi.fn(),
  revealIdentifier: vi.fn(),
  sendLink: vi.fn(),
  copyLink: vi.fn(),
  getInvitationAudience: vi.fn(),
  announceInvitations: vi.fn(),
  createPreviewLink: vi.fn()
};

function run(name: AdminCommandName, payload: unknown) {
  return runTestCommand(name, payload, { writer });
}

beforeEach(() => {
  for (const mock of [contestantAppOrigin, ...Object.values(writer)]) mock.mockReset();
  contestantAppOrigin.mockResolvedValue('https://app.zone.example');
});

/** Several different ids. */
function idsOf(count: number): Array<string> {
  return Array.from({ length: count }, (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`);
}

/** What the writer answers when each nomination had the given outcome. */
function landed(...outcomes: Array<string>) {
  return { type: 'success', batchId: null, results: outcomes.map((outcome, index) => ({ index, outcome })) };
}

describe('the confirmation of nominations', () => {
  it('is given to each nomination at its version, and to what it is under when asked', async () => {
    writer.applyNominationActions.mockResolvedValue(landed('done', 'done'));
    const nominations = [NOMINATION, OTHER_NOMINATION];
    expect(await run('confirmNominations', { nominations, confirmed: true })).toMatchObject({ data: { type: 'done' } });
    expect(writer.applyNominationActions).toHaveBeenLastCalledWith(
      nominations.map((nomination) => ({ action: 'confirm', ...nomination }))
    );
    await run('confirmNominations', { nominations: [NOMINATION], confirmed: true, withParents: true });
    expect(writer.applyNominationActions).toHaveBeenLastCalledWith([
      { action: 'confirm', ...NOMINATION, with_parents: true }
    ]);
    await run('confirmNominations', { nominations: [NOMINATION], confirmed: false });
    expect(writer.applyNominationActions).toHaveBeenLastCalledWith([{ action: 'unconfirm', ...NOMINATION }]);
  });

  it.each([
    ['some landed', ['done', 'changed'], { type: 'success', data: { type: 'partial', done: 1, total: 2 } }],
    ['every one had changed', ['changed', 'changed'], { status: 409, data: { type: 'changed' } }],
    ['a single one was refused', ['failed'], { status: 422, data: { type: 'nominationRefused', outcome: 'failed' } }],
    ['the caller may not', ['forbidden'], { status: 403 }]
  ])('tells when %s', async (_when, outcomes, answer) => {
    writer.applyNominationActions.mockResolvedValue(landed(...outcomes));
    const nominations = [NOMINATION, OTHER_NOMINATION].slice(0, outcomes.length);
    expect(await run('confirmNominations', { nominations, confirmed: true })).toMatchObject(answer);
  });

  it.each([
    ['forbidden', 403],
    ['invalid', 400],
    ['failure', 500]
  ])('answers a call refused as %s with %i', async (type, status) => {
    writer.applyNominationActions.mockResolvedValue({ type });
    expect(await run('confirmNominations', { nominations: [NOMINATION], confirmed: true })).toMatchObject({ status });
  });

  it('has the notices it recorded mailed, and is done even when that fails', async () => {
    writer.applyNominationActions.mockResolvedValue({ ...landed('done'), batchId: BATCH });
    writer.notifyOutcome.mockResolvedValue({ type: 'failure' });
    expect(await run('confirmNominations', { nominations: [NOMINATION], confirmed: true })).toMatchObject({
      data: { type: 'done' }
    });
    expect(writer.notifyOutcome).toHaveBeenCalledWith(BATCH);
  });

  it.each([
    ['none', []],
    ['one twice', [NOMINATION, NOMINATION]],
    ['one without a version', [{ id: NOMINATION.id }]],
    ['one that is no uuid', [{ ...NOMINATION, id: 'x' }]],
    ['one with a key it does not take', [{ ...NOMINATION, confirmed: false }]]
  ])('is refused for %s before any write', async (_what, nominations) => {
    expect(await run('confirmNominations', { nominations, confirmed: true })).toMatchObject({ status: 400 });
    expect(writer.applyNominationActions).not.toHaveBeenCalled();
  });
});

describe('the election symbol', () => {
  it('is stored trimmed, and cleared when blank', async () => {
    writer.applyNominationActions.mockResolvedValue(landed('done'));
    for (const [symbol, stored] of [
      [' 12 ', '12'],
      ['  ', null]
    ]) {
      expect(await run('saveNominationSymbol', { ...NOMINATION, symbol })).toMatchObject({ data: { type: 'done' } });
      expect(writer.applyNominationActions).toHaveBeenLastCalledWith([
        { action: 'symbol', ...NOMINATION, symbol: stored }
      ]);
    }
  });

  it('is refused when too long', async () => {
    expect(await run('saveNominationSymbol', { ...NOMINATION, symbol: 'x'.repeat(51) })).toMatchObject({ status: 400 });
    expect(writer.applyNominationActions).not.toHaveBeenCalled();
  });
});

describe('accounts and invitations', () => {
  it('detach an account, and tell when there is none', async () => {
    writer.detachAccount.mockResolvedValueOnce({ type: 'success' }).mockResolvedValueOnce({ type: 'not-found' });
    const payload = { contestant, userId: USER };
    expect(await run('detachAccount', payload)).toMatchObject({ data: { type: 'done' } });
    expect(writer.detachAccount).toHaveBeenCalledWith('candidate', ID, USER);
    expect(await run('detachAccount', payload)).toMatchObject({ status: 422, data: { reason: 'not-found' } });
  });

  it("remove an account's second factor, and tell when it has none or the caller may not", async () => {
    writer.removeAccountSecondFactor
      .mockResolvedValueOnce({ type: 'success' })
      .mockResolvedValueOnce({ type: 'not-found' })
      .mockResolvedValueOnce({ type: 'forbidden' });
    const payload = { contestant, userId: USER };
    expect(await run('removeAccountSecondFactor', payload)).toMatchObject({ data: { type: 'done' } });
    expect(writer.removeAccountSecondFactor).toHaveBeenCalledWith('candidate', ID, USER);
    expect(await run('removeAccountSecondFactor', payload)).toMatchObject({
      status: 422,
      data: { reason: 'not-found' }
    });
    expect(await run('removeAccountSecondFactor', payload)).toMatchObject({ status: 403 });
  });

  it('invite an address in lower case, and tell when it is invited already', async () => {
    writer.createInvitation.mockResolvedValueOnce({ type: 'success' }).mockResolvedValueOnce({ type: 'duplicate' });
    const payload = { contestant, email: ' Anna@Example.org ' };
    expect(await run('createInvitation', payload)).toMatchObject({ data: { type: 'done' } });
    expect(writer.createInvitation).toHaveBeenCalledWith('candidate', ID, 'anna@example.org');
    expect(await run('createInvitation', payload)).toMatchObject({ status: 422, data: { reason: 'duplicate' } });
    expect(await run('createInvitation', { contestant, email: 'anna' })).toMatchObject({ status: 400 });
  });

  it('replace an invitation, with another address only when one is given', async () => {
    writer.replaceInvitation.mockResolvedValue({ type: 'success', code: 'ABCD' });
    const payload = { contestant, invitationId: BATCH };
    expect(await run('replaceInvitation', payload)).toMatchObject({ data: { type: 'done', code: 'ABCD' } });
    expect(writer.replaceInvitation).toHaveBeenLastCalledWith('candidate', ID, BATCH, {});
    await run('replaceInvitation', { ...payload, email: 'anna@example.org' });
    expect(writer.replaceInvitation).toHaveBeenLastCalledWith('candidate', ID, BATCH, { email: 'anna@example.org' });
  });

  it('change an address and tell what of its notices failed, or the reason of a refusal', async () => {
    const payload = { contestant, userId: USER, email: 'new@example.org' };
    writer.changeAccountEmail.mockResolvedValueOnce({ type: 'success', noticeFailed: true, auditFailed: false });
    expect(await run('changeAccountEmail', payload)).toMatchObject({ data: { type: 'done', noticeFailed: true } });
    writer.changeAccountEmail.mockResolvedValueOnce({ type: 'refused', reason: 'privileged' });
    expect(await run('changeAccountEmail', payload)).toMatchObject({ status: 422, data: { reason: 'privileged' } });
    writer.changeAccountEmail.mockResolvedValueOnce({ type: 'failure', status: 403 });
    expect(await run('changeAccountEmail', payload)).toMatchObject({ status: 403 });
  });
});

describe('registration codes', () => {
  const payload = { entityType: 'candidate', ids: [ID, ID], existing: 'add' };
  const codes = [{ id: ID, outcome: 'created', code: 'ABCD-EFGH' }];

  it('are told with the names they are for, once for each contestant', async () => {
    writer.listContestantNames.mockResolvedValue({ type: 'success', contestants: [{ id: ID, name: 'Anna' }] });
    writer.getProjectName.mockResolvedValue('Vaalit');
    writer.createCodes.mockResolvedValue({ type: 'success', codes });
    expect(await run('createCodes', payload)).toMatchObject({
      data: { type: 'codes', codes, contestants: [{ id: ID, name: 'Anna' }], projectName: 'Vaalit' }
    });
    expect(writer.createCodes).toHaveBeenCalledExactlyOnceWith('candidate', [ID], 'add');
  });

  it('are not made when the names cannot be read, since they are told only once', async () => {
    writer.listContestantNames.mockResolvedValue({ type: 'failure' });
    expect(await run('createCodes', payload)).toMatchObject({ status: 500 });
    expect(writer.createCodes).not.toHaveBeenCalled();
  });

  it('are refused by name where the project does not take them', async () => {
    writer.listContestantNames.mockResolvedValue({ type: 'success', contestants: [] });
    writer.createCodes.mockResolvedValue({ type: 'mode' });
    expect(await run('createCodes', payload)).toMatchObject({ status: 422, data: { reason: 'mode' } });
  });
});

describe('links', () => {
  function invitation(id: string, kind: 'email' | 'code', state: string) {
    return { id, kind, state, email: kind === 'email' ? `${id}@example.test` : null };
  }

  it('are offered for every account, marked when privileged, and the open invitations by email alone', async () => {
    writer.getContestantAccount.mockResolvedValue({
      type: 'success',
      summary: {
        accounts: [
          { user_id: 'u1', email: 'anna@example.test', privileged: false },
          { user_id: 'u2', email: 'admin@example.test', privileged: true }
        ],
        invitations: [
          invitation('open', 'email', 'open'),
          invitation('code', 'code', 'open'),
          invitation('claimed', 'email', 'claimed'),
          invitation('expired', 'email', 'expired')
        ],
        history: []
      }
    });
    expect(await run('getLinkChoices', { contestant })).toMatchObject({
      data: {
        type: 'choices',
        choices: {
          accounts: [
            { userId: 'u1', email: 'anna@example.test', privileged: false },
            { userId: 'u2', email: 'admin@example.test', privileged: true }
          ],
          invitations: [{ id: 'open', email: 'open@example.test' }],
          contestantApp: true
        }
      }
    });
    contestantAppOrigin.mockResolvedValue(null);
    expect(await run('getLinkChoices', { contestant })).toMatchObject({ data: { choices: { contestantApp: false } } });
  });

  it('are made for an account or an invitation, and never for both', async () => {
    writer.sendLink.mockResolvedValue({ type: 'success' });
    writer.copyLink.mockResolvedValue({ type: 'success', link: 'https://app.zone.example/x' });
    const target = { invitationId: BATCH };
    expect(await run('sendLink', { contestant, target })).toMatchObject({ data: { type: 'done' } });
    expect(writer.sendLink).toHaveBeenCalledWith('candidate', ID, target);
    expect(await run('copyLink', { contestant, target })).toMatchObject({
      data: { type: 'link', link: 'https://app.zone.example/x' }
    });
    for (const wrong of [{}, { userId: USER }, { ...target, userId: USER }])
      expect(await run('sendLink', { contestant, target: wrong })).toMatchObject({ status: 400 });
    expect(writer.sendLink).toHaveBeenCalledOnce();
  });

  it('tell which mail an account was sent', async () => {
    writer.sendLink.mockResolvedValue({ type: 'success' });
    const target = { userId: USER, mail: 'recovery' };
    expect(await run('sendLink', { contestant, target })).toMatchObject({ data: { type: 'done', mail: 'recovery' } });
    expect(writer.sendLink).toHaveBeenCalledExactlyOnceWith('candidate', ID, target);
  });

  it('keep the reason of a refusal', async () => {
    writer.getContestantAccount.mockResolvedValue({ type: 'refused', reason: 'not-found' });
    expect(await run('getLinkChoices', { contestant })).toMatchObject({ status: 422, data: { reason: 'not-found' } });
    for (const wrong of [
      { ...contestant, type: 'alliance' },
      { ...contestant, id: 'x' }
    ])
      expect(await run('getLinkChoices', { contestant: wrong })).toMatchObject({ status: 400 });
  });
});

describe('an announcement', () => {
  it('names its request, so that asking again starts no second one', async () => {
    writer.announceInvitations.mockResolvedValue({ type: 'success', recipients: 2 });
    const payload = { entityType: 'candidate', ids: [ID], requestId: BATCH };
    expect(await run('announceInvitations', payload)).toMatchObject({ data: { type: 'announced', recipients: 2 } });
    expect(writer.announceInvitations).toHaveBeenCalledWith('candidate', [ID], BATCH);
  });

  it('tells whom it would reach before it is sent', async () => {
    const audience = { entities: 3, accounts: 1, codes: 0, emails: 2, addresses: 2 };
    writer.getInvitationAudience.mockResolvedValue({ type: 'success', audience });
    expect(await run('getInvitationAudience', { entityType: 'candidate', ids: [ID] })).toMatchObject({
      type: 'success',
      data: { type: 'audience', audience }
    });
    expect(writer.getInvitationAudience).toHaveBeenCalledExactlyOnceWith('candidate', [ID]);
  });

  it('is offered for no more contestants than it can name', async () => {
    const ids = idsOf(MAX_ANNOUNCED_ENTITIES);
    writer.listContestantIds.mockResolvedValueOnce({ type: 'success', ids });
    expect(await run('findContestants', { query: 'q=a' })).toMatchObject({ data: { type: 'found', ids } });
    writer.listContestantIds.mockResolvedValueOnce({ type: 'success', ids: [...ids, ID] });
    expect(await run('findContestants', { query: 'q=a' })).toMatchObject({ status: 422, data: { reason: 'too-many' } });
    writer.listContestantIds.mockResolvedValueOnce({ type: 'failure' });
    expect(await run('findContestants', { query: 'q=a' })).toMatchObject({ status: 500 });
  });
});

const CODES = { entityType: 'candidate', ids: [ID], existing: 'add' };
const LINK = { contestant, target: { userId: USER, mail: 'sign-in' } };
const ANNOUNCEMENT = { entityType: 'candidate', ids: [ID], requestId: BATCH };

describe('a payload', () => {
  it.each<[string, AdminCommandName, unknown]>([
    ['more codes than one batch', 'createCodes', { ...CODES, ids: idsOf(CODES_BATCH_SIZE + 1) }],
    ['codes for nobody', 'createCodes', { ...CODES, ids: [] }],
    ['an unknown choice for those invited already', 'createCodes', { ...CODES, existing: 'x' }],
    ['an unknown mail', 'sendLink', { ...LINK, target: { userId: USER, mail: 'x' } }],
    ['a mail for an invitation', 'sendLink', { ...LINK, target: { invitationId: BATCH, mail: 'sign-in' } }],
    ['an audience of nobody', 'getInvitationAudience', { entityType: 'candidate', ids: [] }],
    ['an announcement to nobody', 'announceInvitations', { ...ANNOUNCEMENT, ids: [] }],
    ['a request that is no uuid', 'announceInvitations', { ...ANNOUNCEMENT, requestId: 'x' }]
  ])('of %s is refused before the writer is called', async (_what, name, payload) => {
    expect(await run(name, payload)).toMatchObject({ type: 'failure', status: 400 });
    for (const method of Object.values(writer)) expect(method).not.toHaveBeenCalled();
  });
});

describe('a refusal of the writer', () => {
  const refusal = { type: 'refused', reason: 'mode' };

  it.each<[AdminCommandName & keyof typeof writer, unknown, object, object]>([
    ['sendLink', LINK, refusal, { status: 422, data: refusal }],
    ['sendLink', LINK, { type: 'failure', status: 403 }, { status: 403 }],
    ['copyLink', LINK, refusal, { status: 422, data: refusal }],
    ['copyLink', LINK, { type: 'failure', status: 403 }, { status: 403 }],
    [
      'announceInvitations',
      ANNOUNCEMENT,
      { type: 'refused', reason: 'limit' },
      { status: 422, data: { reason: 'limit' } }
    ],
    ['announceInvitations', ANNOUNCEMENT, { type: 'failure', status: 403 }, { status: 403 }]
  ])('of %s keeps its status and reason', async (name, payload, outcome, answer) => {
    writer[name].mockResolvedValue(outcome);
    expect(await run(name, payload)).toMatchObject({ type: 'failure', ...answer });
  });
});

describe('a preview link', () => {
  it.each([
    ['the origin of the project’s host', 'https://app.zone.example', 'https://app.zone.example/preview/s3'],
    ['the origin of the request when one origin serves every app', '', 'https://vaa.example/preview/s3']
  ])('is told with %s', async (_, appOrigin, href) => {
    contestantAppOrigin.mockResolvedValue(appOrigin);
    writer.createPreviewLink.mockResolvedValue({ type: 'success', id: 'l1', secret: 's3', expiresAt: 'later' });
    const payload = { name: 'The board', days: 7 };
    expect(await runTestCommand('createPreviewLink', payload, { writer, origin: 'https://vaa.example' })).toMatchObject(
      { type: 'success', data: { type: 'created', href } }
    );
  });
});
