import { projectLocales } from '#lib/admin/utils/localeNames.ts';
import { removeUnusedTexts, saveText } from '#lib/server/admin/textPages.ts';
import type { TEXT_COMMANDS } from '#lib/commands/admin/texts.ts';
import type { CommandHandlers } from '../command.type';
import type { AdminCommandContext } from './adminCommandContext.type';

/** The Commands on the applications' texts. What each answers is at the function it calls. */
export const textCommands = {
  saveText: ({ writer }, { key, values, expectedVersion }) =>
    saveText(writer, key, { values, expected: expectedVersion }, projectLocales()),

  removeUnusedTexts: ({ writer }, { keys }) => removeUnusedTexts(writer, keys)
} satisfies CommandHandlers<typeof TEXT_COMMANDS, AdminCommandContext>;
