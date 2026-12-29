/**
 * The Commands on collections and nominations: which collection and row each writes, the bounds of the payloads, and the reason and status each refusal keeps.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runTestCommand } from '#lib/testing/adminCommands.testUtils.ts';
import type { AdminCommandName } from './index';

const ID = '11111111-1111-4111-8111-111111111111';
const STORED = { id: '22222222-2222-4222-8222-222222222222', version: '2026-12-05T10:00:00.123456+00:00' };
const NOMINATION = {
  election_id: ID,
  constituency_id: STORED.id,
  election_symbol: null,
  parent: { kind: 'none' }
};
const NOTHING_ELSE = {
  nominations: 0,
  links: 0,
  constituencies: 0,
  scopes: 0,
  stranded_nominations: 0,
  sole_scopes: 0
};

const writer = {
  listCollectionRows: vi.fn(),
  getCollectionRow: vi.fn(),
  createCollectionRow: vi.fn(),
  createContestant: vi.fn(),
  saveCollectionRow: vi.fn(),
  getRowDeletion: vi.fn(),
  deleteCollectionRow: vi.fn(),
  saveNomination: vi.fn(),
  deleteNomination: vi.fn()
};

function run(name: AdminCommandName, payload: unknown) {
  return runTestCommand(name, payload, { writer });
}

beforeEach(() => {
  for (const mock of Object.values(writer)) mock.mockReset();
  writer.listCollectionRows.mockResolvedValue({ type: 'success', rows: [] });
});

describe('the Commands on rows', () => {
  it('create a row in the collection named', async () => {
    writer.createCollectionRow.mockResolvedValue({ type: 'created', id: 'new' });
    const payload = { collection: 'alliances', values: { name: { en: ' Trees ' } } };
    expect(await run('createRow', payload)).toMatchObject({ type: 'success', data: { type: 'created', id: 'new' } });
    expect(writer.createCollectionRow).toHaveBeenCalledWith(
      'alliances',
      expect.objectContaining({ name: { en: 'Trees' } })
    );
  });

  it('create a contestant with its nomination and invitation', async () => {
    writer.createContestant.mockResolvedValue({ type: 'created', id: 'new', code: 'ABCD' });
    const payload = {
      entityType: 'candidate',
      values: { first_name: 'Aino', last_name: 'Example' },
      nomination: NOMINATION,
      invitation: { mode: 'email', email: ' Aino@Example.com' }
    };
    expect(await run('createContestant', payload)).toMatchObject({
      data: { type: 'created', id: 'new', code: 'ABCD' }
    });
    expect(writer.createContestant).toHaveBeenCalledWith(
      'candidates',
      expect.objectContaining({ first_name: 'Aino' }),
      NOMINATION,
      { mode: 'email', email: 'aino@example.com' }
    );
  });

  it.each(['parent-required', 'parent-unconfirmed', 'shape', 'mode', 'contestant-limit'])(
    'answer a contestant refused with %s with that reason',
    async (reason) => {
      writer.createContestant.mockResolvedValue({ type: reason });
      const payload = {
        entityType: 'candidate',
        values: { first_name: 'Aino', last_name: 'Example' },
        nomination: NOMINATION
      };
      expect(await run('createContestant', payload)).toMatchObject({ status: 422, data: { type: 'refused', reason } });
    }
  );

  it('delete a row only as it was shown', async () => {
    writer.deleteCollectionRow.mockResolvedValue({ type: 'changed' });
    const payload = { collection: 'elections', id: ID, expected: NOTHING_ELSE };
    expect(await run('deleteRow', payload)).toMatchObject({ status: 409, data: { reason: 'changed' } });
    expect(writer.deleteCollectionRow).toHaveBeenCalledWith('elections', ID, NOTHING_ELSE);
  });

  it.each<[string, AdminCommandName, object]>([
    ['a table that is no collection', 'createRow', { collection: 'projects', values: {} }],
    ['a contestant created as a plain row', 'createRow', { collection: 'candidates', values: {} }],
    ['a value of no form a field has', 'createRow', { collection: 'elections', values: { name: 1 } }],
    ['a save without a version', 'saveRow', { collection: 'elections', id: ID, values: {} }],
    [
      'an answer to something that is no question',
      'saveRow',
      { collection: 'candidates', id: ID, expectedVersion: 'v', values: {}, answers: { x: { value: 1 } } }
    ],
    ['a delete without what was shown', 'deleteRow', { collection: 'elections', id: ID }],
    [
      'a delete with only part of what was shown',
      'deleteRow',
      { collection: 'elections', id: ID, expected: { nominations: 0 } }
    ]
  ])('refuse %s before anything is read', async (_what, name, payload) => {
    expect(await run(name, payload)).toMatchObject({ type: 'failure', status: 400 });
    for (const mock of Object.values(writer)) expect(mock).not.toHaveBeenCalled();
  });
});

describe('the Commands on nominations', () => {
  const entity = { type: 'candidate', id: ID };

  it('add a nomination, and save a stored one over its version', async () => {
    writer.saveNomination.mockResolvedValue({ type: 'saved', id: STORED.id, parentsCreated: 1 });
    expect(await run('saveNomination', { entity, nomination: NOMINATION })).toMatchObject({
      data: { type: 'saved', parentsCreated: 1 }
    });
    expect(writer.saveNomination).toHaveBeenLastCalledWith('candidate', ID, NOMINATION, undefined);
    await run('saveNomination', { entity, nomination: NOMINATION, stored: STORED });
    expect(writer.saveNomination).toHaveBeenLastCalledWith('candidate', ID, NOMINATION, STORED);
  });

  it('refuse a malformed payload before any write', async () => {
    for (const result of [
      await run('saveNomination', { entity, nomination: { ...NOMINATION, extra: 1 } }),
      await run('saveNomination', { entity, nomination: NOMINATION, stored: { id: STORED.id } }),
      await run('deleteNomination', { ...STORED, id: 'x' })
    ])
      expect(result).toMatchObject({ status: 400 });
    expect(writer.saveNomination).not.toHaveBeenCalled();
    expect(writer.deleteNomination).not.toHaveBeenCalled();
  });

  it.each([
    ['changed', 409],
    ['not-found', 404],
    ['shape', 422],
    ['parent-required', 422],
    ['parent-unconfirmed', 422],
    ['listed', 422],
    ['confirmed-under', 422],
    ['duplicate', 422]
  ])('answer %s with status %i', async (reason, status) => {
    writer.saveNomination.mockResolvedValue({ type: reason });
    expect(await run('saveNomination', { entity, nomination: NOMINATION })).toMatchObject({
      status,
      data: { type: 'refused', reason }
    });
  });

  it('answer a delete, a refused caller and a failure', async () => {
    writer.deleteNomination.mockResolvedValueOnce({ type: 'deleted' });
    expect(await run('deleteNomination', STORED)).toMatchObject({ data: { type: 'deleted' } });
    writer.deleteNomination.mockResolvedValueOnce({ type: 'forbidden' });
    expect(await run('deleteNomination', STORED)).toMatchObject({ status: 403 });
    writer.deleteNomination.mockResolvedValueOnce({ type: 'failure' });
    expect(await run('deleteNomination', STORED)).toMatchObject({ status: 500 });
  });
});
