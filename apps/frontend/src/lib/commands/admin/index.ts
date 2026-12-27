import { BRANDING_COMMANDS } from './branding';
import { COLLECTION_COMMANDS } from './collections';
import { CONTESTANT_COMMANDS } from './contestants';
import { JOB_COMMANDS } from './jobs';
import { MAILING_COMMANDS } from './mailings';
import { NOMINATION_REVIEW_COMMANDS } from './nominationReview';
import { PROGRAM_COMMANDS } from './programs';
import { QUESTION_COMMANDS } from './questions';
import { SETTINGS_COMMANDS } from './settings';
import { SUPPORT_COMMANDS } from './support';
import { TEXT_COMMANDS } from './texts';
import { TRANSFER_COMMANDS } from './transfers';

/** Every Command of the Admin App. A browser imports this as a type only. */
export const ADMIN_COMMANDS = {
  ...BRANDING_COMMANDS,
  ...COLLECTION_COMMANDS,
  ...CONTESTANT_COMMANDS,
  ...JOB_COMMANDS,
  ...MAILING_COMMANDS,
  ...NOMINATION_REVIEW_COMMANDS,
  ...PROGRAM_COMMANDS,
  ...QUESTION_COMMANDS,
  ...SETTINGS_COMMANDS,
  ...SUPPORT_COMMANDS,
  ...TEXT_COMMANDS,
  ...TRANSFER_COMMANDS
};
