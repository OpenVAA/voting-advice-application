/**
 * The effects of contestant-admin's operations, each wired to the service-role client, the auth admin API or the mail transport, and the function's one logger.
 *
 * The service-role client is made by the handler only after the caller's authority on the project was confirmed, and is passed in here.
 */

import { authServiceAccess } from '../_shared/clients.ts';
import { createRedirectCheck, createSignUpCheck } from '../_shared/deploymentChecks.ts';
import { requireEnv } from '../_shared/envConfig.ts';
import { makeLog } from '../_shared/failureDetail.ts';
import { resolveIdentityMask } from '../_shared/identityMask.ts';
import { linkMinter } from '../_shared/linkMinter.ts';
import { readAssetsOrigin } from '../_shared/mailBranding.ts';
import { sendMail } from '../_shared/mailer.ts';
import { fetchMailSettings } from '../_shared/mailSettings.ts';
import type { SupabaseClient } from '../_shared/clients.ts';
import type { ContestantAdminDeps } from './operations.ts';

/** A client holding the service role, made for one request and keeping no session. */
export type AdminClient = SupabaseClient;

/** The one place that writes a log line. A caller passes a fixed message and, at most, the name and code of a failure, from `describeFailure`. */
export const log = makeLog('contestant-admin:');

// A worker serves many requests, so these two outlive a request. Each remembers positive answers only and forgets one after its lifetime: a deployment whose sign-up is reopened stops being served links within a minute.
const signUpClosed = createSignUpCheck({ access: authServiceAccess });
const redirectAdmitted = createRedirectCheck({ access: authServiceAccess });

/**
 * Build the effects of one request.
 *
 * @param admin - The service-role client the handler made after the authority check
 * @returns Every effect the operations use
 * @throws {Error} `ERR_ENV_UNCONFIGURED` when SITE_URL is unset
 */
export function contestantAdminDeps(admin: AdminClient): ContestantAdminDeps {
  return {
    siteUrl: requireEnv('SITE_URL', Deno.env.get('SITE_URL')),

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
        branded ? readAssetsOrigin(Deno.env.get('ASSETS_URL'), 'contestant-admin:') : undefined
      ),

    log
  };
}
