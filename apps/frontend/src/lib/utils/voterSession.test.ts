import { beforeEach, describe, expect, it, vi } from 'vitest';
import { admitVoterSession } from './voterSession';

const { startVoterSession, page } = vi.hoisted(() => ({
  startVoterSession: vi.fn(),
  page: { data: { projectId: 'A' } }
}));
vi.mock('#lib/api/dataProvider.ts', () => ({ createDataProvider: () => ({ startVoterSession }) }));
vi.mock('$app/state', () => ({ page }));

beforeEach(() => {
  sessionStorage.clear();
  startVoterSession.mockReset();
  page.data.projectId = 'A';
});

describe('admitVoterSession', () => {
  it('counts a visit once in a tab, for each project', async () => {
    startVoterSession.mockResolvedValue(true);
    await expect(admitVoterSession()).resolves.toBe(true);
    await expect(admitVoterSession()).resolves.toBe(true);
    expect(startVoterSession).toHaveBeenCalledTimes(1);

    page.data.projectId = 'B';
    await admitVoterSession();
    expect(startVoterSession).toHaveBeenCalledTimes(2);
  });

  it('asks again after a visit that was not let in', async () => {
    startVoterSession.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await expect(admitVoterSession()).resolves.toBe(false);
    await expect(admitVoterSession()).resolves.toBe(true);
  });
});
