import { MailingTemplatesSchema, MASS_MAIL_MAX_LENGTH, MAX_MAILING_IDS } from '@openvaa/app-shared';
import { z } from 'zod';
import { contestantsSchema } from './contestants';
import { NOT_PREVIEWED } from './notPreviewed';
import { IdSchema, RowSchema, VersionSchema } from '../schemas';
import type { CommandRegistry } from '../command.type';

const TemplatesSchema = MailingTemplatesSchema.refine((templates) =>
  Object.values(templates).every(
    ({ subject, body }) => subject.length <= MASS_MAIL_MAX_LENGTH.subject && body.length <= MASS_MAIL_MAX_LENGTH.body
  )
);

/** One recipient's copy, by the person's place among those the preview names. */
const CopySchema = RowSchema.extend({ recipient: z.int().min(0) });

/** The Commands on the mails sent to many contestants. */
export const MAILING_COMMANDS = {
  createMailing: {
    description:
      'Start a draft of a mail to the given candidates or parties, or to everyone a search of the list finds when the mail is sent.',
    payload: z.strictObject({
      recipients: z.union([contestantsSchema(MAX_MAILING_IDS), z.strictObject({ query: z.string() })])
    }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  saveMailing: {
    description: 'Save the subject and the body of a drafted mail in each language.',
    payload: z.strictObject({ id: IdSchema, expectedVersion: VersionSchema, templates: TemplatesSchema }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  previewMailing: {
    description: 'Count whom a drafted mail goes to now, and show one recipient’s copy.',
    payload: CopySchema,
    effect: 'read',
    programUse: { tool: false, reason: 'It is for a mail to contestants, which no program can send.' }
  },
  testMailing: {
    description: 'Mail one recipient’s copy of a drafted mail to the administrator.',
    payload: CopySchema,
    effect: 'send',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  startMailing: {
    description: 'Send a drafted mail to the recipients its preview counted.',
    payload: RowSchema.extend({
      preview: z.strictObject({ digest: z.string(), updated_at: VersionSchema, recipients: z.int().min(0) })
    }),
    effect: 'send',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  stopMailing: {
    description: 'Stop a mail that is being sent. What was sent stays sent.',
    payload: RowSchema,
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  continueMailing: {
    description: 'Go on with the sending of a mail that has stood still. Nobody gets a second copy.',
    payload: RowSchema,
    effect: 'send',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  deleteMailing: {
    description: 'Delete a drafted mail.',
    payload: RowSchema,
    effect: 'delete',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  }
} as const satisfies CommandRegistry;
