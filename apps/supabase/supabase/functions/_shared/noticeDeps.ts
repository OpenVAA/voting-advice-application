/**
 * The effects of the functions that answer one notice the database asks for, wired to the platform: the keys, the served project, the mailer, and the notice's three service-role database functions.
 *
 * SHARED. `account-notice`, `limit-notify` and `support-notify` import it by relative path.
 */

import { serviceRoleKeys } from './apiKeys.ts';
import { secretClient } from './clients.ts';
import { mailCounter } from './mailCount.ts';
import { sendMail } from './mailer.ts';
import { fetchMailSettings } from './mailSettings.ts';
import { platformRequestOf } from './platformCaller.ts';
import { servedProject } from './servedProjectEnv.ts';
import type { NoticeDeps } from './claimedNotice.ts';
import type { CountMail, Log } from './failureDetail.ts';

/** What one notice function names: its logger, and its database functions, each of which takes the row's id alone. */
export interface NoticeWiring {
  log: Log;
  /** The one parameter of the three functions. */
  parameter: string;
  /** Claims the notice. */
  claim: string;
  /** Hands the claim back, unsent. */
  failed: string;
  /** Records that a mail was accepted. */
  sent: string;
}

/**
 * Read a request of the database's and wire the effects that answer it.
 *
 * @param req - The HTTP request
 * @param wiring - The function's logger and the names of its database functions
 * @returns The reader of the request's body, and the effects; `countMail` also takes null, for a mail of the deployment
 */
export function noticeDepsOf(
  req: Request,
  { log, parameter, claim, failed, sent }: NoticeWiring
): {
  readBody: () => Promise<unknown>;
  deps: NoticeDeps & { countMail: (projectId: string | null) => CountMail };
} {
  /** Call one of the database functions, throwing what the database answered with. */
  async function rpc(name: string, id: string): Promise<unknown> {
    const { data, error } = await secretClient().rpc(name, { [parameter]: id });
    if (error) throw error;
    return data;
  }

  const { readBody, presentedKeys } = platformRequestOf(req);
  return {
    readBody,
    deps: {
      presentedKeys,
      serviceRoleKeys,
      claim: (id) => rpc(claim, id),
      release: async (id) => {
        await rpc(failed, id);
      },
      markSent: async (id) => {
        await rpc(sent, id);
      },
      served: (projectId) => servedProject(projectId, secretClient()),
      mailSettings: (projectId) => fetchMailSettings(secretClient(), projectId),
      send: sendMail,
      countMail: (projectId: string | null) => mailCounter(secretClient(), projectId),
      log
    }
  };
}
