import type { USER_COMMANDS } from '#lib/commands/contestant/user.ts';
import type { CommandHandlers } from '../command.type';
import type { ContestantAppCommandContext } from './contestantAppCommandContext.type';

/** What the Commands on the user do. */
export const userCommands = {
  acceptTermsOfUse: ({ writer }) => writer.acceptTermsOfUse(),
  dismissNotice: ({ writer }, { id }) => writer.dismissNotice(id)
} satisfies CommandHandlers<typeof USER_COMMANDS, ContestantAppCommandContext>;
