/**
 * The pages of the mass mails on the server: who may read them, and the address of the search a mail goes to.
 */
import { log } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadMailing, loadMailings } from './mailingPages';
import type { MailingWriter } from './mailingPages';

const ADMIN = { admitted: true, permissions: null };
const MAILING = { id: 'm', entity_type: 'candidate', status: 'draft', updated_at: 'v2', group: { count: 3 } };

const writer = {
  listMailings: vi.fn(),
  getMailing: vi.fn(),
  getProjectSettings: vi.fn()
};
const asWriter = writer as unknown as MailingWriter;

beforeEach(() => {
  for (const mock of Object.values(writer)) mock.mockReset();
  writer.getMailing.mockResolvedValue({ type: 'success', mailing: MAILING });
  vi.spyOn(log, 'error').mockImplementation(() => undefined);
});

describe('the loads', () => {
  it('read nothing for a caller who is not admitted, and refuse one without the permission', async () => {
    expect(await loadMailing(asWriter, { admitted: false, permissions: null }, 'm')).toBeNull();
    expect(
      (await loadMailings(asWriter, { admitted: false, permissions: null }, new URLSearchParams())).rows
    ).toBeNull();
    await expect(loadMailing(asWriter, { admitted: true, permissions: ['feedback.read'] }, 'm')).rejects.toMatchObject({
      status: 403
    });
    expect(writer.getMailing).not.toHaveBeenCalled();
  });

  it('give the address of the search a mail goes to, and none for chosen contestants', async () => {
    expect((await loadMailing(asWriter, ADMIN, 'm'))?.search).toBeNull();
    const group = { q: 'oak', filters: { unanswered: 'all', confirmed: false } };
    writer.getMailing.mockResolvedValue({ type: 'success', mailing: { ...MAILING, group } });
    const search = (await loadMailing(asWriter, ADMIN, 'm'))?.search;
    expect(search).toMatch(/^\?/);
    expect(Object.fromEntries(new URLSearchParams(search!))).toEqual({ q: 'oak', unanswered: 'all', confirmed: 'no' });
  });

  it.each([
    ['sending', 'suspended', true],
    ['sending', 'archived', true],
    ['sending', 'active', false],
    ['sent', 'suspended', false]
  ])('tell a mailing that is %s in a project that is %s as paused: %s', async (status, projectStatus, paused) => {
    writer.getMailing.mockResolvedValue({ type: 'success', mailing: { ...MAILING, status } });
    writer.getProjectSettings.mockResolvedValue({ type: 'success', project: { status: projectStatus } });
    expect((await loadMailing(asWriter, ADMIN, 'm'))?.paused).toBe(paused);
  });

  it('answer 404 for a mailing the project does not have', async () => {
    writer.getMailing.mockResolvedValue({ type: 'not-found' });
    await expect(loadMailing(asWriter, ADMIN, 'm')).rejects.toMatchObject({ status: 404 });
  });

  it('count the pages of the list', async () => {
    writer.listMailings.mockResolvedValue({ type: 'success', list: { total: 51, rows: [] } });
    expect(await loadMailings(asWriter, ADMIN, new URLSearchParams('page=2'))).toMatchObject({ page: 2, pageCount: 2 });
  });
});
