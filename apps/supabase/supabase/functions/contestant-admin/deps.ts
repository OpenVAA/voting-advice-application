/**
 * The effects of contestant-admin's operations, each wired to the service-role client, the auth admin API or the mail transport, and the function's one logger.
 *
 * The service-role client is made by the handler only after the caller's authority on the project was confirmed, and is passed in here.
 */

import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import nodemailer from 'npm:nodemailer@10.6.1';
import { requireEnv } from '../_shared/envConfig.ts';
import { resolveIdentityMask } from '../_shared/identityMask.ts';
import { parseMailSettings } from '../_shared/mailTemplates.ts';
import { configuredSender, smtpTransportConfig } from '../_shared/mailTransport.ts';
import type { LogDetail } from '../_shared/failureDetail.ts';
import type { SmtpEnv } from '../_shared/mailTransport.ts';
import type { ContestantAdminDeps, OutgoingMail } from './operations.ts';

/**
 * A client holding the service role, made for one request and keeping no session.
 *
 * @param supabaseUrl - The platform's API URL
 * @param key - The secret key, read by the handler after the authority check
 */
export function createServiceClient(supabaseUrl: string, key: string) {
  return createClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** A client holding the service role. */
export type AdminClient = ReturnType<typeof createServiceClient>;

const LOG_PREFIX = 'contestant-admin:';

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

    async createPasswordlessUser(email) {
      // An invite creates the user with no password. Its token is discarded: the token handed on is minted next, as a magiclink, which leaves the password unset when it is verified.
      const { error } = await admin.auth.admin.generateLink({ type: 'invite', email });
      // A confirmed user already exists for the address. That is the one answer that is not a failure here.
      if (error && error.code !== 'email_exists') throw error;
    },

    async mintMagicLink(email) {
      const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
      if (error) throw error;
      return data.properties.hashed_token;
    },

    async mintRecoveryToken(email) {
      const { data, error } = await admin.auth.admin.generateLink({ type: 'recovery', email });
      if (error) throw error;
      return data.properties.hashed_token;
    },

    sendMail,

    async release({ projectId, address }) {
      const { error } = await admin.rpc('invitation_link_release', { p_project_id: projectId, p_email: address });
      if (error) throw error;
    },

    async mailSettings(projectId) {
      const { data, error } = await admin.rpc('account_access_mail_settings', { p_project_id: projectId });
      if (error) throw error;
      return parseMailSettings(data);
    },

    log
  };
}

/**
 * The one place that writes a log line. A caller passes a fixed message and, at most, the name and code of a failure.
 *
 * @param message - A fixed message
 * @param detail - The name and code of a failure, from `describeFailure`
 */
export function log(message: string, detail?: LogDetail): void {
  const suffix = detail && Object.keys(detail).length > 0 ? ` ${JSON.stringify(detail)}` : '';
  console.error(`${LOG_PREFIX} ${message}${suffix}`);
}

/** Hand one mail to the configured transport. Resolves once the transport has accepted it. */
async function sendMail({ to, locale, subject, text, html }: OutgoingMail): Promise<void> {
  const smtp = smtpEnv();
  const transport = nodemailer.createTransport(smtpTransportConfig(smtp));
  await transport.sendMail({
    from: configuredSender(smtp),
    to,
    subject,
    text,
    html,
    headers: { 'Content-Language': locale }
  });
}

/** The five `SMTP_*` values of the environment. */
function smtpEnv(): SmtpEnv {
  return {
    host: Deno.env.get('SMTP_HOST'),
    port: Deno.env.get('SMTP_PORT'),
    // These two are optional and carry no default: the credentialed and the uncredentialed transport are both deliberate.
    user: Deno.env.get('SMTP_USER'),
    pass: Deno.env.get('SMTP_PASS'),
    sender: Deno.env.get('SMTP_FROM')
  };
}
