/**
 * The wire contract: which bodies are requests, and that the set of answers is closed.
 *
 * No mocks and no network: every function under test is pure.
 */

import { describe, expect, it } from 'vitest';
import * as contract from './contract.ts';
import {
  ACCEPTED_BODY,
  ADDRESS_IN_USE_BODY,
  ADDRESS_INVITED_BODY,
  ADDRESS_REFUSED_BODY,
  ADDRESS_SENT_BODY,
  addressConfirmationAnswer,
  admitWitness,
  BAD_REQUEST_BODY,
  codeStatusBody,
  CORS_HEADERS,
  INTERNAL_ERROR_BODY,
  INVALID_CREDENTIALS_BODY,
  isCentralRecovery,
  METHOD_NOT_ALLOWED_BODY,
  parseAccountAccessRequest,
  signedInBody,
  TOO_MANY_REQUESTS_BODY,
  UNAUTHENTICATED_BODY
} from './contract.ts';
import type { AddressConfirmationOutcome, CodeStatus } from './contract.ts';

const PROJECT = '00000000-0000-0000-0000-000000000001';
const WITNESS = '11111111-2222-3333-4444-555555555555';

const CHECK_CODE = { operation: 'check-code', project_id: PROJECT, code: 'ABCD-EFGH-JKLM' };
const REQUEST_LINK = { operation: 'request-link', project_id: PROJECT, email: 'person@example.org' };
const CODE_SIGN_IN = { operation: 'code-sign-in', project_id: PROJECT, code: 'ABCD-EFGH-JKLM', password: 'a password' };
const REQUEST_RECOVERY = { operation: 'request-recovery', project_id: PROJECT, email: 'person@example.org' };
const CONFIRM_ADDRESS = { operation: 'confirm-address', project_id: PROJECT, email: 'person@example.org' };

describe('parseAccountAccessRequest: well-formed bodies', () => {
  it('parses a code check', () => {
    expect(parseAccountAccessRequest(CHECK_CODE)).toEqual({
      operation: 'check-code',
      projectId: PROJECT,
      code: 'ABCD-EFGH-JKLM'
    });
  });

  it('parses a link request that names an address only', () => {
    expect(parseAccountAccessRequest(REQUEST_LINK)).toEqual({
      operation: 'request-link',
      projectId: PROJECT,
      email: 'person@example.org',
      code: null,
      locale: undefined,
      witness: null
    });
  });

  it('parses a link request that names a code only', () => {
    expect(parseAccountAccessRequest({ operation: 'request-link', project_id: PROJECT, code: 'ABCD' })).toEqual({
      operation: 'request-link',
      projectId: PROJECT,
      email: null,
      code: 'ABCD',
      locale: undefined,
      witness: null
    });
  });

  it('parses a link request with an address, a code, a locale and a witness, passing the locale on untouched', () => {
    expect(
      parseAccountAccessRequest({ ...REQUEST_LINK, code: 'ABCD', locale: 'not-a-locale', witness: WITNESS })
    ).toEqual({
      operation: 'request-link',
      projectId: PROJECT,
      email: 'person@example.org',
      code: 'ABCD',
      locale: 'not-a-locale',
      witness: WITNESS
    });
  });

  it('parses a code sign-in', () => {
    expect(parseAccountAccessRequest(CODE_SIGN_IN)).toEqual({
      operation: 'code-sign-in',
      projectId: PROJECT,
      code: 'ABCD-EFGH-JKLM',
      password: 'a password'
    });
  });

  it('parses a recovery request that names a project and an address and nothing else', () => {
    expect(parseAccountAccessRequest(REQUEST_RECOVERY)).toEqual({
      operation: 'request-recovery',
      projectId: PROJECT,
      email: 'person@example.org',
      locale: undefined,
      app: 'contestant',
      witness: null
    });
  });

  it('parses a recovery request with a locale and a witness, passing the locale on untouched', () => {
    expect(parseAccountAccessRequest({ ...REQUEST_RECOVERY, locale: 'not-a-locale', witness: WITNESS })).toEqual({
      operation: 'request-recovery',
      projectId: PROJECT,
      email: 'person@example.org',
      locale: 'not-a-locale',
      app: 'contestant',
      witness: WITNESS
    });
  });

  it('does not read a code, a redirect target or any other key of a recovery request', () => {
    const parsed = parseAccountAccessRequest({
      ...REQUEST_RECOVERY,
      code: 12345,
      redirect_to: 'https://elsewhere.example',
      type: 'magiclink',
      password: 'a password'
    });
    expect(parsed).toEqual({
      operation: 'request-recovery',
      projectId: PROJECT,
      email: 'person@example.org',
      locale: undefined,
      app: 'contestant',
      witness: null
    });
    expect(Object.keys(parsed ?? {}).sort()).toEqual([
      'app',
      'botCheckToken',
      'email',
      'locale',
      'operation',
      'projectId',
      'witness'
    ]);
  });

  it('ignores unknown keys', () => {
    expect(
      parseAccountAccessRequest({ ...CHECK_CODE, subject: 'x', redirect_to: 'https://elsewhere.example' })
    ).toEqual({ operation: 'check-code', projectId: PROJECT, code: 'ABCD-EFGH-JKLM' });
  });

  it('accepts a project id in upper case and passes it on in lower case', () => {
    const upper = 'ABCDEF01-2345-6789-ABCD-EF0123456789';
    expect(parseAccountAccessRequest({ ...CHECK_CODE, project_id: upper })).toMatchObject({
      projectId: upper.toLowerCase()
    });
  });

  it('treats a null optional field as absent', () => {
    expect(parseAccountAccessRequest({ ...REQUEST_LINK, code: null, locale: null, witness: null })).toMatchObject({
      email: 'person@example.org',
      code: null,
      locale: undefined,
      witness: null
    });
    expect(parseAccountAccessRequest({ ...REQUEST_RECOVERY, locale: null, witness: null })).toMatchObject({
      operation: 'request-recovery',
      email: 'person@example.org',
      locale: undefined,
      witness: null
    });
  });

  it('accepts each field at its length bound', () => {
    expect(parseAccountAccessRequest({ ...CHECK_CODE, code: 'c'.repeat(64) })).not.toBeNull();
    expect(parseAccountAccessRequest({ ...REQUEST_LINK, email: `${'a'.repeat(252)}@b` })).not.toBeNull();
    expect(parseAccountAccessRequest({ ...REQUEST_LINK, email: 'a@b' })).not.toBeNull();
    expect(parseAccountAccessRequest({ ...REQUEST_RECOVERY, email: `${'a'.repeat(252)}@b` })).not.toBeNull();
    expect(parseAccountAccessRequest({ ...REQUEST_RECOVERY, email: 'a@b' })).not.toBeNull();
    expect(parseAccountAccessRequest({ ...CODE_SIGN_IN, password: 'p'.repeat(1024) })).not.toBeNull();
  });

  it('trims and lower-cases every address', () => {
    const typed = '  Person@Example.ORG ';
    expect(parseAccountAccessRequest({ ...REQUEST_LINK, email: typed })).toMatchObject({ email: 'person@example.org' });
    expect(parseAccountAccessRequest({ ...REQUEST_RECOVERY, email: typed })).toMatchObject({
      email: 'person@example.org'
    });
    expect(parseAccountAccessRequest({ ...CONFIRM_ADDRESS, email: typed })).toMatchObject({
      email: 'person@example.org'
    });
  });

  it.each([
    ['a link request', REQUEST_LINK],
    ['a recovery request', REQUEST_RECOVERY],
    ['a confirmation', CONFIRM_ADDRESS]
  ])('rejects %s whose address holds white space or two @', (_label, body) => {
    expect(parseAccountAccessRequest({ ...body, email: 'per son@example.org' })).toBeNull();
    expect(parseAccountAccessRequest({ ...body, email: 'a@b@c' })).toBeNull();
  });
});

describe('parseAccountAccessRequest: the app a recovery request was made in', () => {
  it.each([
    ['absent', {}],
    ['null', { app: null }]
  ])('reads an app that is %s as the Contestant App', (_kind, app) => {
    expect(parseAccountAccessRequest({ ...REQUEST_RECOVERY, ...app })).toMatchObject({
      operation: 'request-recovery',
      app: 'contestant'
    });
  });

  it('passes the Contestant App on when the request names it', () => {
    expect(parseAccountAccessRequest({ ...REQUEST_RECOVERY, app: 'contestant' })).toMatchObject({
      operation: 'request-recovery',
      app: 'contestant'
    });
  });

  it('passes the Admin App on', () => {
    expect(parseAccountAccessRequest({ ...REQUEST_RECOVERY, app: 'admin' })).toEqual({
      operation: 'request-recovery',
      projectId: PROJECT,
      email: 'person@example.org',
      locale: undefined,
      witness: null,
      app: 'admin'
    });
  });

  it.each([['Contestant'], ['/admin'], ['Admin'], [''], [1], [{}], [['admin']]])(
    'takes a recovery request whose app is %j for a malformed body',
    (app) => {
      expect(parseAccountAccessRequest({ ...REQUEST_RECOVERY, app })).toBeNull();
    }
  );

  it('does not read an app on a link request', () => {
    const parsed = parseAccountAccessRequest({ ...REQUEST_LINK, app: 'admin' });
    expect(parsed).toEqual({
      operation: 'request-link',
      projectId: PROJECT,
      email: 'person@example.org',
      code: null,
      locale: undefined,
      witness: null
    });
    expect(parseAccountAccessRequest({ ...REQUEST_LINK, app: '/elsewhere' })).toEqual(parsed);
  });
});

describe('parseAccountAccessRequest: the address confirmation', () => {
  it('parses a confirmation that names a project and an address', () => {
    expect(parseAccountAccessRequest(CONFIRM_ADDRESS)).toEqual({
      operation: 'confirm-address',
      projectId: PROJECT,
      email: 'person@example.org',
      locale: undefined
    });
  });

  it('parses a confirmation with a locale, passing the locale on untouched, and the project in lower case', () => {
    expect(
      parseAccountAccessRequest({ ...CONFIRM_ADDRESS, project_id: PROJECT.toUpperCase(), locale: 'not-a-locale' })
    ).toEqual({
      operation: 'confirm-address',
      projectId: PROJECT,
      email: 'person@example.org',
      locale: 'not-a-locale'
    });
  });

  it('reads no user, token, code, witness or redirect target from the body', () => {
    const parsed = parseAccountAccessRequest({
      ...CONFIRM_ADDRESS,
      user_id: '11111111-2222-3333-4444-555555555555',
      access_token: 'a token',
      code: 'ABCD',
      witness: WITNESS,
      redirect_to: 'https://elsewhere.example'
    });
    expect(Object.keys(parsed ?? {}).sort()).toEqual(['email', 'locale', 'operation', 'projectId']);
  });

  it('treats a null locale as absent and accepts the address at its length bounds', () => {
    expect(parseAccountAccessRequest({ ...CONFIRM_ADDRESS, locale: null })).toMatchObject({ locale: undefined });
    expect(parseAccountAccessRequest({ ...CONFIRM_ADDRESS, email: 'a@b' })).not.toBeNull();
    expect(parseAccountAccessRequest({ ...CONFIRM_ADDRESS, email: `${'a'.repeat(252)}@b` })).not.toBeNull();
  });

  it.each([
    ['no project', { operation: 'confirm-address', email: 'person@example.org' }],
    ['no address', { operation: 'confirm-address', project_id: PROJECT }],
    ['a null address', { ...CONFIRM_ADDRESS, email: null }],
    ['an address with nothing before the @', { ...CONFIRM_ADDRESS, email: '@a' }],
    ['an address over 254 characters', { ...CONFIRM_ADDRESS, email: `${'a'.repeat(253)}@b` }],
    ['an address that holds no @', { ...CONFIRM_ADDRESS, email: 'person.example.org' }],
    ['an address that is not a string', { ...CONFIRM_ADDRESS, email: ['person@example.org'] }],
    ['a locale that is not a string', { ...CONFIRM_ADDRESS, locale: 5 }]
  ])('rejects a confirmation with %s', (_label, body) => {
    expect(parseAccountAccessRequest(body)).toBeNull();
  });
});

describe('the answers of the address confirmation', () => {
  it('are five, and each outcome has its own', () => {
    expect(addressConfirmationAnswer('sent')).toEqual({ status: 200, body: { result: 'sent' } });
    expect(addressConfirmationAnswer('in-use')).toEqual({ status: 200, body: { result: 'in-use' } });
    expect(addressConfirmationAnswer('invited')).toEqual({ status: 200, body: { result: 'invited' } });
    expect(addressConfirmationAnswer('refused')).toEqual({ status: 200, body: { result: 'refused' } });
    expect(addressConfirmationAnswer('unauthenticated')).toEqual({ status: 401, body: { error: 'unauthenticated' } });
  });

  it('answer the refusal for any other runtime value, so a sixth answer cannot leave the function', () => {
    for (const other of ['accepted', 'in_use', 'SENT', '', null, undefined, 1, { result: 'sent' }]) {
      expect(addressConfirmationAnswer(other as AddressConfirmationOutcome)).toEqual({
        status: 200,
        body: { result: 'refused' }
      });
    }
  });

  it('carry nothing but the one word of the outcome', () => {
    for (const body of [
      ADDRESS_SENT_BODY,
      ADDRESS_IN_USE_BODY,
      ADDRESS_INVITED_BODY,
      ADDRESS_REFUSED_BODY,
      UNAUTHENTICATED_BODY
    ]) {
      expect(Object.keys(body)).toHaveLength(1);
      expect(Object.isFrozen(body)).toBe(true);
    }
  });
});

describe('parseAccountAccessRequest: the witness changes no answer', () => {
  it.each([['not-a-uuid'], [42], [{}], [''], [`${WITNESS}0`]])(
    'drops a witness of %j and still parses the request',
    (witness) => {
      expect(parseAccountAccessRequest({ ...REQUEST_LINK, witness })).toEqual({
        operation: 'request-link',
        projectId: PROJECT,
        email: 'person@example.org',
        code: null,
        locale: undefined,
        witness: null
      });
    }
  );

  it.each([['not-a-uuid'], [42], [{}], [''], [`${WITNESS}0`]])(
    'drops a witness of %j from a recovery request and still parses it',
    (witness) => {
      expect(parseAccountAccessRequest({ ...REQUEST_RECOVERY, witness })).toEqual({
        operation: 'request-recovery',
        projectId: PROJECT,
        email: 'person@example.org',
        locale: undefined,
        app: 'contestant',
        witness: null
      });
    }
  );

  it('passes a witness of a recovery request on in lower case', () => {
    expect(parseAccountAccessRequest({ ...REQUEST_RECOVERY, witness: WITNESS.toUpperCase() })).toMatchObject({
      witness: WITNESS
    });
  });
});

describe('parseAccountAccessRequest: the token of the bot check', () => {
  const { project_id: _, ...WITHOUT_PROJECT } = REQUEST_RECOVERY;
  const BODIES = [
    ['a link request', REQUEST_LINK],
    ['a recovery request', REQUEST_RECOVERY],
    ['a recovery request that names no project', { ...WITHOUT_PROJECT, app: 'admin' }]
  ] as const;

  it.each(BODIES)('passes the token of %s on', (_label, body) => {
    expect(parseAccountAccessRequest({ ...body, bot_check_token: 'token' })).toMatchObject({ botCheckToken: 'token' });
  });

  it.each(BODIES)('reads a token of %s that is not a string as none, and still parses the request', (_label, body) => {
    for (const bot_check_token of [undefined, null, 7, {}, ['token']]) {
      const parsed = parseAccountAccessRequest({ ...body, bot_check_token });
      expect(parsed).toMatchObject({ operation: body.operation, botCheckToken: undefined });
    }
  });
});

describe('parseAccountAccessRequest: malformed bodies give null', () => {
  it.each([
    ['an array', [CHECK_CODE]],
    ['a string', 'check-code'],
    ['a number', 7],
    ['null', null],
    ['undefined', undefined],
    ['an empty object', {}]
  ])('rejects %s', (_label, body) => {
    expect(parseAccountAccessRequest(body)).toBeNull();
  });

  it.each([
    ['no operation', { project_id: PROJECT, code: 'ABCD' }],
    ['an unknown operation', { ...CHECK_CODE, operation: 'delete-user' }],
    ['an operation inherited from a prototype key', { ...CHECK_CODE, operation: '__proto__' }],
    ['an operation that is not a string', { ...CHECK_CODE, operation: ['check-code'] }]
  ])('rejects %s', (_label, body) => {
    expect(parseAccountAccessRequest(body)).toBeNull();
  });

  it.each([
    ['no project', { operation: 'check-code', code: 'ABCD' }],
    ['a project that is not a uuid', { ...CHECK_CODE, project_id: 'default' }],
    ['a uuid without its hyphens', { ...CHECK_CODE, project_id: '00000000000000000000000000000001' }],
    ['a uuid with a trailing character', { ...CHECK_CODE, project_id: `${PROJECT}0` }],
    ['a uuid with surrounding spaces', { ...CHECK_CODE, project_id: ` ${PROJECT} ` }],
    ['a project that is not a string', { ...CHECK_CODE, project_id: 1 }]
  ])('rejects %s', (_label, body) => {
    expect(parseAccountAccessRequest(body)).toBeNull();
  });

  it.each([
    ['a code check with no code', { operation: 'check-code', project_id: PROJECT }],
    ['a code check with an empty code', { ...CHECK_CODE, code: '' }],
    ['a code check with a code over 64 characters', { ...CHECK_CODE, code: 'c'.repeat(65) }],
    ['a code check with a code that is not a string', { ...CHECK_CODE, code: 1234 }]
  ])('rejects %s', (_label, body) => {
    expect(parseAccountAccessRequest(body)).toBeNull();
  });

  it.each([
    ['a link request with neither an address nor a code', { operation: 'request-link', project_id: PROJECT }],
    ['a link request with an address with nothing before the @', { ...REQUEST_LINK, email: '@a' }],
    ['a link request with an address over 254 characters', { ...REQUEST_LINK, email: `${'a'.repeat(253)}@b` }],
    ['a link request with an address that holds no @', { ...REQUEST_LINK, email: 'person.example.org' }],
    ['a link request with an address that is not a string', { ...REQUEST_LINK, email: ['person@example.org'] }],
    ['a link request with a malformed address beside a good code', { ...REQUEST_LINK, email: 'x', code: 'ABCD' }],
    ['a link request with an empty code beside a good address', { ...REQUEST_LINK, code: '' }],
    ['a link request with a code over 64 characters', { ...REQUEST_LINK, code: 'c'.repeat(65) }],
    ['a link request with a locale that is not a string', { ...REQUEST_LINK, locale: 5 }]
  ])('rejects %s', (_label, body) => {
    expect(parseAccountAccessRequest(body)).toBeNull();
  });

  it.each([
    ['a recovery request with no project', { operation: 'request-recovery', email: 'person@example.org' }],
    ['a recovery request with no address', { operation: 'request-recovery', project_id: PROJECT }],
    ['a recovery request with a null address', { ...REQUEST_RECOVERY, email: null }],
    ['a recovery request with a code in place of an address', { ...REQUEST_RECOVERY, email: undefined, code: 'ABCD' }],
    ['a recovery request with an address with nothing before the @', { ...REQUEST_RECOVERY, email: '@a' }],
    ['a recovery request with an address over 254 characters', { ...REQUEST_RECOVERY, email: `${'a'.repeat(253)}@b` }],
    ['a recovery request with an address that holds no @', { ...REQUEST_RECOVERY, email: 'person.example.org' }],
    ['a recovery request with an address that is not a string', { ...REQUEST_RECOVERY, email: ['person@example.org'] }],
    ['a recovery request with a locale that is not a string', { ...REQUEST_RECOVERY, locale: 5 }]
  ])('rejects %s', (_label, body) => {
    expect(parseAccountAccessRequest(body)).toBeNull();
  });

  it.each([
    ['a code sign-in with no code', { operation: 'code-sign-in', project_id: PROJECT, password: 'p' }],
    ['a code sign-in with no password', { operation: 'code-sign-in', project_id: PROJECT, code: 'ABCD' }],
    ['a code sign-in with an empty password', { ...CODE_SIGN_IN, password: '' }],
    ['a code sign-in with a password over 1024 characters', { ...CODE_SIGN_IN, password: 'p'.repeat(1025) }],
    ['a code sign-in with a code over 64 characters', { ...CODE_SIGN_IN, code: 'c'.repeat(65) }],
    ['a code sign-in with a password that is not a string', { ...CODE_SIGN_IN, password: 12345678 }]
  ])('rejects %s', (_label, body) => {
    expect(parseAccountAccessRequest(body)).toBeNull();
  });
});

describe('the answers are a closed set', () => {
  it('builds three code-status bodies and no fourth', () => {
    expect(codeStatusBody('valid')).toEqual({ status: 'valid' });
    expect(codeStatusBody('used')).toEqual({ status: 'used' });
    expect(codeStatusBody('unknown')).toEqual({ status: 'unknown' });

    const others: Array<unknown> = ['expired', 'VALID', '', null, undefined, 1, { status: 'valid' }, 'claimed'];
    for (const other of others) {
      expect(codeStatusBody(other as CodeStatus)).toEqual({ status: 'unknown' });
    }
  });

  it('answers a link request with a body of exactly one key', () => {
    expect(Object.keys(ACCEPTED_BODY)).toEqual(['accepted']);
    expect(ACCEPTED_BODY).toEqual({ accepted: true });
  });

  it('gives the request-recovery operation no answer of its own: the module exports its fixed bodies and no other', () => {
    const bodies = Object.keys(contract).filter((name) => name.endsWith('_BODY'));
    expect(bodies.sort()).toEqual([
      'ACCEPTED_BODY',
      'ADDRESS_INVITED_BODY',
      'ADDRESS_IN_USE_BODY',
      'ADDRESS_REFUSED_BODY',
      'ADDRESS_SENT_BODY',
      'BAD_REQUEST_BODY',
      'BOT_CHECK_FAILED_BODY',
      'BOT_CHECK_UNAVAILABLE_BODY',
      'INTERNAL_ERROR_BODY',
      'INVALID_CREDENTIALS_BODY',
      'METHOD_NOT_ALLOWED_BODY',
      'TOO_MANY_REQUESTS_BODY',
      'UNAUTHENTICATED_BODY'
    ]);
    expect(parseAccountAccessRequest(REQUEST_RECOVERY)?.operation).toBe('request-recovery');
  });

  it('holds the five fixed failure bodies', () => {
    expect(BAD_REQUEST_BODY).toEqual({ error: 'bad-request' });
    expect(METHOD_NOT_ALLOWED_BODY).toEqual({ error: 'method-not-allowed' });
    expect(INTERNAL_ERROR_BODY).toEqual({ error: 'internal' });
    expect(INVALID_CREDENTIALS_BODY).toEqual({ result: 'invalid-credentials' });
    expect(TOO_MANY_REQUESTS_BODY).toEqual({ error: 'too-many-requests' });
  });

  it('answers a caller over the per-caller limit with a body of exactly one key, the same for every operation it limits', () => {
    expect(Object.keys(TOO_MANY_REQUESTS_BODY)).toEqual(['error']);
  });

  it('holds the five bodies of the address confirmation', () => {
    expect(ADDRESS_SENT_BODY).toEqual({ result: 'sent' });
    expect(ADDRESS_IN_USE_BODY).toEqual({ result: 'in-use' });
    expect(ADDRESS_INVITED_BODY).toEqual({ result: 'invited' });
    expect(ADDRESS_REFUSED_BODY).toEqual({ result: 'refused' });
    expect(UNAUTHENTICATED_BODY).toEqual({ error: 'unauthenticated' });
  });

  it('cannot be changed by a caller of the module', () => {
    for (const body of [
      ACCEPTED_BODY,
      BAD_REQUEST_BODY,
      METHOD_NOT_ALLOWED_BODY,
      INTERNAL_ERROR_BODY,
      INVALID_CREDENTIALS_BODY,
      ADDRESS_SENT_BODY,
      ADDRESS_IN_USE_BODY,
      ADDRESS_INVITED_BODY,
      ADDRESS_REFUSED_BODY,
      UNAUTHENTICATED_BODY,
      TOO_MANY_REQUESTS_BODY
    ]) {
      expect(Object.isFrozen(body)).toBe(true);
    }
  });

  it('answers a sign-in with the two tokens and nothing about the user', () => {
    const body = signedInBody({
      access_token: 'access',
      refresh_token: 'refresh',
      user: { email: 'person@example.org' }
    } as never);
    expect(body).toEqual({ result: 'signed-in', access_token: 'access', refresh_token: 'refresh' });
    expect(Object.keys(body).sort()).toEqual(['access_token', 'refresh_token', 'result']);
  });
});

describe('CORS_HEADERS', () => {
  it('lets a cross-origin browser read Retry-After, the one header beyond the safelist an answer carries', () => {
    expect(CORS_HEADERS['Access-Control-Expose-Headers']).toBe('Retry-After');
  });

  it('admits every origin and the headers the browser client sends', () => {
    expect(CORS_HEADERS['Access-Control-Allow-Origin']).toBe('*');
    expect(CORS_HEADERS['Access-Control-Allow-Headers']).toBe(
      'authorization, x-client-info, apikey, content-type, x-openvaa-preview'
    );
    expect(Object.keys(CORS_HEADERS).sort()).toEqual([
      'Access-Control-Allow-Headers',
      'Access-Control-Allow-Origin',
      'Access-Control-Expose-Headers'
    ]);
  });

  it('reaches the browser through the Headers of a Response', () => {
    const headers = new Response(null, { status: 429, headers: { ...CORS_HEADERS, 'Retry-After': '42' } }).headers;
    expect(headers.get('access-control-expose-headers')).toBe('Retry-After');
    expect(headers.get('retry-after')).toBe('42');
  });

  it('cannot be changed by a caller of the module', () => {
    expect(Object.isFrozen(CORS_HEADERS)).toBe(true);
  });
});

describe('admitWitness', () => {
  /** Stand-ins for the deployment's keys, built by concatenation; the function compares them as opaque strings. */
  const SECRET_KEY = 'sb_' + 'secret_' + 'defaultKeyOfThisDeployment0123';
  const OTHER_SECRET_KEY = 'sb_' + 'secret_' + 'anotherKeyOfThisDeployment0123';
  const LEGACY_SERVICE_KEY = 'eyJ' + 'hbGciOiJIUzI1NiJ9.' + 'serviceRolePayload.serviceRoleSignature';
  const PUBLISHABLE_KEY = 'sb_' + 'publishable_' + 'defaultKeyOfThisDeployment0123';
  const LEGACY_ANON_KEY = 'eyJ' + 'hbGciOiJIUzI1NiJ9.' + 'anonPayload.anonSignature';
  /** The secret key reader the function hands in. */
  function readSecretKey(): string {
    return SECRET_KEY;
  }
  const LINK = parseAccountAccessRequest({ ...REQUEST_LINK, witness: WITNESS })!;
  const RECOVERY = parseAccountAccessRequest({ ...REQUEST_RECOVERY, witness: WITNESS })!;

  /** The key with its last character changed. */
  function offByOne(key: string): string {
    return `${key.slice(0, -1)}${key.endsWith('x') ? 'y' : 'x'}`;
  }

  it.each([
    ['a link request', LINK],
    ['a recovery request', RECOVERY]
  ])('keeps the witness of %s whose bearer is the secret key', (_name, request) => {
    expect(admitWitness(request, `Bearer ${SECRET_KEY}`, readSecretKey)).toEqual(request);
  });

  it.each([
    ['no Authorization', null],
    ['a bearer differing in one character', `Bearer ${offByOne(SECRET_KEY)}`],
    ['the key without the Bearer scheme', SECRET_KEY],
    ['the key as bearer with a suffix', `Bearer ${SECRET_KEY}x`],
    ['another secret key as bearer', `Bearer ${OTHER_SECRET_KEY}`],
    ['the legacy service-role key as bearer', `Bearer ${LEGACY_SERVICE_KEY}`],
    ['the publishable key as bearer', `Bearer ${PUBLISHABLE_KEY}`],
    ['the legacy anon key as bearer', `Bearer ${LEGACY_ANON_KEY}`],
    ['an empty bearer', 'Bearer ']
  ])('drops the witness of a link and a recovery request with %s, and changes nothing else', (_name, authorization) => {
    expect(admitWitness(LINK, authorization, readSecretKey)).toEqual({ ...LINK, witness: null });
    expect(admitWitness(RECOVERY, authorization, readSecretKey)).toEqual({ ...RECOVERY, witness: null });
  });

  it('admits nothing when the secret key is empty', () => {
    expect(admitWitness(LINK, 'Bearer ', () => '')).toEqual({ ...LINK, witness: null });
  });

  it('passes on what reading the secret key throws for a request with a witness', () => {
    const failure = new Error('ERR_ENV_UNCONFIGURED');
    expect(() =>
      admitWitness(LINK, `Bearer ${SECRET_KEY}`, () => {
        throw failure;
      })
    ).toThrow(failure);
  });

  it.each([
    ['no Authorization', null],
    ['the secret key as bearer', `Bearer ${SECRET_KEY}`],
    ['the publishable key as bearer', `Bearer ${PUBLISHABLE_KEY}`]
  ])(
    'returns an operation that carries no witness as it is, without reading the key, with %s',
    (_name, authorization) => {
      const check = parseAccountAccessRequest(CHECK_CODE)!;
      function unread(): string {
        throw new Error('the key was read');
      }
      expect(admitWitness(check, authorization, unread)).toBe(check);
      expect(admitWitness({ ...LINK, witness: null }, authorization, unread)).toEqual({ ...LINK, witness: null });
    }
  );
});

describe('parseAccountAccessRequest: an Admin App recovery that names no project', () => {
  const CENTRAL_RECOVERY = { operation: 'request-recovery', email: 'Person@Example.ORG ', app: 'admin' };

  it('parses to the central recovery request, with the address trimmed and lower-cased', () => {
    expect(parseAccountAccessRequest(CENTRAL_RECOVERY)).toEqual({
      operation: 'request-recovery',
      scope: 'deployment',
      email: 'person@example.org',
      locale: undefined,
      witness: null,
      app: 'admin'
    });
  });

  it('carries no project, and is told apart by its scope', () => {
    const parsed = parseAccountAccessRequest(CENTRAL_RECOVERY);
    expect(parsed).not.toBeNull();
    expect(Object.keys(parsed ?? {}).sort()).toEqual([
      'app',
      'botCheckToken',
      'email',
      'locale',
      'operation',
      'scope',
      'witness'
    ]);
    expect(isCentralRecovery(parsed!)).toBe(true);
    expect(isCentralRecovery(parseAccountAccessRequest({ ...REQUEST_RECOVERY, app: 'admin' })!)).toBe(false);
  });

  it('passes the locale on untouched and a witness on in lower case, as a recovery that names a project does', () => {
    expect(
      parseAccountAccessRequest({ ...CENTRAL_RECOVERY, locale: 'fi', witness: WITNESS.toUpperCase() })
    ).toMatchObject({ scope: 'deployment', locale: 'fi', witness: WITNESS });
    expect(parseAccountAccessRequest({ ...CENTRAL_RECOVERY, witness: 'not-a-uuid' })).toMatchObject({
      scope: 'deployment',
      witness: null
    });
    expect(parseAccountAccessRequest({ ...CENTRAL_RECOVERY, locale: null })).toMatchObject({ locale: undefined });
  });

  it.each([
    ['the Contestant App', { ...CENTRAL_RECOVERY, app: 'contestant' }],
    ['no app', { operation: 'request-recovery', email: 'person@example.org' }],
    ['a null app', { ...CENTRAL_RECOVERY, app: null }],
    ['an app outside the set', { ...CENTRAL_RECOVERY, app: 'Admin' }],
    ['a null project', { ...CENTRAL_RECOVERY, project_id: null }],
    ['an empty project', { ...CENTRAL_RECOVERY, project_id: '' }],
    ['a project that is not a uuid', { ...CENTRAL_RECOVERY, project_id: 'default' }],
    ['no address', { operation: 'request-recovery', app: 'admin' }],
    ['a malformed address', { ...CENTRAL_RECOVERY, email: 'person.example.org' }],
    ['a locale that is not a string', { ...CENTRAL_RECOVERY, locale: 5 }]
  ])('takes a project-less recovery request with %s for a malformed body', (_label, body) => {
    expect(parseAccountAccessRequest(body)).toBeNull();
  });

  it.each([
    ['a link request', { operation: 'request-link', email: 'person@example.org', app: 'admin' }],
    ['a code check', { operation: 'check-code', code: 'ABCD', app: 'admin' }],
    ['a code sign-in', { operation: 'code-sign-in', code: 'ABCD', password: 'p', app: 'admin' }],
    ['an address confirmation', { operation: 'confirm-address', email: 'person@example.org', app: 'admin' }]
  ])('takes %s that names no project for a malformed body, whatever app it names', (_label, body) => {
    expect(parseAccountAccessRequest(body)).toBeNull();
  });

  it('keeps the witness of a project-less recovery only for the secret key, as for any other request', () => {
    const request = parseAccountAccessRequest({ ...CENTRAL_RECOVERY, witness: WITNESS })!;
    expect(admitWitness(request, 'Bearer sb_secret_key', () => 'sb_secret_key')).toEqual(request);
    expect(admitWitness(request, null, () => 'sb_secret_key')).toEqual({ ...request, witness: null });
  });
});

describe('mail-admin-invitation', () => {
  const INVITATION = 'AAAAAAAA-0000-4000-8000-000000000001';

  it('names an invitation and no project', () => {
    expect(
      parseAccountAccessRequest({ operation: 'mail-admin-invitation', invitation_id: INVITATION, locale: 'fi' })
    ).toEqual({ operation: 'mail-admin-invitation', invitationId: INVITATION.toLowerCase(), locale: 'fi' });
  });

  it.each([
    ['no invitation', {}],
    ['an invitation that is no uuid', { invitation_id: 'x' }],
    ['a locale that is no text', { invitation_id: INVITATION, locale: 1 }],
    ['a project', { invitation_id: INVITATION, project_id: INVITATION }]
  ])('is refused with %s', (_case, fields) => {
    expect(parseAccountAccessRequest({ operation: 'mail-admin-invitation', ...fields })).toBeNull();
  });
});
