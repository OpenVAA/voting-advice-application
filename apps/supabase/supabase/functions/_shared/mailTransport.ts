/**
 * The SMTP transport and the sender every mail of the Edge Functions is sent with.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Functions and vitest. The five `SMTP_*` values are a parameter: the caller reads the environment.
 *
 * SHARED. The module lives in `functions/_shared/`, the directory for modules more than one function uses. Each function imports it by relative path (`../_shared/mailTransport.ts`) and hands the answer to `nodemailer.createTransport`.
 *
 * TWO DELIBERATE BRANCHES. With both `SMTP_USER` and `SMTP_PASS` set the transport authenticates and verifies the server's certificate. Without them it is the local mail catcher's, which serves a self-signed certificate and takes no credentials, so verification is relaxed there alone: relaxing it on the credentialed branch would send the credentials over a channel whose peer is unauthenticated.
 */

import { requireEnv } from './envConfig.ts';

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

/** One address with nothing around it: no white space, angle bracket, quote or comma, and one `@` with text on each side. */
const BARE_ADDRESS = /^[^\s@<>",]+@[^\s@<>",]+$/;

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
  if (BARE_ADDRESS.test(value)) return value;
  const named = NAMED_ADDRESS.exec(value);
  if (named === null) return null;
  const address = named[2].trim();
  return BARE_ADDRESS.test(address) ? address : null;
}

/** A mail's From and Reply-To, as the transport takes them. */
export interface MailIdentity {
  /** `SMTP_FROM` as written, or its address under the project's display name. */
  from: string | { name: string; address: string };
  /** The address replies go to; absent when there is none. */
  replyTo?: string;
}

/**
 * A mail's From and Reply-To. The sending address is always `SMTP_FROM`'s: a project chooses only the name it is shown under and where replies go.
 *
 * @param input - `smtpFrom`, the configured `SMTP_FROM`; `senderName`, the project's display name or null; `contact`, the project's explicit contact or null; `defaultReplyTo`, the deployment's default contact or undefined
 * @returns `from`: `smtpFrom` unchanged when `senderName` is null or {@link bareAddress} reads no address from it, else `{ name: senderName, address }`; `replyTo`: `contact` when set, else `defaultReplyTo` when it is a non-empty string, else absent
 */
export function mailIdentity(input: {
  smtpFrom: string;
  senderName: string | null;
  contact: string | null;
  defaultReplyTo: string | undefined;
}): MailIdentity {
  const address = input.senderName === null ? null : bareAddress(input.smtpFrom);
  const identity: MailIdentity = {
    from: input.senderName !== null && address !== null ? { name: input.senderName, address } : input.smtpFrom
  };
  const replyTo = input.contact ?? (input.defaultReplyTo ? input.defaultReplyTo : undefined);
  if (replyTo !== undefined) identity.replyTo = replyTo;
  return identity;
}

/**
 * A mail's identity with its Reply-To replaced, for a mail whose replies go somewhere other than the project's contact.
 *
 * @param identity - The identity {@link mailIdentity} composed
 * @param replyTo - An address to set as the Reply-To, `null` to send the mail with none, or undefined to keep the identity's
 * @returns A new identity with the same From
 */
export function withReplyTo(identity: MailIdentity, replyTo: string | null | undefined): MailIdentity {
  if (replyTo === undefined) return { ...identity };
  const { replyTo: _replaced, ...rest } = identity;
  return replyTo === null ? rest : { ...rest, replyTo };
}
