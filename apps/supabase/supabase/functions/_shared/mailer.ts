/**
 * The sender of the rendered account mails (`sendMail`), and the one reader of the five `SMTP_*` variables (`smtpEnv`). `send-email` sends its templated batch over a transport of its own, made from the same `smtpEnv` and `smtpTransportConfig`.
 *
 * SHARED. The module lives in `functions/_shared/`, the directory for modules more than one function uses. Each function imports it by relative path (`../_shared/mailer.ts`). It imports `nodemailer` through an `npm:` specifier and reads the Deno global, so only Deno loads it: a module vitest reads imports `OutgoingMail` from here as a type alone. The transport options and the sender are the pure `mailTransport.ts`'s.
 */

import nodemailer from 'npm:nodemailer@10.6.1';
import { configuredSender, smtpTransportConfig } from './mailTransport.ts';
import type { RenderedMail } from './mailTemplates.ts';
import type { SmtpEnv } from './mailTransport.ts';

/** A rendered mail and its one recipient, ready for the transport. */
export interface OutgoingMail extends RenderedMail {
  to: string;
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
 * Hand one mail to the configured transport, from the configured sender, with its locale as its `Content-Language`.
 *
 * @param mail - The rendered mail and its recipient
 * @returns Resolves once the transport has accepted the mail
 * @throws {Error & { code: string; variable: string }} `ERR_ENV_UNCONFIGURED` when `SMTP_HOST`, `SMTP_PORT` or `SMTP_FROM` is unset; and whatever the transport rejects with
 */
export async function sendMail({ to, locale, subject, text, html }: OutgoingMail): Promise<void> {
  const { config, from } = requireSmtpTransport();
  const transport = nodemailer.createTransport(config);
  await transport.sendMail({
    from,
    to,
    subject,
    text,
    html,
    headers: { 'Content-Language': locale }
  });
}
