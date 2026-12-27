import type { SetupError } from './projectSetup';

/** What the wizard's page answers a save with. `href`: the page's address in a language the project now has. */
export type SetupReply =
  | { type: 'created'; href: string }
  | { type: 'invalid'; errors: Array<SetupError> }
  | { type: 'closed' }
  | { type: 'error'; error: string };
