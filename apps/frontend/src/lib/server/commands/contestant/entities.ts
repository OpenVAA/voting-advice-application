import type { ENTITY_COMMANDS } from '#lib/commands/contestant/entities.ts';
import type { CommandHandlers } from '../command.type';
import type { ContestantAppCommandContext } from './contestantAppCommandContext.type';

/** What the Commands on an entity do. */
export const entityCommands = {
  updateAnswers: ({ writer }, write) => writer.updateAnswers(write),
  updateEntityProperties: ({ writer }, write) => writer.updateEntityProperties(write),
  setEntityNominations: ({ writer }, write) => writer.setEntityNominations(write),
  requestNameChange: ({ writer }, request) => writer.requestNameChange(request)
} satisfies CommandHandlers<typeof ENTITY_COMMANDS, ContestantAppCommandContext>;
