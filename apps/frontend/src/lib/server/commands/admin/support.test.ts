/**
 * The Commands on support requests: the bounds of each payload checked before any call, and the writer's answers and refusals.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runTestCommand } from '#lib/testing/adminCommands.testUtils.ts';

const writer = {
  resolveSupportTickets: vi.fn(),
  deleteSupportTickets: vi.fn(),
  setAdminContactOptIn: vi.fn()
};

const TICKET = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const ticket = { id: TICKET, version: '"2026-12-18T10:00:00.123456+00:00"' };

type Name = 'resolveTickets' | 'deleteTickets' | 'setSupportNotices';

const VALID: Record<Name, Record<string, unknown>> = {
  resolveTickets: { tickets: [ticket], status: 'resolved' },
  deleteTickets: { ids: [TICKET] },
  setSupportNotices: { wanted: true }
};

const METHODS = {
  resolveTickets: writer.resolveSupportTickets,
  deleteTickets: writer.deleteSupportTickets,
  setSupportNotices: writer.setAdminContactOptIn
};

function run(name: Name, payload: unknown = VALID[name]) {
  return runTestCommand(name, payload, { writer });
}

beforeEach(() => {
  for (const method of Object.values(METHODS)) method.mockReset();
});

describe.each(Object.keys(VALID) as Array<Name>)('%s', (name) => {
  it.each([
    ['forbidden', 403],
    ['invalid', 400],
    ['failure', 500]
  ])('answers %s from the writer with %i', async (type, status) => {
    METHODS[name].mockResolvedValue({ type });
    expect(await run(name)).toMatchObject({ type: 'failure', status, data: { type: 'error' } });
  });
});

describe('resolveTickets', () => {
  it.each([
    ['no tickets', { tickets: [] }],
    ['one ticket instead of a list', { tickets: ticket }],
    ['an id that is not a uuid', { tickets: [{ ...ticket, id: 'x' }] }],
    ['an empty version', { tickets: [{ ...ticket, version: '' }] }],
    ['a ticket with a key it does not take', { tickets: [{ ...ticket, project_id: OTHER }] }],
    ['more than 50 tickets', { tickets: Array.from({ length: 51 }, () => ticket) }],
    ['an unknown status', { status: 'closed' }],
    ['a missing status', { status: undefined }],
    ['a note over 2000 characters', { note: 'x'.repeat(2001) }]
  ])('refuses %s and makes no call', async (_, change) => {
    expect(await run('resolveTickets', { ...VALID.resolveTickets, ...change })).toMatchObject({ status: 400 });
    expect(writer.resolveSupportTickets).not.toHaveBeenCalled();
  });

  it('resolves the tickets with the note and answers what became of each', async () => {
    const results = [{ id: TICKET, outcome: 'done' }];
    writer.resolveSupportTickets.mockResolvedValue({ type: 'success', results });
    expect(await run('resolveTickets', { ...VALID.resolveTickets, note: ' Answered by mail. ' })).toMatchObject({
      type: 'success',
      data: { type: 'resolved', results }
    });
    expect(writer.resolveSupportTickets).toHaveBeenCalledWith([ticket], 'resolved', 'Answered by mail.');
  });

  it('passes no note for a blank one', async () => {
    writer.resolveSupportTickets.mockResolvedValue({ type: 'success', results: [] });
    await run('resolveTickets', { tickets: [ticket], status: 'open', note: '   ' });
    expect(writer.resolveSupportTickets).toHaveBeenCalledWith([ticket], 'open', undefined);
  });
});

describe('deleteTickets', () => {
  it.each([
    ['no ids', []],
    ['an id that is not a uuid', ['x']],
    ['more than 50 ids', Array.from({ length: 51 }, () => TICKET)]
  ])('refuses %s and makes no call', async (_, ids) => {
    expect(await run('deleteTickets', { ids })).toMatchObject({ status: 400 });
    expect(writer.deleteSupportTickets).not.toHaveBeenCalled();
  });

  it('deletes the tickets and answers how many', async () => {
    writer.deleteSupportTickets.mockResolvedValue({ type: 'success', deleted: 2 });
    expect(await run('deleteTickets', { ids: [TICKET, OTHER] })).toMatchObject({ data: { type: 'deleted', count: 2 } });
    expect(writer.deleteSupportTickets).toHaveBeenCalledWith([TICKET, OTHER]);
  });
});

describe('setSupportNotices', () => {
  it('refuses anything but a yes or a no', async () => {
    expect(await run('setSupportNotices', { wanted: 'yes' })).toMatchObject({ status: 400 });
    expect(writer.setAdminContactOptIn).not.toHaveBeenCalled();
  });

  it.each([true, false])('records %s', async (wanted) => {
    writer.setAdminContactOptIn.mockResolvedValue({ type: 'success' });
    expect(await run('setSupportNotices', { wanted })).toMatchObject({ type: 'success', data: { type: 'saved' } });
    expect(writer.setAdminContactOptIn).toHaveBeenCalledWith(wanted);
  });
});
