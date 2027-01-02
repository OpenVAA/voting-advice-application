import { markGettingStartedStep, saveRegistrationStep, saveSetupStep } from '#lib/server/admin/projectSetup.ts';
import { saveSettings, saveSettingsGroups } from '#lib/server/admin/settingsPages.ts';
import { setupOptions } from '#lib/server/admin/setupOptions.ts';
import { projectLocales } from '#lib/server/i18n/projectLocales.ts';
import type { SETTINGS_COMMANDS } from '#lib/commands/admin/settings.ts';
import type { CommandHandlers } from '../command.type';
import type { AdminCommandContext } from './adminCommandContext.type';

/**
 * The Commands on the project's settings, those of the steps answered on the list of getting started, and the mark of a step of getting started. What each answers is at the function it calls.
 *
 * An answer with `routing` names the languages the project is now served in, since the caller's own address may no longer be.
 */
export const settingsCommands = {
  saveSettings: async ({ writer, locales }, { group, values, expectedVersion }) => {
    const reply = await saveSettings(writer, group, { values, expected: expectedVersion }, locales);
    if ('routing' in reply) projectLocales.forget(writer.projectId);
    return reply;
  },

  saveSettingsGroups: async ({ writer, locales }, { groups }) => {
    const reply = await saveSettingsGroups(
      writer,
      groups.map(({ group, values, expectedVersion }) => ({ group, values, expected: expectedVersion })),
      locales
    );
    if ('routing' in reply) projectLocales.forget(writer.projectId);
    return reply;
  },

  saveSetupStep: ({ writer }, { step, answers }) =>
    saveSetupStep(writer, step, answers, {
      ...setupOptions(),
      onLocalesSaved: () => projectLocales.forget(writer.projectId)
    }),

  saveRegistrationStep: ({ writer }, { answer }) => saveRegistrationStep(writer, answer, setupOptions()),

  markGettingStartedStep: ({ writer }, { step, done }) => markGettingStartedStep(writer, step, done)
} satisfies CommandHandlers<typeof SETTINGS_COMMANDS, AdminCommandContext>;
