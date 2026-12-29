import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyList, loadOfficialList, matchListIdentifiers } from './officialListPages';
import type { OfficialListWriter } from './officialListPages';

vi.mock('#lib/i18n/index.ts', () => ({ t: (key: string) => key }));

const ID = '00000000-0000-4000-8000-000000000001';
const ACCESS = { admitted: true, permissions: ['nomination.confirm' as const] };

function writerWith(methods: Partial<Record<keyof OfficialListWriter, unknown>>): OfficialListWriter {
  return {
    getOfficialListData: vi.fn(),
    matchIdentifiers: vi.fn(),
    applyOfficialList: vi.fn(),
    ...methods
  } as never;
}

function formOf(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}

describe('loadOfficialList', () => {
  it('reads nothing for an admin who may not confirm nominations', async () => {
    const writer = writerWith({});
    const access = { admitted: true, permissions: ['project.edit_entities' as const] };
    expect(await loadOfficialList(writer, access, new URLSearchParams())).toEqual({ mayConfirm: false, list: null });
    expect(writer.getOfficialListData).not.toHaveBeenCalled();
  });

  it('reads the election the URL names', async () => {
    const data = { election: { id: ID } };
    const writer = writerWith({ getOfficialListData: vi.fn().mockResolvedValue({ type: 'success', data }) });
    expect(await loadOfficialList(writer, ACCESS, new URLSearchParams({ election: ID }))).toEqual({
      mayConfirm: true,
      list: data
    });
    expect(writer.getOfficialListData).toHaveBeenCalledWith(ID);
  });

  it('tells a project without elections from an unknown election', async () => {
    const writer = writerWith({ getOfficialListData: vi.fn().mockResolvedValue({ type: 'not-found' }) });
    expect(await loadOfficialList(writer, ACCESS, new URLSearchParams())).toEqual({ mayConfirm: true, list: null });
    for (const election of [ID, 'x'])
      await expect(loadOfficialList(writer, ACCESS, new URLSearchParams({ election }))).rejects.toMatchObject({
        status: 404
      });
  });
});

describe('matchListIdentifiers', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    { kind: 'sub', values: '[]' },
    { kind: 'other', values: 'x' },
    { kind: 'other', values: JSON.stringify(['a'.repeat(65)]) },
    { kind: 'birth_date', values: '["37"]', election: 'x' }
  ] as Array<Record<string, string>>)('refuses %j', async (fields) => {
    const writer = writerWith({});
    expect(await matchListIdentifiers(writer, formOf(fields))).toMatchObject({ status: 400 });
    expect(writer.matchIdentifiers).not.toHaveBeenCalled();
  });

  it('passes the election an age is counted on', async () => {
    const matchIdentifiers = vi.fn().mockResolvedValue({ type: 'success', matches: [], unidentified: [] });
    const reply = await matchListIdentifiers(
      writerWith({ matchIdentifiers }),
      formOf({ kind: 'birth_date', values: '["37"]', election: ID })
    );
    expect(reply).toEqual({ type: 'matched', matches: [], unidentified: [] });
    expect(matchIdentifiers).toHaveBeenCalledWith('birth_date', ['37'], ID);
  });

  it('logs no identifier when the look-up fails', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const writer = writerWith({ matchIdentifiers: vi.fn().mockResolvedValue({ type: 'failure', code: 'XX000' }) });
    const reply = await matchListIdentifiers(writer, formOf({ kind: 'other', values: '["010190-999X"]' }));
    expect(reply).toMatchObject({ status: 500 });
    expect(JSON.stringify([logged.mock.calls, reply])).not.toContain('999X');
  });
});

describe('applyList', () => {
  const change = { action: 'confirm', id: ID, version: '2026-01-01T00:00:00+00:00' };

  it('names the change that kept its batch from being written', async () => {
    const writer = writerWith({
      applyOfficialList: vi.fn().mockResolvedValue({ type: 'refused', index: 0, reason: 'changed' })
    });
    expect(await applyList(writer, formOf({ changes: JSON.stringify([change]) }))).toMatchObject({
      status: 422,
      data: { type: 'refused', index: 0, reason: 'changed' }
    });
  });

  it.each(['[]', JSON.stringify([{ ...change, action: 'delete' }]), JSON.stringify(Array(501).fill(change))])(
    'refuses changes of another shape or number',
    async (changes) => {
      const writer = writerWith({});
      expect(await applyList(writer, formOf({ changes }))).toMatchObject({ status: 400 });
      expect(writer.applyOfficialList).not.toHaveBeenCalled();
    }
  );
});
