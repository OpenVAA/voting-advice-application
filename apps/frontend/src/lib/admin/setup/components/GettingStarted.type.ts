import type { GettingStartedData } from '#lib/server/admin/projectSetup.ts';
import type { GettingStartedOptions } from '../gettingStarted';

export type GettingStartedProps = {
  /**
   * The steps and the setup's answers, as the page's load reads them.
   */
  data: GettingStartedData;
  /**
   * What the answers given on the list are read against.
   */
  options: GettingStartedOptions;
};
