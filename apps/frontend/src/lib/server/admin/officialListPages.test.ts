import { describe, expect, it, vi } from 'vitest';
import { loadOfficialList } from './officialListPages';
import type { OfficialListWriter } from './officialListPages';

vi.mock('#lib/i18n/index.ts', () => ({ t: (key: string) => key }));

const ID = '00000000-0000-4000-8000-000000000001';
const ACCESS = { admitted: true, permissions: ['nomination.confirm' as const] };

function writerWith(getOfficialListData = vi.fn()): OfficialListWriter {
  return { getOfficialListData };
}

describe('loadOfficialList', () => {
  it('reads nothing for an admin who may not confirm nominations', async () => {
    const writer = writerWith();
    const access = { admitted: true, permissions: ['project.edit_entities' as const] };
    expect(await loadOfficialList(writer, access, new URLSearchParams())).toEqual({ mayConfirm: false, list: null });
    expect(writer.getOfficialListData).not.toHaveBeenCalled();
  });

  it('reads the election the URL names', async () => {
    const data = { election: { id: ID } };
    const writer = writerWith(vi.fn().mockResolvedValue({ type: 'success', data }));
    expect(await loadOfficialList(writer, ACCESS, new URLSearchParams({ election: ID }))).toEqual({
      mayConfirm: true,
      list: data
    });
    expect(writer.getOfficialListData).toHaveBeenCalledWith(ID);
  });

  it('tells a project without elections from an unknown election', async () => {
    const writer = writerWith(vi.fn().mockResolvedValue({ type: 'not-found' }));
    expect(await loadOfficialList(writer, ACCESS, new URLSearchParams())).toEqual({ mayConfirm: true, list: null });
    for (const election of [ID, 'x'])
      await expect(loadOfficialList(writer, ACCESS, new URLSearchParams({ election }))).rejects.toMatchObject({
        status: 404
      });
  });
});
