import type { SetupAnswers, SetupOptions } from '../projectSetup';
import type { SetupReply } from '../setupReply.type';

export type SetupWizardProps = {
  /**
   * The answers the wizard starts from.
   */
  answers: SetupAnswers;
  /**
   * The languages and the ways of registering that can be chosen.
   */
  options: SetupOptions;
  /**
   * Whether the project was set up before, so that the answers replace the earlier ones.
   */
  again: boolean;
  /**
   * Whether voters can open the application.
   */
  openForVoters: boolean;
  /**
   * What the page's `create` action last answered.
   */
  reply: SetupReply | null;
  /**
   * Where Cancel goes.
   */
  cancelHref: string;
  /**
   * Called once the project is set up.
   * @param answers - The answers it was set up with.
   * @param href - The page's address that the action answered.
   */
  onCreated: (answers: SetupAnswers, href: string) => void;
  /**
   * Whether the wizard takes focus on its heading when it is mounted, for one that replaces what had the focus. @default false
   */
  focusOnMount?: boolean;
};
