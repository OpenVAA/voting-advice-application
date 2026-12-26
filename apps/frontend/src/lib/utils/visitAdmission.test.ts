import { beforeEach, describe, expect, it, vi } from 'vitest';
import { admitVisit } from './visitAdmission';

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

describe('admitVisit', () => {
  it('counts a visit once in a tab, for each project', async () => {
    startVoterSession.mockResolvedValue(true);
    await expect(admitVisit()).resolves.toBe(true);
    await expect(admitVisit()).resolves.toBe(true);
    expect(startVoterSession).toHaveBeenCalledTimes(1);

    page.data.projectId = 'B';
    await admitVisit();
    expect(startVoterSession).toHaveBeenCalledTimes(2);
  });

  it('asks again after a visit that was not let in', async () => {
    startVoterSession.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await expect(admitVisit()).resolves.toBe(false);
    await expect(admitVisit()).resolves.toBe(true);
  });
});
