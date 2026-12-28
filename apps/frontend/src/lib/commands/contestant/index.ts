import { ENTITY_COMMANDS } from './entities';
import { USER_COMMANDS } from './user';

/** Every Command of the Contestant App. A browser imports this as a type only. */
export const CONTESTANT_APP_COMMANDS = { ...ENTITY_COMMANDS, ...USER_COMMANDS };
