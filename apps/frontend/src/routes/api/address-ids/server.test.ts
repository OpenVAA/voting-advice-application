import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from './+server';

const getIdsOfShortIds = vi.hoisted(() => vi.fn<(shortIds: Array<string>) => Promise<Record<string, string>>>());
const createDataProvider = vi.hoisted(() => vi.fn(() => ({ getIdsOfShortIds })));
vi.mock('#lib/api/dataProvider.ts', () => ({ createDataProvider }));

const locals = { projectId: 'p1' };

function ask(search: string): Promise<Response> {
  return GET({ fetch, locals, url: new URL(`https://vaa.example.org/api/address-ids${search}`) } as never);
}

beforeEach(() => {
  createDataProvider.mockClear();
  getIdsOfShortIds.mockReset().mockResolvedValue({ '123': 'id-1' });
});

describe('GET /api/address-ids', () => {
  it('answers the ids with the request’s own session and project, and is not kept by a cache', async () => {
    const response = await ask('?id=123&id=3Z7N');
    await expect(response.json()).resolves.toEqual({ '123': 'id-1' });
    expect(getIdsOfShortIds).toHaveBeenCalledExactlyOnceWith(['123', '3z7n']);
    expect(createDataProvider).toHaveBeenCalledExactlyOnceWith({ fetch, locals });
    expect(response.headers.get('cache-control')).toBe('private, no-store');
  });

  it.each(['', '?id=124', '?id=results'])('reads nothing for %j', async (search) => {
    await expect((await ask(search)).json()).resolves.toEqual({});
    expect(createDataProvider).not.toHaveBeenCalled();
  });

  it('refuses more than an address holds', async () => {
    await expect(ask(`?${Array(11).fill('id=123').join('&')}`)).rejects.toMatchObject({ status: 400 });
  });
});
