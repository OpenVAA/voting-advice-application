import { SUPPORT_RESOLUTION_NOTE_MAX_LENGTH, SUPPORT_TICKET_STATUSES } from '@openvaa/app-shared';
import { z } from 'zod';
import { SUPPORT_TICKETS_PAGE_SIZE } from '#lib/api/adminWriter.ts';
import { NOT_PREVIEWED } from './notPreviewed';
import { IdSchema, VersionedRowSchema } from '../schemas';
import type { CommandRegistry } from '../command.type';

/** The Commands on the requests people send through the support form. */
export const SUPPORT_COMMANDS = {
  resolveTickets: {
    description:
      'Mark support requests as resolved, as spam or as open again, with a note for the other administrators.',
    payload: z.strictObject({
      tickets: z.array(VersionedRowSchema).min(1).max(SUPPORT_TICKETS_PAGE_SIZE),
      status: z.enum(SUPPORT_TICKET_STATUSES),
      note: z.string().trim().max(SUPPORT_RESOLUTION_NOTE_MAX_LENGTH).optional()
    }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  deleteTickets: {
    description: 'Delete support requests.',
    payload: z.strictObject({ ids: z.array(IdSchema).min(1).max(SUPPORT_TICKETS_PAGE_SIZE) }),
    effect: 'delete',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  setSupportNotices: {
    description: 'Choose whether the administrator is mailed about new support requests.',
    payload: z.strictObject({ wanted: z.boolean() }),
    effect: 'change',
    programUse: { tool: false, reason: 'It is about the administrator’s own mail, not the project.' }
  }
} as const satisfies CommandRegistry;
