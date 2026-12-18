import { ENTITY_TYPE } from '@openvaa/data';
import { z } from 'zod';
import { LocalizedStringSchema } from './localizedString.schema';

/**
 * The support ticket vocabulary shared by the browser, the Admin App and the database: the categories, the failure codes and the context keys `public.file_support_ticket` takes, the caps it enforces, and the answers of the admin queue functions.
 *
 * The three closed lists are restated in SQL as one-line constants of `file_support_ticket`, each marked `-- parity:`, and a frontend unit test holds them equal to the lists here.
 */

/** The categories a ticket is filed under, in the order of `file_support_ticket`. */
export const SUPPORT_TICKET_CATEGORIES = [
  'sign-in',
  'registration',
  'profile',
  'nominations',
  'results',
  'technical-error',
  'accessibility',
  'other'
] as const;

/** A ticket's category. */
export type SupportTicketCategory = (typeof SUPPORT_TICKET_CATEGORIES)[number];

/** The failing screens a ticket can be filed from, as the context's `failure` names them. */
export const SUPPORT_TICKET_FAILURES = [
  'read-failure',
  'identity-provider',
  'email-sent',
  'sign-in',
  'password-reset'
] as const;

/** The failing screen a ticket was filed from. */
export type SupportTicketFailure = (typeof SUPPORT_TICKET_FAILURES)[number];

/** The keys a ticket's context may hold, in the order of `file_support_ticket`. */
export const SUPPORT_TICKET_CONTEXT_KEYS = [
  'app',
  'route_id',
  'locale',
  'build',
  'app_version',
  'viewport',
  'client_time',
  'election_ids',
  'constituency_ids',
  'error_status',
  'failure',
  'client_errors',
  'signed_in',
  'has_password'
] as const;

/** The statuses of a ticket. */
export const SUPPORT_TICKET_STATUSES = ['open', 'resolved', 'spam'] as const;

/** A ticket's status. */
export type SupportTicketStatus = (typeof SUPPORT_TICKET_STATUSES)[number];

/** The notification states of a ticket; a row's NULL means no notification has been attempted. */
export const SUPPORT_TICKET_NOTIFY_STATES = ['sending', 'sent', 'no-recipient', 'deferred', 'failed'] as const;

/** A ticket's notification state. */
export type SupportTicketNotifyState = (typeof SUPPORT_TICKET_NOTIFY_STATES)[number];

/** The apps a ticket can be filed from. */
export const SUPPORT_TICKET_APPS = ['voter', 'contestant', 'admin'] as const;

/** The longest message, in characters. */
export const SUPPORT_MESSAGE_MAX = 4000;

/** The most bytes a context may take in PostgreSQL's `jsonb::text` form. */
export const SUPPORT_CONTEXT_MAX_BYTES = 4096;

/** The longest reply address, in characters. */
export const SUPPORT_REPLY_EMAIL_MAX = 254;

/** The longest user agent, in characters. */
export const SUPPORT_USER_AGENT_MAX = 512;

/** The most election or constituency ids, and the most client error reports, a context holds. */
export const SUPPORT_CONTEXT_LIST_MAX = 5;

/** The kinds of a client error report, as the client error reporter names them. */
export const SUPPORT_CLIENT_ERROR_KINDS = ['error', 'rejection', 'navigation'] as const;

/** A uuid in any case, as the database's own check reads one. */
const IdSchema = z.guid();

/**
 * One client error report as the client error reporter sent it: its kind, route id, build, the status of a navigation error and the scrubbed error. The limits are the reporter's own.
 */
const SupportClientErrorSchema = z.strictObject({
  kind: z.enum(SUPPORT_CLIENT_ERROR_KINDS),
  routeId: z.string().max(200).nullable(),
  build: z.string().max(64),
  status: z.number().int().min(500).max(599).optional(),
  error: z.strictObject({
    type: z.string().max(64),
    message: z.string().max(300).optional(),
    frames: z.array(z.string().max(256)).max(5)
  })
});

/**
 * The context a ticket is filed with: every key optional, no other key admitted. It names where and in what state the form was opened, never a full URL, a query, a token, an answer or a match.
 */
export const SupportTicketContextSchema = z.strictObject({
  app: z.enum(SUPPORT_TICKET_APPS).optional(),
  route_id: z.string().max(200).optional(),
  locale: z.string().max(16).optional(),
  build: z.string().max(64).optional(),
  app_version: z.string().max(32).optional(),
  viewport: z
    .string()
    .regex(/^\d{1,5}x\d{1,5}$/)
    .optional(),
  client_time: z.iso.datetime().optional(),
  election_ids: z.array(IdSchema).max(SUPPORT_CONTEXT_LIST_MAX).optional(),
  constituency_ids: z.array(IdSchema).max(SUPPORT_CONTEXT_LIST_MAX).optional(),
  error_status: z.number().int().min(400).max(599).optional(),
  failure: z.enum(SUPPORT_TICKET_FAILURES).optional(),
  client_errors: z.array(SupportClientErrorSchema).max(SUPPORT_CONTEXT_LIST_MAX).optional(),
  signed_in: z.boolean().optional(),
  has_password: z.boolean().optional()
});

/** A ticket's context. */
export type SupportTicketContext = z.infer<typeof SupportTicketContextSchema>;

/** One client error report of a context. */
export type SupportClientError = z.infer<typeof SupportClientErrorSchema>;

/**
 * The UTF-8 byte length of a value in PostgreSQL's `jsonb::text` form: JSON with one space after every `:` and `,` outside strings.
 *
 * `file_support_ticket` caps a context at {@link SUPPORT_CONTEXT_MAX_BYTES} measured this way, so the browser can keep a context inside the cap before sending it. Key order does not change the length, and an `undefined` member is left out as `JSON.stringify` leaves it out.
 * @param value - A JSON value.
 * @returns The byte length of its text form.
 */
export function supportContextBytes(value: unknown): number {
  return new TextEncoder().encode(jsonbText(value)).length;
}

/**
 * A value in PostgreSQL's `jsonb::text` form, key order aside.
 * @param value - A JSON value.
 * @returns Its text.
 */
function jsonbText(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return `[${value.map(jsonbText).join(', ')}]`;
  if (typeof value === 'object') {
    const members = Object.entries(value as Record<string, unknown>)
      .filter(([, member]) => member !== undefined)
      .map(([key, member]) => `${JSON.stringify(key)}: ${jsonbText(member)}`);
    return `{${members.join(', ')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** A version: an `updated_at` string as PostgREST delivered it. */
const VersionSchema = z.string().min(1);

/** An entity a ticket names: its type, id and name, a candidate's as one string and another entity's localized, null when the entity is gone. */
const SupportTicketEntitySchema = z.strictObject({
  type: z.enum(ENTITY_TYPE),
  id: z.string(),
  name: z.union([z.string(), LocalizedStringSchema]).nullable()
});

/**
 * One ticket as `admin_support_tickets` and `admin_support_tickets_across` answer it.
 *
 * The context is read as stored, a JSON object, rather than through {@link SupportTicketContextSchema}: the database checks fewer of its values than the schema does, and one stored ticket must not make a whole page unreadable.
 */
export const SupportTicketRowSchema = z.strictObject({
  id: z.string(),
  reference: z.string(),
  version: VersionSchema,
  created_at: z.string(),
  status: z.enum(SUPPORT_TICKET_STATUSES),
  category: z.enum(SUPPORT_TICKET_CATEGORIES),
  message: z.string().nullable(),
  reply_email: z.string().nullable(),
  reply_verified: z.boolean(),
  reporter_signed_in: z.boolean(),
  entity: SupportTicketEntitySchema.nullable(),
  context: z.record(z.string(), z.unknown()),
  user_agent: z.string().nullable(),
  notified_at: z.string().nullable(),
  notify_state: z.enum(SUPPORT_TICKET_NOTIFY_STATES).nullable(),
  resolved_at: z.string().nullable(),
  resolution_note: z.string().nullable(),
  purged: z.boolean()
});

/** One page of a project's tickets, as `admin_support_tickets` answers it. */
export const SupportTicketsPageSchema = z.strictObject({
  rows: z.array(SupportTicketRowSchema),
  total: z.number().int().nonnegative(),
  may_resolve: z.boolean(),
  opted_in: z.boolean(),
  may_opt_in: z.boolean(),
  default_locale: z.string()
});

/** One page of tickets over many projects, as `admin_support_tickets_across` answers it. */
export const SupportTicketsAcrossPageSchema = z.strictObject({
  rows: z.array(z.strictObject({ project_id: z.string(), ticket: SupportTicketRowSchema })),
  total: z.number().int().nonnegative(),
  projects: z.array(
    z.strictObject({ id: z.string(), name: z.string(), default_locale: z.string(), may_resolve: z.boolean() })
  )
});

/** The outcomes of one item of `admin_resolve_support_tickets`. */
export const SUPPORT_RESOLVE_OUTCOMES = ['done', 'changed', 'missing'] as const;

/** The result of one item of `admin_resolve_support_tickets`. */
export const SupportResolveResultSchema = z.strictObject({
  id: z.string(),
  outcome: z.enum(SUPPORT_RESOLVE_OUTCOMES)
});

/** The answer of `admin_resolve_support_tickets`: one result per item, in the items' order. */
export const SupportResolveReplySchema = z.array(SupportResolveResultSchema);

/** The answer of `file_support_ticket`. */
export const FileSupportTicketReplySchema = z.strictObject({ reference: z.string().min(1) });

/** One ticket of the queue. */
export type SupportTicketRow = z.infer<typeof SupportTicketRowSchema>;
/** One page of a project's tickets. */
export type SupportTicketsPage = z.infer<typeof SupportTicketsPageSchema>;
/** One page of tickets over many projects. */
export type SupportTicketsAcrossPage = z.infer<typeof SupportTicketsAcrossPageSchema>;
/** The result of one resolve item. */
export type SupportResolveResult = z.infer<typeof SupportResolveResultSchema>;
