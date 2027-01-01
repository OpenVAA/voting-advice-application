import {
  NominationActionsSchema,
  OFFICIAL_LIST_MAX_CHANGES,
  OFFICIAL_LIST_MAX_ROWS,
  OFFICIAL_LIST_MAX_VALUE_LENGTH,
  OfficialListChangeSchema
} from '@openvaa/app-shared';
import { z } from 'zod';
import { NOT_PREVIEWED } from './notPreviewed';
import { IdSchema } from '../schemas';
import type { CommandRegistry } from '../command.type';

const IdentifierValuesSchema = z.array(z.string().max(OFFICIAL_LIST_MAX_VALUE_LENGTH)).max(OFFICIAL_LIST_MAX_ROWS);

/** The Commands that settle nominations: the pending tasks, and the comparison with an official list. */
export const NOMINATION_REVIEW_COMMANDS = {
  resolvePendingTasks: {
    description:
      'Settle pending tasks: link, create, confirm or refuse requested parties and nominations, and answer name changes.',
    payload: z.strictObject({ actions: NominationActionsSchema }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  matchIdentifiers: {
    description: 'Tell which candidates the personal identifiers of an official list belong to.',
    payload: z.discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('birth_date'), electionId: IdSchema, values: IdentifierValuesSchema }),
      z.strictObject({ kind: z.literal('other'), values: IdentifierValuesSchema })
    ]),
    effect: 'read',
    programUse: { tool: false, reason: 'It takes personal identifiers, which stay out of a program’s conversation.' }
  },
  applyOfficialList: {
    description: 'Make the nominations agree with an official list, all of the given changes or none.',
    payload: z.strictObject({ changes: z.array(OfficialListChangeSchema).min(1).max(OFFICIAL_LIST_MAX_CHANGES) }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  }
} as const satisfies CommandRegistry;
