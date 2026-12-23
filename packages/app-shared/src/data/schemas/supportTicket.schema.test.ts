import { describe, expect, it } from 'vitest';
import {
  FileSupportTicketReplySchema,
  supportContextBytes,
  SupportResolveReplySchema,
  SupportTicketContextSchema,
  SupportTicketsAcrossPageSchema,
  SupportTicketsPageSchema
} from './supportTicket.schema';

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

/** One queue row as `private.support_ticket_row` builds it. */
function row(overrides: Record<string, unknown> = {}) {
  return {
    id: 'eeeeeeee-0000-0000-0099-000000000001',
    reference: 'AAAA0001',
    version: '2026-12-18T10:00:00.123456+00:00',
    created_at: '2026-12-18T09:00:00+00:00',
    status: 'open',
    category: 'sign-in',
    message: 'Cannot sign in',
    reply_email: 'reporter@example.org',
    reply_verified: false,
    reporter_signed_in: false,
    entity: { type: 'candidate', id: 'c1', name: 'Alice Alpha' },
    context: { app: 'voter' },
    user_agent: 'UA',
    notify_claimed_at: null,
    notify_state: null,
    resolved_at: null,
    resolution_note: null,
    purged: false,
    ...overrides
  };
}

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

describe('the queue answers', () => {
  it('parse a page of a project with its envelope', () => {
    const page = {
      rows: [row(), row({ entity: null, notify_state: 'sent', notify_claimed_at: '2026-12-18T09:01:00+00:00' })],
      total: 2,
      may_resolve: true,
      opted_in: false,
      may_opt_in: true,
      default_locale: 'fi'
    };
    expect(SupportTicketsPageSchema.safeParse(page).success).toBe(true);
  });

  it('parse a row naming an organization by its localized name, and a purged row', () => {
    const page = {
      rows: [
        row({ entity: { type: 'organization', id: 'o1', name: { en: 'Party' } } }),
        row({ status: 'resolved', message: null, reply_email: null, user_agent: null, context: {}, purged: true })
      ],
      total: 2,
      may_resolve: false,
      opted_in: false,
      may_opt_in: false,
      default_locale: 'en'
    };
    expect(SupportTicketsPageSchema.safeParse(page).success).toBe(true);
  });

  it('refuse a row with a member of its own or an unknown notification state', () => {
    const envelope = { total: 1, may_resolve: true, opted_in: false, may_opt_in: false, default_locale: 'en' };
    expect(SupportTicketsPageSchema.safeParse({ ...envelope, rows: [row({ user_id: 'u1' })] }).success).toBe(false);
    expect(SupportTicketsPageSchema.safeParse({ ...envelope, rows: [row({ notify_state: 'lost' })] }).success).toBe(
      false
    );
  });

  it('parse a page across projects', () => {
    const page = {
      rows: [{ project_id: 'p1', ticket: row() }],
      total: 1,
      projects: [{ id: 'p1', name: 'Project', default_locale: 'en', may_resolve: true }]
    };
    expect(SupportTicketsAcrossPageSchema.safeParse(page).success).toBe(true);
  });

  it('parse a resolve reply and refuse an unknown outcome', () => {
    expect(SupportResolveReplySchema.safeParse([{ id: 't1', outcome: 'changed' }]).success).toBe(true);
    expect(SupportResolveReplySchema.safeParse([{ id: 't1', outcome: 'lost' }]).success).toBe(false);
  });
});
