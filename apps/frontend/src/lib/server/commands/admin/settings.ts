import { projectLocales as localesOfProject } from '#lib/admin/utils/localeNames.ts';
import { saveProjectSetup } from '#lib/server/admin/projectSetup.ts';
import { saveSettings } from '#lib/server/admin/settingsPages.ts';
import { setupOptions } from '#lib/server/admin/setupOptions.ts';
import { projectLocales } from '#lib/server/i18n/projectLocales.ts';
import type { SETTINGS_COMMANDS } from '#lib/commands/admin/settings.ts';
import type { CommandHandlers } from '../command.type';
import type { AdminCommandContext } from './adminCommandContext.type';

/**
 * The Commands on the project's settings, and the one that sets an empty project up. What each answers is at the function it calls.
 *
 * An answer with `routing` names the languages the project is now served in, since the caller's own address may no longer be.
 */
export const settingsCommands = {
  saveSettings: async ({ writer, locals }, { group, values, expectedVersion }) => {
    const reply = await saveSettings(writer, group, { values, expected: expectedVersion }, localesOfProject());
    if ('routing' in reply) forgetLocales(locals);
    return reply;
  },

  setUpProject: ({ writer, locals }, { answers }) =>
    saveProjectSetup(writer, answers, { ...setupOptions(), onLocalesSaved: () => forgetLocales(locals) })
} satisfies CommandHandlers<typeof SETTINGS_COMMANDS, AdminCommandContext>;

/** Have the next request read the project's languages anew. */
function forgetLocales({ projectId }: Pick<App.Locals, 'projectId'>): void {
  if (projectId) projectLocales.forget(projectId);
}
