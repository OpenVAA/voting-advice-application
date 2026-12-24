/**
 * The SMTP transport, the sender and the message every mail of the Edge Functions is sent with.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Functions and vitest. The five `SMTP_*` values are a parameter: the caller reads the environment.
 *
 * SHARED. The module lives in `functions/_shared/`, the directory for modules more than one function uses. Each function imports it by relative path (`../_shared/mailTransport.ts`) and hands the answer to `nodemailer.createTransport`.
 *
 * TWO DELIBERATE BRANCHES. With both `SMTP_USER` and `SMTP_PASS` set the transport authenticates and verifies the server's certificate. Without them it is the local mail catcher's, which serves a self-signed certificate and takes no credentials, so verification is relaxed there alone: relaxing it on the credentialed branch would send the credentials over a channel whose peer is unauthenticated.
 */

import { requireEnv } from './envConfig.ts';
import { isBareAddress } from './guards.ts';

/** The five `SMTP_*` values, as read from the environment. */
export interface SmtpEnv {
  /** `SMTP_HOST`; required. */
  host: string | undefined;
  /** `SMTP_PORT`; required, a decimal port number. */
  port: string | undefined;
  /** `SMTP_USER`; optional. */
  user: string | undefined;
  /** `SMTP_PASS`; optional. */
  pass: string | undefined;
  /** `SMTP_FROM`; required, the address every mail is sent from. */
  sender: string | undefined;
}

/** How long each phase of the SMTP conversation may take before the send counts as failed. */
export const SMTP_TIMEOUT_MS = 10000;

/**
 * The options of the SMTP transport.
 *
 * @param env - The five `SMTP_*` values
 * @returns The transport options: the host and the port, no implicit TLS, a timeout for the connection, the greeting and the socket, and either the credentials or, without them, an unverified certificate
 * @throws {Error & { code: string; variable: string }} `ERR_ENV_UNCONFIGURED` naming `SMTP_HOST` or `SMTP_PORT` when it is unset or empty
 */
export function smtpTransportConfig(env: SmtpEnv): Record<string, unknown> {
  const config: Record<string, unknown> = {
    host: requireEnv('SMTP_HOST', env.host),
    port: parseInt(requireEnv('SMTP_PORT', env.port), 10),
    secure: false,
    connectionTimeout: SMTP_TIMEOUT_MS,
    greetingTimeout: SMTP_TIMEOUT_MS,
    socketTimeout: SMTP_TIMEOUT_MS
  };
  if (env.user && env.pass) {
    config.auth = { user: env.user, pass: env.pass };
  } else {
    config.tls = { rejectUnauthorized: false };
  }
  return config;
}

/**
 * The address every mail is sent from. A caller never chooses it.
 *
 * @param env - The five `SMTP_*` values
 * @returns `SMTP_FROM`
 * @throws {Error & { code: string; variable: string }} `ERR_ENV_UNCONFIGURED` naming `SMTP_FROM` when it is unset or empty
 */
export function configuredSender(env: SmtpEnv): string {
  return requireEnv('SMTP_FROM', env.sender);
}

/** A display name followed by one bracketed address. */
const NAMED_ADDRESS = /^([^<>]*)<([^<>]*)>$/;

/**
 * The bare address of an `SMTP_FROM` value.
 *
 * @param smtpFrom - `SMTP_FROM`, a bare address or a display name with a bracketed address
 * @returns The address: `a@b` for `a@b`, `Name <a@b>` and `"Name" <a@b>`; `null` when no single address can be read
 */
export function bareAddress(smtpFrom: string): string | null {
  const value = smtpFrom.trim();
  if (isBareAddress(value)) return value;
  const named = NAMED_ADDRESS.exec(value);
  if (named === null) return null;
  const address = named[2].trim();
  return isBareAddress(address) ? address : null;
}

/** A mail's From and Reply-To, as the transport takes them. */
export interface MailIdentity {
  /** `SMTP_FROM` as written, or its address under the project's display name. */
  from: string | { name: string; address: string };
  /** The address replies go to; absent when there is none. */
  replyTo?: string;
}

/** Who a mail is sent as and where its replies go. A project's `MailSettings` are one. */
export interface MailSender {
  /** The project's display name, or null for `SMTP_FROM` as written. */
  senderName: string | null;
  /** The project's explicit contact, the Reply-To of its mails, or null for the deployment's default contact. */
  adminContact: string | null;
  /** When present, it replaces the contact and the default as the Reply-To: an address sets it, null sends the mail with none. */
  replyTo?: string | null;
}

/**
 * A mail's From and Reply-To. The sending address is always `SMTP_FROM`'s: a project chooses only the name it is shown under and where replies go.
 *
 * @param smtpFrom - The configured `SMTP_FROM`
 * @param sender - Who the mail is sent as
 * @param defaultReplyTo - The deployment's default contact, or undefined
 * @returns `from`: `smtpFrom` unchanged when there is no `senderName` or {@link bareAddress} reads no address from it, else `{ name: senderName, address }`; `replyTo`: the sender's `replyTo` when present, else its `adminContact`, else a non-empty `defaultReplyTo`, and absent when that gives none
 */
export function mailIdentity({
  smtpFrom,
  sender,
  defaultReplyTo
}: {
  smtpFrom: string;
  sender: MailSender;
  defaultReplyTo: string | undefined;
}): MailIdentity {
  const { senderName, adminContact } = sender;
  const address = senderName === null ? null : bareAddress(smtpFrom);
  const replyTo = sender.replyTo === undefined ? (adminContact ?? (defaultReplyTo || null)) : sender.replyTo;
  return {
    from: senderName !== null && address !== null ? { name: senderName, address } : smtpFrom,
    ...(replyTo === null ? {} : { replyTo })
  };
}

/** What the transport is handed for one mail. */
export interface MailMessage extends MailIdentity {
  to: string;
  subject: string;
  text: string;
  html: string;
  headers: { 'Content-Language': string };
}

/**
 * The message of one rendered mail, with its locale as its `Content-Language`.
 *
 * @param mail - The recipient, the locale and the rendered parts; any other member is left out of the message
 * @param identity - The From and the Reply-To {@link mailIdentity} composed
 * @returns The message the transport is handed
 */
export function composeMessage(
  { to, locale, subject, text, html }: { to: string; locale: string; subject: string; text: string; html: string },
  { from, replyTo }: MailIdentity
): MailMessage {
  return {
    from,
    ...(replyTo === undefined ? {} : { replyTo }),
    to,
    subject,
    text,
    html,
    headers: { 'Content-Language': locale }
  };
}
