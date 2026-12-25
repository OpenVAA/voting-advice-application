/**
 * The actions that send or copy a contestant's link: the target and the kind of link a form names, the notice of each kind, and the refusals.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { contestantLinkActions } from './contestantLinks';
import type { RequestEvent } from '@sveltejs/kit';

const writer = { sendLink: vi.fn(), copyLink: vi.fn() };
vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: () => writer }));
vi.mock('#lib/server/admin/requireAdminIdentity.ts', () => ({
  requireAdminIdentity: async () => ({ outcome: 'allowed' })
}));

const ID = '00000000-0000-4000-8000-000000000001';
const USER = '00000000-0000-4000-8000-000000000002';
const actions = contestantLinkActions(() => ({ type: 'candidate', id: ID }));

function post(action: keyof typeof actions, fields: Record<string, string>, of = actions) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return of[action]({ fetch, locals: {}, request: { formData: async () => form } } as unknown as RequestEvent);
}

beforeEach(() => {
  writer.sendLink.mockReset().mockResolvedValue({ type: 'success', mail: 'recovery' });
  writer.copyLink.mockReset().mockResolvedValue({ type: 'success', mail: 'recovery', link: 'https://a.test/l' });
});

describe('contestantLinkActions', () => {
  it.each([
    [{ userId: USER, mail: 'recovery' }, 'resetSent'],
    [{ userId: USER, mail: 'sign-in' }, 'linkSent'],
    [{ invitationId: USER }, 'linkSent']
  ])('sends %j and says which link it was', async (target, notice) => {
    expect(await post('sendLink', target)).toEqual({ type: 'done', notice });
    expect(writer.sendLink).toHaveBeenCalledWith('candidate', ID, target);
  });

  it('answers a copied link', async () => {
    const target = { userId: USER, mail: 'recovery' };
    expect(await post('copyLink', target)).toEqual({ type: 'link', link: 'https://a.test/l' });
    expect(writer.copyLink).toHaveBeenCalledWith('candidate', ID, target);
  });

  it.each([
    {},
    { userId: USER },
    { userId: USER, mail: 'magic' },
    { userId: 'x', mail: 'recovery' },
    { invitationId: USER, mail: 'recovery' },
    { invitationId: USER, userId: USER }
  ])('refuses the form %j', async (fields) => {
    expect(await post('sendLink', fields as Record<string, string>)).toMatchObject({ status: 400 });
    expect(await post('copyLink', fields as Record<string, string>)).toMatchObject({ status: 400 });
    expect(writer.sendLink).not.toHaveBeenCalled();
    expect(writer.copyLink).not.toHaveBeenCalled();
  });

  it('refuses a request that names no contestant', async () => {
    const none = contestantLinkActions(() => null);
    expect(await post('sendLink', { userId: USER, mail: 'recovery' }, none)).toMatchObject({ status: 400 });
  });

  it('answers a refusal with its reason and a 403 as forbidden', async () => {
    writer.sendLink.mockResolvedValue({ type: 'refused', reason: 'throttled' });
    const target = { userId: USER, mail: 'sign-in' };
    expect(await post('sendLink', target)).toMatchObject({
      status: 422,
      data: { type: 'refused', reason: 'throttled' }
    });
    writer.copyLink.mockResolvedValue({ type: 'failure', status: 403 });
    expect(await post('copyLink', target)).toMatchObject({ status: 403 });
  });
});
