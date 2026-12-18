/**
 * The sender of the rendered account mails (`sendMail`), and the one reader of the five `SMTP_*` variables (`smtpEnv`) and of `MAIL_REPLY_TO` (`defaultReplyTo`). `send-email` sends its templated batch over a transport of its own, made from the same `smtpEnv` and `smtpTransportConfig`.
 *
 * `MAIL_REPLY_TO` is optional: the deployment's default contact, set to the static `admin.email`, which a mail of a project with no explicit contact gives as its Reply-To. Unset or empty, such a mail has no Reply-To.
 *
 * SHARED. The module lives in `functions/_shared/`, the directory for modules more than one function uses. Each function imports it by relative path (`../_shared/mailer.ts`). It imports `nodemailer` through an `npm:` specifier and reads the Deno global, so only Deno loads it: a module vitest reads imports `OutgoingMail` from here as a type alone. The transport options and the sender are the pure `mailTransport.ts`'s.
 */

import nodemailer from 'npm:nodemailer@10.6.1';
import { configuredSender, mailIdentity, smtpTransportConfig, withReplyTo } from './mailTransport.ts';
import type { MailSettings, RenderedMail } from './mailTemplates.ts';
import type { SmtpEnv } from './mailTransport.ts';

/** A rendered mail and its one recipient, ready for the transport. */
export interface OutgoingMail extends RenderedMail {
  to: string;
}

/** A Reply-To that replaces the one a mail's settings give: an address sets it, `null` sends the mail with none. */
export interface ReplyToOverride {
  replyTo: string | null;
}

/**
 * The five `SMTP_*` values of the environment.
 *
 * @returns Each value as read, or undefined when it is unset
 */
export function smtpEnv(): SmtpEnv {
  return {
    host: Deno.env.get('SMTP_HOST'),
    port: Deno.env.get('SMTP_PORT'),
    // These two are optional and carry no default: the credentialed and the uncredentialed transport are both deliberate.
    user: Deno.env.get('SMTP_USER'),
    pass: Deno.env.get('SMTP_PASS'),
    sender: Deno.env.get('SMTP_FROM')
  };
}

/**
 * The options of the configured transport and the sender, read from the environment. A flow that mails calls it before its first effect, and `sendMail` builds its transport from it, so the check and the send read the same values.
 *
 * @returns The transport options and the `SMTP_FROM` sender
 * @throws {Error & { code: string; variable: string }} `ERR_ENV_UNCONFIGURED` naming the first of `SMTP_HOST`, `SMTP_PORT` and `SMTP_FROM` that is unset or empty
 */
export function requireSmtpTransport(): { config: Record<string, unknown>; from: string } {
  const smtp = smtpEnv();
  return { config: smtpTransportConfig(smtp), from: configuredSender(smtp) };
}

/**
 * The deployment's default contact, the Reply-To of a mail whose project names no explicit contact.
 *
 * @returns `MAIL_REPLY_TO` as read; undefined when it is unset or empty
 */
export function defaultReplyTo(): string | undefined {
  const value = Deno.env.get('MAIL_REPLY_TO');
  if (value === '') return undefined;
  return value;
}

/**
 * Hand one mail to the configured transport, from the configured sender, with its locale as its `Content-Language`.
 *
 * @param mail - The rendered mail and its recipient
 * @param settings - The project's display name and explicit contact; without them the mail is sent from `SMTP_FROM` as written, with no Reply-To
 * @param override - `replyTo` replaces the Reply-To the settings give: an address sets it, `null` sends the mail with none
 * @returns Resolves once the transport has accepted the mail
 * @throws {Error & { code: string; variable: string }} `ERR_ENV_UNCONFIGURED` when `SMTP_HOST`, `SMTP_PORT` or `SMTP_FROM` is unset; and whatever the transport rejects with
 */
export async function sendMail(
  { to, locale, subject, text, html }: OutgoingMail,
  settings?: Pick<MailSettings, 'senderName' | 'adminContact'>,
  override?: ReplyToOverride
): Promise<void> {
  const { config, from } = requireSmtpTransport();
  const composed = settings
    ? mailIdentity({
        smtpFrom: from,
        senderName: settings.senderName,
        contact: settings.adminContact,
        defaultReplyTo: defaultReplyTo()
      })
    : { from };
  const identity = withReplyTo(composed, override?.replyTo);
  const transport = nodemailer.createTransport(config);
  await transport.sendMail({
    from: identity.from,
    ...(identity.replyTo === undefined ? {} : { replyTo: identity.replyTo }),
    to,
    subject,
    text,
    html,
    headers: { 'Content-Language': locale }
  });
}
