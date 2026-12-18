/**
 * The answer contract of `support-notify`: every answer, on every path, is a body of one member, `status`, holding one of the listed words. No answer can carry a recipient, an address, a message or a reference.
 *
 * Every fake key is built by concatenation, so no literal in this file has the shape of a real key.
 */

import { describe, expect, it } from 'vitest';
import { handleNotify, NOTIFY_ANSWER_STATUSES } from './notify.ts';
import { EMPTY_MAIL_SETTINGS } from '../_shared/mailTemplates.ts';
import type { NotifyDeps } from './notify.ts';

const SECRET = 'sb_' + 'secret_' + 'contractKey0123456789';
const PROJECT = '00000000-0000-4000-8000-0000000000a2';
const TICKET_ID = '00000000-0000-4000-8000-0000000000b2';
const RECIPIENT = 'recipient-admin@example.test';

const SEND = {
  state: 'send',
  project_id: PROJECT,
  recipients: [RECIPIENT],
  waiting: 0,
  ticket: {
    id: TICKET_ID,
    reference: 'ABCD2345',
    category: 'other',
    message: 'A message',
    reply_email: 'reporter@example.test',
    reply_verified: true,
    app: null,
    route_id: null,
    locale: null,
    build: null,
    entity_type: null,
    entity_id: null,
    created_at: '2026-12-18T10:00:00+00:00'
  }
};

/** Fake effects, each overridable. */
function deps(overrides: Partial<NotifyDeps> = {}): NotifyDeps {
  return {
    presentedKeys: [SECRET],
    serviceRoleKeys: () => [SECRET],
    claim: async () => SEND,
    release: async () => undefined,
    markSent: async () => undefined,
    served: async () => ({
      served: true,
      projectId: PROJECT,
      origin: 'https://a.example.test',
      adminOrigin: 'https://b.example.test'
    }),
    mailSettings: async () => EMPTY_MAIL_SETTINGS,
    send: async () => undefined,
    log: () => undefined,
    ...overrides
  };
}

/** A body naming the ticket. */
async function readTicketBody(): Promise<unknown> {
  return { ticket_id: TICKET_ID };
}

const PATHS: ReadonlyArray<[string, () => Promise<unknown>, NotifyDeps, number]> = [
  ['no key', readTicketBody, deps({ presentedKeys: [] }), 401],
  [
    'unreadable keys',
    readTicketBody,
    deps({
      serviceRoleKeys: () => {
        throw new Error('unset');
      }
    }),
    500
  ],
  ['a body that is not JSON', async () => Promise.reject(new SyntaxError('x')), deps(), 400],
  ['no ticket id', async () => ({}), deps(), 400],
  ['a claim that throws', readTicketBody, deps({ claim: async () => Promise.reject(new Error('x')) }), 500],
  ['an unknown ticket', readTicketBody, deps({ claim: async () => ({ state: 'done' }) }), 200],
  ['a done claim', readTicketBody, deps({ claim: async () => ({ state: 'done', project_id: PROJECT }) }), 200],
  [
    'a claim with no recipient',
    readTicketBody,
    deps({ claim: async () => ({ state: 'no-recipient', project_id: PROJECT }) }),
    200
  ],
  ['a deferred claim', readTicketBody, deps({ claim: async () => ({ state: 'deferred', project_id: PROJECT }) }), 200],
  [
    'a claim answer out of shape',
    readTicketBody,
    deps({ claim: async () => ({ state: 'send', project_id: PROJECT }) }),
    500
  ],
  ['an unserved project', readTicketBody, deps({ served: async () => ({ served: false }) }), 200],
  ['an undecidable project', readTicketBody, deps({ served: async () => Promise.reject(new Error('x')) }), 500],
  ['a sent mail', readTicketBody, deps(), 200],
  ['a failed mail', readTicketBody, deps({ send: async () => Promise.reject(new Error('x')) }), 200]
];

describe('the answers of support-notify', () => {
  it.each(PATHS)('answer %s with one listed status and nothing else', async (_, readBody, effects, status) => {
    const answer = await handleNotify(readBody, effects);
    expect(answer.status).toBe(status);
    expect(Object.keys(answer)).toEqual(['status', 'body']);
    expect(Object.keys(answer.body)).toEqual(['status']);
    expect(NOTIFY_ANSWER_STATUSES).toContain(answer.body.status);
    const json = JSON.stringify(answer);
    expect(json).not.toContain('@');
    expect(json).not.toContain('ABCD2345');
  });

  it('lists every status an answer can carry, each a short word', () => {
    expect([...NOTIFY_ANSWER_STATUSES].sort()).toEqual(
      [
        'bad-request',
        'deferred',
        'done',
        'failed',
        'internal',
        'no-recipient',
        'not-served',
        'sent',
        'unauthorized'
      ].sort()
    );
  });
});
