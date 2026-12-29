import { z } from 'zod';
import { RowSchema } from '../schemas';
import type { CommandRegistry } from '../command.type';

/** The Commands on what is stored about the user. */
export const USER_COMMANDS = {
  acceptTermsOfUse: {
    description: 'Record that the user accepts the terms of use of the project.',
    payload: z.strictObject({}),
    effect: 'change'
  },
  dismissNotice: {
    description: 'Hide the notice of a decision on a request the user made.',
    payload: RowSchema,
    effect: 'change'
  }
} as const satisfies CommandRegistry;
