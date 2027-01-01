import type { GettingStartedData } from '#lib/server/admin/projectSetup.ts';
import type { SetupOptions } from '../projectSetup';

export type GettingStartedProps = {
  /**
   * The steps and the setup's answers, as the page's load reads them.
   */
  data: GettingStartedData;
  /**
   * What the setup's answers are read against.
   */
  options: SetupOptions;
};
