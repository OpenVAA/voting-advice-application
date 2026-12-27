import { z } from 'zod';
import { LocalizedStringSchema } from './localizedString.schema';

/**
 * A mass mail as the Admin App reads it: the answers of `admin_list_mailings` and `admin_get_mailing`, and of the `contestant-admin` Edge Function's operations on a draft.
 *
 * Every object is strict, so a key the producer adds without this file following is a refused answer.
 */

/** The states of a mailing: a draft being written, one being sent, one sent to everyone, and one an administrator stopped. */
export const MAILING_STATUSES = ['draft', 'sending', 'sent', 'stopped'] as const;

/** The state of a mailing. */
export type MailingStatus = (typeof MAILING_STATUSES)[number];

/** The states of a recipient: not yet tried, being sent to, sent, refused by the mail server, without a complete text in any language, no longer reached at the address, and tried by a run that ended without a report. */
export const MAILING_RECIPIENT_STATUSES = [
  'waiting',
  'sending',
  'sent',
  'failed',
  'incomplete',
  'gone',
  'unknown'
] as const;

/** The state of a recipient of a mailing. */
export type MailingRecipientStatus = (typeof MAILING_RECIPIENT_STATUSES)[number];

/** The recipients' states listed by name on a mailing's page. */
export const MAILING_PROBLEM_STATUSES = ['failed', 'incomplete', 'gone', 'unknown'] as const;

/** The variables a mail to each type of contestant can name, equal to the Edge Functions' own list. */
export const MASS_MAIL_VARIABLES = {
  candidate: [
    'candidate.first_name',
    'candidate.last_name',
    'organization.name',
    'nomination.election.name',
    'nomination.constituency.name',
    'account.email',
    'app.name',
    'app.url'
  ],
  organization: [
    'organization.name',
    'nomination.election.name',
    'nomination.constituency.name',
    'account.email',
    'app.name',
    'app.url'
  ]
} as const;

/** A variable a mass mail can name. */
export type MassMailVariable = (typeof MASS_MAIL_VARIABLES)['candidate'][number];

/** The longest subject and body of a mass mail, in characters. */
export const MASS_MAIL_MAX_LENGTH = { subject: 200, body: 10000 } as const;

/** The most contestants a mailing names; a larger group is described by a search. */
export const MAX_MAILING_IDS = 5000;

const count = z.number().int().min(0);

/** A mailing's texts, by locale. */
export const MailingTemplatesSchema = z.record(z.string(), z.strictObject({ subject: z.string(), body: z.string() }));

/** A mailing as the list shows it. */
export const MailingSummarySchema = z.strictObject({
  id: z.string(),
  /** `message` for a mail an administrator writes, `announcement` for the fixed one to invited people, which is never a draft and holds no texts. */
  kind: z.enum(['message', 'announcement']),
  entity_type: z.enum(['candidate', 'organization']),
  status: z.enum(MAILING_STATUSES),
  /** The subject by locale. */
  subject: LocalizedStringSchema,
  created_at: z.string(),
  updated_at: z.string(),
  started_at: z.string().nullable(),
  finished_at: z.string().nullable(),
  /** The address of who started it, else of who wrote it. */
  author: z.string().nullable(),
  /** Whether it is under way and has not moved for a while. */
  stalled: z.boolean().nullable(),
  counts: z.partialRecord(z.enum(MAILING_RECIPIENT_STATUSES), count)
});

/** A page of mailings. */
export const MailingListSchema = z.strictObject({ total: count, rows: z.array(MailingSummarySchema) });

/** One mailing, its group and the recipients who were not sent it. */
export const MailingSchema = MailingSummarySchema.extend({
  templates: MailingTemplatesSchema,
  group: z.union([
    z.strictObject({ ids: count }),
    z.strictObject({ query: z.string().nullable(), filters: z.record(z.string(), z.unknown()) })
  ]),
  problems: z.array(
    z.strictObject({
      entity_id: z.string(),
      first_name: z.string().nullable(),
      last_name: z.string().nullable(),
      name: LocalizedStringSchema.nullable(),
      status: z.enum(MAILING_PROBLEM_STATUSES),
      code: z.string().nullable()
    })
  )
});

/** What keeps a mailing's texts from being sent. */
export const MassMailProblemSchema = z.discriminatedUnion('code', [
  z.strictObject({ code: z.literal('default-missing'), locale: z.string() }),
  z.strictObject({ code: z.literal('half-written'), locale: z.string() }),
  z.strictObject({ code: z.literal('unknown-variable'), locale: z.string(), variable: z.string() }),
  z.strictObject({ code: z.literal('needs-account'), locale: z.string(), variable: z.string() })
]);

/** The answer of `mailing-preview`: whom the saved draft would go to now, and one recipient's copy. */
export const MailingPreviewSchema = z.strictObject({
  updated_at: z.string(),
  digest: z.string(),
  contestants: count,
  unreached: count,
  recipients: count,
  incomplete: count,
  without_account: count,
  locales: z.record(z.string(), count),
  limit: count,
  left: count,
  /** Present when the limit is the account's, for all its projects together; absent for the project's own. */
  shared: z.literal(true).optional(),
  text_problems: z.array(MassMailProblemSchema),
  people: z.array(z.strictObject({ name: z.string(), email: z.string() })),
  sample: z.strictObject({ locale: z.string(), subject: z.string(), text: z.string(), html: z.string() }).nullable()
});

/** The answer of `mailing-test`: the address the copy was mailed to. */
export const MailingTestSchema = z.strictObject({ email: z.string() });

/** The answer of `mailing-start`: how many people it is being sent to. */
export const MailingStartSchema = z.strictObject({ recipients: count });

/** A mailing's texts, by locale. */
export type MailingTemplates = z.infer<typeof MailingTemplatesSchema>;
/** A mailing as the list shows it. */
export type MailingSummary = z.infer<typeof MailingSummarySchema>;
/** A page of mailings. */
export type MailingList = z.infer<typeof MailingListSchema>;
/** One mailing, with its group and the recipients who were not sent it. */
export type Mailing = z.infer<typeof MailingSchema>;
/** A fault of a mailing's texts that keeps it from being sent. */
export type MassMailProblem = z.infer<typeof MassMailProblemSchema>;
/** Whom a draft would go to now, the faults of its texts and one recipient's copy. */
export type MailingPreview = z.infer<typeof MailingPreviewSchema>;
