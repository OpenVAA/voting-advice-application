import { SUPPORT_TICKET_CATEGORIES } from '@openvaa/app-shared';
import { ENTITY_TYPE } from '@openvaa/data';
import { z } from 'zod';
import { IdSchema } from '../schemas';
import type { SupportTicketContext } from '@openvaa/app-shared';
import type { FileTicketOutcome } from '#lib/api/base/supportWriter.type.ts';
import type { CommandCallers, CommandRegistry, CommandResult } from '../command.type';

/**
 * What a person can do in any of the apps, whoever they are: the acts that send something to those who run the project. They run in the browser.
 */
export const APP_COMMANDS = {
  sendFeedback: {
    description: 'Send the people behind the app a rating of it from 1 to 5, a message about it, or both.',
    payload: z
      .strictObject({ rating: z.int().min(1).max(5).optional(), description: z.string().optional() })
      .refine(({ rating, description }) => rating != null || !!description, 'A rating or a description is needed'),
    effect: 'send'
  },
  fileSupportTicket: {
    description: 'Ask the people who run the project for help.',
    payload: z.strictObject({
      projectId: IdSchema,
      /** The token of this request: a retry with the same token files at most one ticket. */
      clientToken: z.string().min(1),
      category: z.enum(SUPPORT_TICKET_CATEGORIES),
      message: z.string().min(1),
      replyEmail: z.string().optional(),
      entity: z.strictObject({ type: z.enum(ENTITY_TYPE), id: z.string().min(1) }).optional(),
      context: z.custom<SupportTicketContext>((value) => typeof value === 'object' && value !== null),
      /** The value of the form's hidden trap field. */
      trap: z.string(),
      /** The milliseconds since the draft was begun. */
      fillMs: z.number(),
      /** The milliseconds after which the call is aborted. */
      timeoutMs: z.number()
    }),
    effect: 'send',
    programUse: { tool: false, reason: 'The form measures that a person fills it in.' }
  }
} as const satisfies CommandRegistry;

/** Why feedback was not stored. */
export type FeedbackRefusal = { type: 'notSent' };

/** The Commands every app's context holds. A ticket that was not filed answers the outcome as its failure. */
export type AppCommands = CommandCallers<
  typeof APP_COMMANDS,
  {
    sendFeedback: CommandResult<Record<string, never>, FeedbackRefusal>;
    fileSupportTicket: CommandResult<
      Extract<FileTicketOutcome, { type: 'filed' }>,
      Exclude<FileTicketOutcome, { type: 'filed' }>
    >;
  }
>;
