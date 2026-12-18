/**
 * `adminFormAction`: the admin gate runs before the form is read and before the writer is built, a refusal is answered without calling the handler, and an admitted caller's handler gets the event, the posted form and a writer.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({
  requireAdminIdentity: vi.fn(),
  createAdminWriter: vi.fn()
}));

vi.mock('./requireAdminIdentity', () => ({ requireAdminIdentity: mocks.requireAdminIdentity }));
vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: mocks.createAdminWriter }));

const { adminFormAction } = await import('./requireAdminAction');

function eventOf(order: Array<string>, form: FormData): RequestEvent {
  return {
    fetch,
    locals: {},
    request: {
      formData: async () => {
        order.push('formData');
        return form;
      }
    }
  } as unknown as RequestEvent;
}

beforeEach(() => {
  mocks.requireAdminIdentity.mockReset();
  mocks.createAdminWriter.mockReset();
});

describe('adminFormAction', () => {
  it.each([
    ['unauthenticated', 401, 'Authentication required'],
    ['forbidden', 403, 'Administrator access required']
  ])(
    'answers an %s caller with %i before the form is read, the writer built or the handler run',
    async (outcome, status, error) => {
      const order: Array<string> = [];
      mocks.requireAdminIdentity.mockImplementation(async () => {
        order.push('gate');
        return { outcome };
      });
      const handler = vi.fn();
      const answer = await adminFormAction(handler)(eventOf(order, new FormData()));
      expect(answer).toMatchObject({ status, data: { type: 'error', error } });
      expect(order).toEqual(['gate']);
      expect(mocks.createAdminWriter).not.toHaveBeenCalled();
      expect(handler).not.toHaveBeenCalled();
    }
  );

  it('gives an admitted caller’s handler the event, the posted form and a writer, and answers what it answers', async () => {
    const order: Array<string> = [];
    const writer = {};
    mocks.requireAdminIdentity.mockImplementation(async () => {
      order.push('gate');
      return { outcome: 'allowed' };
    });
    mocks.createAdminWriter.mockImplementation(() => {
      order.push('writer');
      return writer;
    });
    const form = new FormData();
    const event = eventOf(order, form);
    const handler = vi.fn(async () => ({ type: 'done' as const }));
    expect(await adminFormAction(handler)(event)).toEqual({ type: 'done' });
    expect(order).toEqual(['gate', 'formData', 'writer']);
    expect(handler).toHaveBeenCalledWith(event, form, writer);
    expect(mocks.createAdminWriter).toHaveBeenCalledWith({ fetch: event.fetch, locals: event.locals });
  });
});
