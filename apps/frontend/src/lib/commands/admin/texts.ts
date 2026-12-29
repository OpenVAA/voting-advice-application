import { z } from 'zod';
import { NOT_PREVIEWED } from './notPreviewed';
import { jsonVersionSchema } from '../schemas';
import type { CommandRegistry } from '../command.type';

/** The Commands on the applications' texts. */
export const TEXT_COMMANDS = {
  saveText: {
    description:
      'Save the project’s own wording of one text of the applications. An empty or shipped wording returns the language to the shipped one.',
    payload: z.strictObject({
      key: z.string(),
      /** The edited texts by locale. */
      values: z.record(z.string(), z.string()),
      /** The project's own texts the edit was made on, null where it had none. */
      expectedVersion: jsonVersionSchema(z.record(z.string(), z.string().nullable()))
    }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  removeUnusedTexts: {
    description: 'Remove the project’s texts of keys that the applications no longer have.',
    payload: z.strictObject({ keys: z.array(z.string()).min(1) }),
    effect: 'delete',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  }
} as const satisfies CommandRegistry;
