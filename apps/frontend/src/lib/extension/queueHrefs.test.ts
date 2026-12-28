import { describe, expect, it, vi } from 'vitest';
import { PENDING_TASKS_QUERY } from '#lib/admin/pendingTasks/listQuery.ts';
import { parseSupportQuery } from '#lib/admin/support/listQuery.ts';
import { pendingTasksHref, supportTicketHref } from './queueHrefs';

const PROJECT = '00000000-0000-4000-8000-000000000001';
const ELECTION = '00000000-0000-4000-8000-000000000002';
const TICKET = '00000000-0000-4000-8000-000000000003';

vi.mock('#lib/i18n/init.ts', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  getLocale: () => 'fi',
  getDefaultLocale: () => 'en',
  getProjectLocales: () => ['en', 'fi']
}));

describe('pendingTasksHref', () => {
  it('addresses the queue of the project without a locale prefix, also in another locale than the default', () => {
    expect(pendingTasksHref(PROJECT)).toBe(`/admin/${PROJECT}/pending-tasks`);
  });

  it('writes the filters as the queue reads them', () => {
    const url = new URL(
      pendingTasksHref(PROJECT, { kind: 'provisional', electionId: ELECTION, q: 'Å & co' }),
      'http://a.test'
    );
    expect(url.pathname).toBe(`/admin/${PROJECT}/pending-tasks`);
    expect(PENDING_TASKS_QUERY.parse(url.searchParams)).toEqual({
      kind: 'provisional',
      election: ELECTION,
      q: 'Å & co',
      page: 1
    });
  });
});

describe('supportTicketHref', () => {
  it('opens the ticket on the project’s Support page without a locale prefix', () => {
    const url = new URL(supportTicketHref(PROJECT, TICKET), 'http://a.test');
    expect(`${url.pathname}${url.search}`).toBe(`/admin/${PROJECT}/support?ticket=${TICKET}`);
    expect(parseSupportQuery(url.searchParams)).toMatchObject({ ticket: TICKET, status: 'all' });
  });
});
