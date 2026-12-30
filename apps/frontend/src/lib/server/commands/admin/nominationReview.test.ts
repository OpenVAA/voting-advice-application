/**
 * The Commands that settle nominations: the bounds of each payload, the writer's refusals, the mail to the people concerned after a call that recorded notices, and no identifier in a log or an answer.
 *
 * @vitest-environment node
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runTestCommand } from '#lib/testing/adminCommands.testUtils.ts';

const writer = {
  applyNominationActions: vi.fn(),
  notifyOutcome: vi.fn(),
  matchIdentifiers: vi.fn(),
  applyOfficialList: vi.fn()
};

const ID = '22222222-2222-4222-8222-222222222222';
const BATCH = '33333333-3333-4333-8333-333333333333';
const CONFIRM = { action: 'confirm', id: ID, version: '2026-12-04T10:00:00.123456+00:00' };

beforeEach(() => {
  for (const method of Object.values(writer)) method.mockReset();
});
afterEach(() => vi.restoreAllMocks());

describe('resolvePendingTasks', () => {
  const results = [{ index: 0, outcome: 'done' }];

  function resolve(actions: unknown = [CONFIRM]) {
    return runTestCommand('resolvePendingTasks', { actions }, { writer });
  }

  it.each([
    ['no actions', []],
    ['an object instead of a list', CONFIRM],
    ['an action of an unknown kind', [{ ...CONFIRM, action: 'erase' }]],
    ['an action with a key it does not take', [{ ...CONFIRM, project_id: 'other' }]],
    ['more than 1000 actions', Array.from({ length: 1001 }, () => CONFIRM)],
    ['a reason over 1000 characters', [{ ...CONFIRM, action: 'delete', reason: 'x'.repeat(1001) }]]
  ])('refuses %s and makes no call', async (_, actions) => {
    expect(await resolve(actions)).toMatchObject({ type: 'failure', status: 400, data: { type: 'error' } });
    expect(writer.applyNominationActions).not.toHaveBeenCalled();
  });

  it.each([
    ['forbidden', 403],
    ['invalid', 400],
    ['failure', 500]
  ])('answers %s from the writer with %i and mails nobody', async (type, status) => {
    writer.applyNominationActions.mockResolvedValue({ type });
    expect(await resolve()).toMatchObject({ status, data: { type: 'error' } });
    expect(writer.notifyOutcome).not.toHaveBeenCalled();
  });

  it('mails nobody when no notice was recorded', async () => {
    writer.applyNominationActions.mockResolvedValue({ type: 'success', batchId: null, results });
    expect(await resolve()).toMatchObject({ data: { type: 'done', results, noticeFailed: false } });
    expect(writer.applyNominationActions).toHaveBeenCalledWith([CONFIRM]);
    expect(writer.notifyOutcome).not.toHaveBeenCalled();
  });

  it('mails the batch once after a call that recorded notices', async () => {
    writer.applyNominationActions.mockResolvedValue({ type: 'success', batchId: BATCH, results });
    writer.notifyOutcome.mockResolvedValue({ type: 'success', mailed: 1, failed: 0 });
    expect(await resolve()).toMatchObject({ data: { type: 'done', results, noticeFailed: false } });
    expect(writer.notifyOutcome.mock.calls).toEqual([[BATCH]]);
  });

  it.each([
    ['the mail call failed', () => Promise.resolve({ type: 'failure' })],
    ['a mail was not accepted', () => Promise.resolve({ type: 'success', mailed: 1, failed: 1 })],
    ['the mail call throws', () => Promise.reject(new Error('network'))]
  ])('tells when %s, and what was settled stands', async (_, notify) => {
    writer.applyNominationActions.mockResolvedValue({ type: 'success', batchId: BATCH, results });
    writer.notifyOutcome.mockImplementation(notify);
    expect(await resolve()).toMatchObject({ type: 'success', data: { type: 'done', results, noticeFailed: true } });
  });
});

describe('matchIdentifiers', () => {
  it.each([
    { kind: 'sub', values: [] },
    { kind: 'other', values: 'x' },
    { kind: 'other', values: ['a'.repeat(65)] },
    { kind: 'birth_date', values: ['37'], electionId: 'x' },
    { kind: 'birth_date', values: ['37'] },
    { kind: 'other', values: ['a'], electionId: ID }
  ])('refuses %j', async (payload) => {
    expect(await runTestCommand('matchIdentifiers', payload, { writer })).toMatchObject({ status: 400 });
    expect(writer.matchIdentifiers).not.toHaveBeenCalled();
  });

  it('passes the election an age is counted on', async () => {
    writer.matchIdentifiers.mockResolvedValue({ type: 'success', matches: [], unidentified: [] });
    const payload = { kind: 'birth_date', values: ['37'], electionId: ID };
    expect(await runTestCommand('matchIdentifiers', payload, { writer })).toMatchObject({
      type: 'success',
      data: { type: 'matched', matches: [], unidentified: [] }
    });
    expect(writer.matchIdentifiers).toHaveBeenCalledWith(payload);
  });

  it('logs and answers no identifier when the look-up fails', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    writer.matchIdentifiers.mockResolvedValue({ type: 'failure', code: 'XX000' });
    const payload = { kind: 'other', values: ['person-999X'] };
    const result = await runTestCommand('matchIdentifiers', payload, { writer });
    expect(result).toMatchObject({ status: 500 });
    expect(JSON.stringify([logged.mock.calls, result])).not.toContain('999X');
  });
});

describe('applyOfficialList', () => {
  const change = { action: 'confirm', id: ID, version: '2026-01-01T00:00:00+00:00' };

  it('names the change that kept them all from being written', async () => {
    writer.applyOfficialList.mockResolvedValue({ type: 'refused', index: 0, reason: 'changed' });
    expect(await runTestCommand('applyOfficialList', { changes: [change] }, { writer })).toMatchObject({
      status: 422,
      data: { type: 'refused', index: 0, reason: 'changed' }
    });
  });

  it.each([
    ['none', []],
    ['one of another kind', [{ ...change, action: 'delete' }]],
    ['more than 500', Array(501).fill(change)]
  ])('refuses changes when there are %s', async (_, changes) => {
    expect(await runTestCommand('applyOfficialList', { changes }, { writer })).toMatchObject({ status: 400 });
    expect(writer.applyOfficialList).not.toHaveBeenCalled();
  });
});
