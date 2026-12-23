/**
 * The shared SMTP transport: the credentialed branch authenticates and verifies the certificate, the uncredentialed one relaxes verification for the local mail catcher, and an unset required value throws naming it.
 */

import { describe, expect, it } from 'vitest';
import {
  bareAddress,
  composeMessage,
  configuredSender,
  mailIdentity,
  SMTP_TIMEOUT_MS,
  smtpTransportConfig
} from './mailTransport.ts';
import type { SmtpEnv } from './mailTransport.ts';

const LOCAL: SmtpEnv = {
  host: 'inbucket',
  port: '2500',
  user: undefined,
  pass: undefined,
  sender: 'noreply@example.org'
};

const CREDENTIALED: SmtpEnv = { ...LOCAL, host: 'smtp.example.org', port: '0587', user: 'mailer', pass: 'secret' };

const TIMEOUTS = {
  connectionTimeout: SMTP_TIMEOUT_MS,
  greetingTimeout: SMTP_TIMEOUT_MS,
  socketTimeout: SMTP_TIMEOUT_MS
};

describe('smtpTransportConfig', () => {
  it('authenticates with the credentials and leaves certificate verification on when both are set', () => {
    expect(smtpTransportConfig(CREDENTIALED)).toEqual({
      host: 'smtp.example.org',
      port: 587,
      secure: false,
      ...TIMEOUTS,
      auth: { user: 'mailer', pass: 'secret' }
    });
  });

  it.each([
    ['neither credential', {}],
    ['only the user', { user: 'mailer' }],
    ['only the password', { pass: 'secret' }],
    ['empty credentials', { user: '', pass: '' }]
  ])('relaxes certificate verification and sends no credentials with %s', (_label, credentials) => {
    expect(smtpTransportConfig({ ...LOCAL, ...credentials })).toEqual({
      host: 'inbucket',
      port: 2500,
      secure: false,
      ...TIMEOUTS,
      tls: { rejectUnauthorized: false }
    });
  });

  it.each([
    ['SMTP_HOST', { host: undefined }],
    ['SMTP_HOST', { host: '' }],
    ['SMTP_PORT', { port: undefined }],
    ['SMTP_PORT', { port: '' }]
  ])('throws ERR_ENV_UNCONFIGURED naming %s when it is unset or empty', (variable, missing) => {
    expect(() => smtpTransportConfig({ ...CREDENTIALED, ...missing })).toThrow(
      expect.objectContaining({ code: 'ERR_ENV_UNCONFIGURED', variable })
    );
  });

  it('does not read the sender', () => {
    expect(() => smtpTransportConfig({ ...LOCAL, sender: undefined })).not.toThrow();
  });
});

describe('configuredSender', () => {
  it('is SMTP_FROM', () => {
    expect(configuredSender(LOCAL)).toBe('noreply@example.org');
  });

  it.each([[undefined], ['']])('throws ERR_ENV_UNCONFIGURED naming SMTP_FROM for %j', (sender) => {
    expect(() => configuredSender({ ...LOCAL, sender })).toThrow(
      expect.objectContaining({ code: 'ERR_ENV_UNCONFIGURED', variable: 'SMTP_FROM' })
    );
  });
});

describe('bareAddress', () => {
  it.each([
    ['a bare address', 'noreply@openvaa.org'],
    ['a named address', 'OpenVAA <noreply@openvaa.org>'],
    ['a quoted name holding a comma', '"Open, VAA" <noreply@openvaa.org>'],
    ['padding', '  noreply@openvaa.org  ']
  ])('reads the address of %s', (_label, smtpFrom) => {
    expect(bareAddress(smtpFrom)).toBe('noreply@openvaa.org');
  });

  it.each([
    ['no address', 'not an address'],
    ['two addresses', 'a@b, c@d'],
    ['empty brackets', '<>'],
    ['an empty string', ''],
    ['two @', 'a@b@c'],
    ['two bracketed parts', 'A <a@b> <c@d>']
  ])('answers null for %s', (_label, smtpFrom) => {
    expect(bareAddress(smtpFrom)).toBeNull();
  });
});

describe('mailIdentity', () => {
  const sender = { senderName: null, adminContact: null };
  const contacted = { senderName: null, adminContact: 'contact@example.org' };
  const base = { smtpFrom: 'noreply@openvaa.org', sender, defaultReplyTo: undefined };

  it('sends from SMTP_FROM as written, with no Reply-To, without a name or a contact', () => {
    expect(mailIdentity(base)).toStrictEqual({ from: 'noreply@openvaa.org' });
    expect(mailIdentity({ ...base, smtpFrom: 'Old <x@y>' })).toStrictEqual({ from: 'Old <x@y>' });
  });

  it("puts the project's display name on SMTP_FROM's address", () => {
    expect(mailIdentity({ ...base, sender: { ...sender, senderName: 'Vaalikone 2027' } })).toStrictEqual({
      from: { name: 'Vaalikone 2027', address: 'noreply@openvaa.org' }
    });
    expect(
      mailIdentity({ ...base, smtpFrom: 'Old <x@y>', sender: { ...sender, senderName: 'Vaalikone 2027' } })
    ).toStrictEqual({
      from: { name: 'Vaalikone 2027', address: 'x@y' }
    });
  });

  it('sends from SMTP_FROM unchanged when its address cannot be read', () => {
    expect(
      mailIdentity({ ...base, smtpFrom: 'a@b, c@d', sender: { ...sender, senderName: 'Vaalikone 2027' } })
    ).toStrictEqual({
      from: 'a@b, c@d'
    });
  });

  it("replies to the project's contact, even with a deployment default", () => {
    expect(mailIdentity({ ...base, sender: contacted, defaultReplyTo: 'admin@example.org' })).toStrictEqual({
      from: 'noreply@openvaa.org',
      replyTo: 'contact@example.org'
    });
  });

  it("replies to the deployment's default contact when the project has none", () => {
    expect(mailIdentity({ ...base, defaultReplyTo: 'admin@example.org' })).toStrictEqual({
      from: 'noreply@openvaa.org',
      replyTo: 'admin@example.org'
    });
  });

  it.each([[undefined], ['']])('has no Reply-To without a contact and with the default %j', (defaultReplyTo) => {
    expect(Object.keys(mailIdentity({ ...base, defaultReplyTo }))).toStrictEqual(['from']);
  });

  it("replies to the sender's own Reply-To in place of the contact and the default", () => {
    const replying = { ...contacted, replyTo: 'reporter@example.test' };
    expect(mailIdentity({ ...base, sender: replying, defaultReplyTo: 'admin@example.org' })).toStrictEqual({
      from: 'noreply@openvaa.org',
      replyTo: 'reporter@example.test'
    });
  });

  it('has no Reply-To for a null one, whatever the contact and the default', () => {
    const silent = { ...contacted, replyTo: null };
    expect(mailIdentity({ ...base, sender: silent, defaultReplyTo: 'admin@example.org' })).toStrictEqual({
      from: 'noreply@openvaa.org'
    });
  });
});

describe('composeMessage', () => {
  const mail = { to: 'person@example.org', locale: 'fi', subject: 'Hei', text: 'Teksti', html: '<p>Teksti</p>' };
  const parts = {
    to: 'person@example.org',
    subject: 'Hei',
    text: 'Teksti',
    html: '<p>Teksti</p>',
    headers: { 'Content-Language': 'fi' }
  };

  it("carries the identity, the mail's parts and its locale as the Content-Language", () => {
    const identity = { from: { name: 'Vaalikone', address: 'noreply@openvaa.org' }, replyTo: 'contact@example.org' };
    expect(composeMessage(mail, identity)).toStrictEqual({ ...identity, ...parts });
  });

  it('names no Reply-To when the identity has none, and leaves out any other member of the mail', () => {
    const extended = { ...mail, user_id: 'user-1' };
    expect(composeMessage(extended, { from: 'noreply@openvaa.org' })).toStrictEqual({
      from: 'noreply@openvaa.org',
      ...parts
    });
  });
});
