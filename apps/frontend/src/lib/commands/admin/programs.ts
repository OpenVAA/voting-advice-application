import { z } from 'zod';
import { IdSchema } from '../schemas';
import type { CommandRegistry } from '../command.type';

/** The id of a program's request, which becomes a segment of the path of a call to Supabase Auth. */
export const AuthorizationIdSchema = z.string().regex(/^[A-Za-z0-9_-]+$/);

const RequestSchema = z.strictObject({ authorizationId: AuthorizationIdSchema });

const programUse = { tool: false, reason: 'Only the person may decide which programs act for them.' } as const;

/** The Commands by which an administrator decides which programs may act for them. They concern the administrator, and not the open project. */
export const PROGRAM_COMMANDS = {
  allowProgram: {
    description: 'Let the program that asked act for the administrator in the chosen projects.',
    payload: RequestSchema.extend({ projectIds: z.array(IdSchema).min(1), canChange: z.boolean() }),
    effect: 'change',
    programUse
  },
  denyProgram: {
    description: 'Refuse the program that asked to act for the administrator.',
    payload: RequestSchema,
    effect: 'change',
    programUse
  },
  removeProgram: {
    description: 'Stop letting a program act for the administrator.',
    payload: z.strictObject({ id: z.string().min(1) }),
    effect: 'delete',
    programUse
  }
} as const satisfies CommandRegistry;
