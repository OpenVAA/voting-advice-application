import { z } from 'zod';
import { SETTINGS_GROUPS } from '#lib/admin/settings/settingsFields.ts';
import { HAND_MARKED_STEPS } from '#lib/admin/setup/gettingStarted.ts';
import { SETUP_STEPS, SetupAnswersSchema } from '#lib/admin/setup/projectSetup.ts';
import { RegistrationAnswerSchema } from '#lib/admin/setup/registration.ts';
import { NOT_PREVIEWED } from './notPreviewed';
import { jsonVersionSchema } from '../schemas';
import type { CommandRegistry } from '../command.type';

/** Stored settings by their path. One without a value is not stored. */
const MembersSchema = z.array(z.strictObject({ path: z.array(z.string()), value: z.json().optional() }));

/** The Commands on the project's settings, and the one that sets an empty project up. */
export const SETTINGS_COMMANDS = {
  saveSettings: {
    description: 'Save the changed settings of one group.',
    payload: z.strictObject({
      group: z.enum(SETTINGS_GROUPS.map(({ id }) => id)),
      /** The edited values by the setting's path joined with dots; null returns a setting to its default. */
      values: z.record(z.string(), z.json()),
      /** The stored settings of the group the edit was made on. */
      expectedVersion: jsonVersionSchema(MembersSchema)
    }),
    effect: 'change',
    programUse: { tool: true }
  },
  saveSettingsGroups: {
    description: 'Save the changed settings of several groups together: all of them or none.',
    payload: z.strictObject({
      groups: z
        .array(
          z.strictObject({
            group: z.enum(SETTINGS_GROUPS.map(({ id }) => id)),
            /** As `saveSettings` takes them. */
            values: z.record(z.string(), z.json()),
            expectedVersion: jsonVersionSchema(MembersSchema)
          })
        )
        .min(1)
        .max(SETTINGS_GROUPS.length)
    }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  saveSetupStep: {
    description:
      'Save one step of the setup of a project that has no content of its own: its languages, its elections, or the arrangement of its constituencies.',
    payload: z.strictObject({ step: z.enum(SETUP_STEPS), answers: SetupAnswersSchema }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  saveRegistrationStep: {
    description:
      'Save who answers the questions in the Contestant App and how they register, or that nobody does, which closes the app.',
    payload: z.strictObject({ answer: RegistrationAnswerSchema }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  markGettingStartedStep: {
    description: 'Mark a step of getting started as completed by hand, or take the mark away.',
    payload: z.strictObject({ step: z.enum(HAND_MARKED_STEPS), done: z.boolean() }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  }
} as const satisfies CommandRegistry;
