import { describe, expect, it } from 'vitest';
import { FileSupportTicketReplySchema, supportContextBytes, SupportTicketContextSchema } from './supportTicket.schema';

/** A context holding every key, each with a value the schema admits. */
const FULL_CONTEXT = {
  app: 'contestant',
  route_id: '/contestant/(protected)/profile',
  locale: 'fi',
  build: 'abc123',
  app_version: '2.0.0',
  viewport: '390x844',
  client_time: '2026-12-18T10:00:00.000Z',
  election_ids: ['dddddddd-dddd-dddd-dddd-000000000001'],
  constituency_ids: ['dddddddd-dddd-dddd-dddd-000000000009'],
  error_status: 500,
  failure: 'read-failure',
  client_errors: [
    {
      kind: 'error',
      routeId: '/',
      build: 'abc123',
      error: { type: 'TypeError', message: 'x is not a function', frames: ['f /app.js:1:2'] }
    }
  ],
  signed_in: true,
  has_password: false
};

/**
 * The text PostgreSQL printed for one context, `select '<the context below>'::jsonb::text` on the local database: its keys in jsonb's own order, a space after every `:` and `,` outside strings.
 */
const POSTGRES_TEXT =
  '{"app": "contestant", "build": "abc123", "locale": "fi", "failure": "read-failure", "route_id": "/contestant/(protected)/profile", "viewport": "390x844", "signed_in": true, "client_time": "2026-12-18T10:00:00.000Z", "election_ids": ["dddddddd-dddd-dddd-dddd-000000000001"], "error_status": 500, "has_password": false, "client_errors": [{"kind": "error", "build": "abc123", "error": {"type": "TypeError", "frames": ["f /app.js:1:2"], "message": "x is not a function, said ä: \\"ok\\""}, "routeId": "/"}]}';

/** The context POSTGRES_TEXT is the text of, in the order the browser builds it. */
const POSTGRES_CONTEXT = {
  app: 'contestant',
  route_id: '/contestant/(protected)/profile',
  locale: 'fi',
  build: 'abc123',
  viewport: '390x844',
  client_time: '2026-12-18T10:00:00.000Z',
  election_ids: ['dddddddd-dddd-dddd-dddd-000000000001'],
  error_status: 500,
  failure: 'read-failure',
  client_errors: [
    {
      kind: 'error',
      routeId: '/',
      build: 'abc123',
      error: { type: 'TypeError', message: 'x is not a function, said ä: "ok"', frames: ['f /app.js:1:2'] }
    }
  ],
  signed_in: true,
  has_password: false
};

describe('SupportTicketContextSchema', () => {
  it('parses a context holding every key', () => {
    expect(SupportTicketContextSchema.safeParse(FULL_CONTEXT).success).toBe(true);
  });

  it('parses an empty context', () => {
    expect(SupportTicketContextSchema.safeParse({}).success).toBe(true);
  });

  it.each([
    ['an unknown key', { user_id: 'u1' }],
    ['an unknown app', { app: 'robot' }],
    [
      'six election ids',
      { election_ids: Array.from({ length: 6 }, (_, i) => `dddddddd-dddd-dddd-dddd-00000000000${i}`) }
    ],
    ['an error status outside 400 to 599', { error_status: 302 }],
    ['a route id of 201 characters', { route_id: `/${'a'.repeat(200)}` }],
    ['an unknown failure', { failure: 'meltdown' }],
    ['a viewport that is not width x height', { viewport: 'wide' }],
    ['a client time that is not ISO', { client_time: 'yesterday' }],
    [
      'a client error report with a key of its own',
      { client_errors: [{ ...FULL_CONTEXT.client_errors[0], url: '/x' }] }
    ]
  ])('refuses %s', (_name, context) => {
    expect(SupportTicketContextSchema.safeParse(context).success).toBe(false);
  });
});

describe('supportContextBytes', () => {
  it('counts a space after every colon and comma', () => {
    expect(supportContextBytes({ a: 1, b: [1, 2] })).toBe('{"a": 1, "b": [1, 2]}'.length);
  });

  it('adds no space for a colon or a comma inside a string', () => {
    expect(supportContextBytes({ a: 'x: y, z' })).toBe('{"a": "x: y, z"}'.length);
  });

  it('counts a two-byte character as two bytes', () => {
    expect(supportContextBytes({ a: 'ä' })).toBe('{"a": "ä"}'.length + 1);
  });

  it('leaves out an undefined member', () => {
    expect(supportContextBytes({ a: 1, b: undefined })).toBe('{"a": 1}'.length);
  });

  it('equals the length of the text PostgreSQL prints for the same context', () => {
    expect(supportContextBytes(POSTGRES_CONTEXT)).toBe(new TextEncoder().encode(POSTGRES_TEXT).length);
  });
});

describe('FileSupportTicketReplySchema', () => {
  it('parses a filing reply and refuses one without a reference', () => {
    expect(FileSupportTicketReplySchema.safeParse({ reference: 'AB12CD34' }).success).toBe(true);
    expect(FileSupportTicketReplySchema.safeParse({}).success).toBe(false);
  });
});
