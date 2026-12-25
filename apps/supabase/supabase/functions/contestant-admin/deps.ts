/**
 * The effects of contestant-admin's operations, each wired to the service-role client, the auth admin API or the mail transport, and the function's logger.
 *
 * The service-role client is made by the handler only after the caller's authority on the project was confirmed, and is passed in here with the served project and the logger bound to it.
 */

import { authServiceAccess } from '../_shared/clients.ts';
import { createRedirectCheck, createSignUpCheck } from '../_shared/deploymentChecks.ts';
import { makeLog } from '../_shared/failureDetail.ts';
import { normalizedEmail } from '../_shared/guards.ts';
import { resolveIdentityMask } from '../_shared/identityMask.ts';
import { linkMinter } from '../_shared/linkMinter.ts';
import { readAssetsOrigin } from '../_shared/mailBranding.ts';
import { mailCounter } from '../_shared/mailCount.ts';
import { sendMail } from '../_shared/mailer.ts';
import { fetchMailSettings } from '../_shared/mailSettings.ts';
import { dailyLimit } from '../_shared/massMail.ts';
import type { SupabaseClient } from '../_shared/clients.ts';
import type { Log } from '../_shared/failureDetail.ts';
import type { ContestantAdminDeps } from './operations.ts';

/** A client holding the service role, made for one request and keeping no session. */
export type AdminClient = SupabaseClient;

/** The project a request is served for. `origin` is null for a project with no verified primary host, which is served the operations that build no link. */
export interface ContestantAdminProject {
  projectId: string;
  origin: string | null;
}

/** The function's logger. The handler writes the lines before the served decision through it; a served request writes through it bound to its project. */
export const log = makeLog('contestant-admin');

// A worker serves many requests, so these two outlive a request. Each remembers positive answers only and forgets one after its lifetime: a deployment whose sign-up is reopened stops being served links within a minute.
const signUpClosed = createSignUpCheck({ access: authServiceAccess });
const redirectAdmitted = createRedirectCheck({ access: authServiceAccess });

/**
 * Build the effects of one request for a served project.
 *
 * @param admin - The service-role client the handler made after the authority check
 * @param project - The served project; every link of this function is a Contestant App link and starts with its origin
 * @param requestLog - The logger bound to the served project
 * @returns Every effect the operations use
 */
export function contestantAdminDeps(
  admin: AdminClient,
  project: ContestantAdminProject,
  requestLog: Log
): ContestantAdminDeps {
  return {
    origin: project.origin,

    // Optional: an unset or malformed value is the default mask, never an error.
    mask: resolveIdentityMask(Deno.env.get('IDENTITY_MATCH_MASK')),

    async rpc(name, args) {
      // The argument names are the SQL function's parameter names: PostgREST resolves a function by its named arguments.
      const { data, error } = await admin.rpc(name, args);
      if (error) throw error;
      return data;
    },

    async updateUserEmail(userId, email) {
      const { error } = await admin.auth.admin.updateUserById(userId, { email, email_confirm: true });
      if (error) {
        if (error.code === 'email_exists') return 'email-exists';
        throw error;
      }
      return 'updated';
    },

    async accountLocale(userId) {
      const { data, error } = await admin.auth.admin.getUserById(userId);
      if (error) throw error;
      const preferred = data.user?.user_metadata?.preferred_locale;
      return typeof preferred === 'string' ? preferred : null;
    },

    async accountAddress(userId) {
      const { data, error } = await admin.auth.admin.getUserById(userId);
      if (error) throw error;
      return normalizedEmail(data.user?.email);
    },

    dailyLimit: dailyLimit(Deno.env.get('DAILY_MAIL_ALLOWANCE')),

    signUpClosed,

    redirectAdmitted,

    ...linkMinter(admin),

    sendMail,

    async release({ projectId, address }) {
      const { error } = await admin.rpc('invitation_link_release', { p_project_id: projectId, p_email: address });
      if (error) throw error;
    },

    // The assets origin is read for a branded mail only, as reading an unset one writes a log line.
    mailSettings: (projectId, { branded }) =>
      fetchMailSettings(
        admin,
        projectId,
        branded ? readAssetsOrigin(Deno.env.get('ASSETS_URL'), requestLog) : undefined
      ),

    countMail: mailCounter(admin, project.projectId),

    log: requestLog
  };
}
