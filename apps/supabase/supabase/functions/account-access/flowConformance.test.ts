/**
 * Source-level conformance of the account-access handler: the hazards its source must not hold.
 *
 * `index.ts` takes its mail transport from `_shared/mailer.ts`, which imports `nodemailer` through an `npm:` specifier, and its clients from `_shared/clients.ts`, which imports `@supabase/supabase-js` the same way, and names the Deno global, so vitest cannot import it and none of these properties has a runtime to observe here. They are asserted against the module's source text, with comments removed wherever the assertion is about code.
 *
 * Each case forbids one named hazard: an `await` before the uniform answer, a user created by a direct call, an address confirmed on the service's word, a header a caller could steer a link with, a project other than the deployment's, a request without a project served outside host mode, state about a caller kept by a worker, a secret in a log line. A test that ran the handler against stubs would show what the stubs were handed, not what the source can do. Where a property is about every occurrence of something, two counts of the source are compared rather than a count and a constant.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { REDIRECT_CHECK_TTL_MS, SIGN_UP_CHECK_TTL_MS } from '../_shared/deploymentChecks.ts';

const INDEX_SOURCE = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');
const LINK_ISSUE_SOURCE = readFileSync(new URL('./linkIssue.ts', import.meta.url), 'utf8');
const CENTRAL_RECOVERY_SOURCE = readFileSync(new URL('./centralRecovery.ts', import.meta.url), 'utf8');
const CONFIRMATION_SOURCE = readFileSync(new URL('./addressConfirmation.ts', import.meta.url), 'utf8');
const CLIENTS_SOURCE = readFileSync(new URL('../_shared/clients.ts', import.meta.url), 'utf8');
const FAILURE_DETAIL_SOURCE = readFileSync(new URL('../_shared/failureDetail.ts', import.meta.url), 'utf8');
const MAILER_SOURCE = readFileSync(new URL('../_shared/mailer.ts', import.meta.url), 'utf8');
const SIGN_IN_LINK_SOURCE = readFileSync(new URL('../_shared/signInLink.ts', import.meta.url), 'utf8');
const LINK_MINTER_SOURCE = readFileSync(new URL('../_shared/linkMinter.ts', import.meta.url), 'utf8');
const DEPLOYMENT_CHECKS_SOURCE = readFileSync(new URL('../_shared/deploymentChecks.ts', import.meta.url), 'utf8');

/** A source with its block comments and its whole-line comments removed. */
function codeOf(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

const CODE = codeOf(INDEX_SOURCE);
const LINK_ISSUE_CODE = codeOf(LINK_ISSUE_SOURCE);
const CENTRAL_RECOVERY_CODE = codeOf(CENTRAL_RECOVERY_SOURCE);
const CONFIRMATION_CODE = codeOf(CONFIRMATION_SOURCE);
const FAILURE_DETAIL_CODE = codeOf(FAILURE_DETAIL_SOURCE);
const MAILER_CODE = codeOf(MAILER_SOURCE);
const SIGN_IN_LINK_CODE = codeOf(SIGN_IN_LINK_SOURCE);
const LINK_MINTER_CODE = codeOf(LINK_MINTER_SOURCE);
const DEPLOYMENT_CHECKS_CODE = codeOf(DEPLOYMENT_CHECKS_SOURCE);

/** The code of every module of the function that is not a test, by file name, and of the shared module that mints its links. */
const SOURCES = [
  ...readdirSync(new URL('.', import.meta.url))
    .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))
    .map((name) => [name, codeOf(readFileSync(new URL(`./${name}`, import.meta.url), 'utf8'))] as const),
  ['../_shared/linkMinter.ts', LINK_MINTER_CODE] as const
];

/** A call of one of the handler's three loggers, possibly over several lines, capturing its arguments. */
const LOG_CALL = /(?<![\w.])(?:log|requestLog|deploymentScopeLog)\(((?:'[^']*'|[^;'])*?)\);$/gm;

/** How many times a text holds another. */
function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

/** The text of a top-level function of a module's code, from its declaration to the closing brace at column 0. */
function functionBody(name: string, code = CODE): string {
  const start = code.search(new RegExp(`^(?:export )?(?:async )?function ${name}\\(`, 'm'));
  expect(start, `function ${name} was not found`).toBeGreaterThan(-1);
  const end = code.indexOf('\n}\n', start);
  expect(end).toBeGreaterThan(start);
  return code.slice(start, end);
}

/** That a module writes its log lines only through the shared `say`: it imports it, declares no `say` of its own, and calls a logger nowhere itself. */
function expectLogsOnlyThroughSharedSay(code: string): void {
  expect(code).toMatch(/^import \{[^}]*\bsay\b[^}]*\} from '\.\.\/_shared\/failureDetail\.ts';$/m);
  expect(code).not.toMatch(/^(?:export )?(?:async )?function say\(|\b(?:const|let|var) say\b/m);
  expect(code).not.toMatch(/\.log\(/);
  expect(count(functionBody('say', FAILURE_DETAIL_CODE), 'deps.log(')).toBeGreaterThan(0);
  expect(count(functionBody('say', FAILURE_DETAIL_CODE), 'deps.log(')).toBe(count(FAILURE_DETAIL_CODE, 'deps.log('));
}

/** The two operations that are answered before their work is done, each with the background function its branch hands over and the issuer that function calls. */
const LINK_OPERATIONS = [
  { operation: 'request-link', background: 'issueInBackground', issuer: 'issueSignInLink' },
  { operation: 'request-recovery', background: 'issueRecoveryInBackground', issuer: 'issueRecoveryLink' }
] as const;

/** The branch of the handler for one operation, from its condition to its closing brace. */
function branchOf(operation: string): string {
  const start = CODE.indexOf(`if (request.operation === '${operation}') {`);
  expect(start, `the ${operation} branch was not found in the handler`).toBeGreaterThan(-1);
  const end = CODE.indexOf('\n  }\n', start);
  expect(end).toBeGreaterThan(start);
  return CODE.slice(start, end);
}

/** The lines of a source that import through an `npm:` specifier. */
function npmImports(source: string): Array<string> {
  return source.split('\n').filter((line) => /from 'npm:/.test(line));
}

describe('account-access flow conformance', () => {
  it('read the handler, and it is the module under test', () => {
    expect(INDEX_SOURCE.length).toBeGreaterThan(1000);
    expect(CODE).toContain('Deno.serve(');
    expect(CODE).toContain('parseAccountAccessRequest(');
  });

  it('imports nothing through `npm:` or by URL, and sends with the shared mailer', () => {
    expect(npmImports(INDEX_SOURCE)).toEqual([]);
    expect(INDEX_SOURCE).not.toMatch(/from\s*['"`](https?:\/\/|jsr:)/);
    expect(CODE).toMatch(/^import \{ requireSmtpTransport, sendMail \} from '\.\.\/_shared\/mailer\.ts';$/m);
  });

  describe.each(LINK_OPERATIONS)('the uniform answer of $operation', ({ operation, background, issuer }) => {
    it(`cannot let its timing tell an address apart: no await in the ${operation} branch, and its one return after the hand-off to EdgeRuntime.waitUntil`, () => {
      const branch = branchOf(operation);
      const handOff = branch.indexOf('EdgeRuntime.waitUntil(');
      expect(handOff).toBeGreaterThan(-1);
      expect(branch.indexOf('return ')).toBeGreaterThan(handOff);
      expect(count(branch, 'return ')).toBe(1);
      expect(branch).not.toMatch(/\bawait\b/);
    });

    it(`cannot reject after the answer: the background function of ${operation} calls its issuer inside a try with a catch`, () => {
      const body = functionBody(background);
      const tried = body.indexOf('try {');
      const issued = body.indexOf(`${issuer}(`);
      expect(tried).toBeGreaterThan(-1);
      expect(issued).toBeGreaterThan(tried);
      expect(body.indexOf('catch', issued)).toBeGreaterThan(issued);
    });
  });

  describe('the uniform answer of a recovery that names no project', () => {
    /** The part of the central recovery after its caller take: the answer and the hand-off. */
    function afterTake(): string {
      const body = functionBody('answerCentralRecovery');
      const catchStart = body.indexOf('} catch (error) {');
      expect(catchStart, 'the catch around the central take was not found').toBeGreaterThan(-1);
      return body.slice(body.indexOf('\n  }\n', catchStart));
    }

    it('cannot let its timing tell an address apart: no await after the take, and its one return after the hand-off to EdgeRuntime.waitUntil', () => {
      const tail = afterTake();
      const answered = tail.indexOf('answer(ACCEPTED_BODY, 200)');
      const handOff = tail.indexOf('EdgeRuntime.waitUntil(');
      expect(answered).toBeGreaterThan(-1);
      expect(handOff).toBeGreaterThan(answered);
      expect(tail.indexOf('return ')).toBeGreaterThan(handOff);
      expect(count(tail, 'return ')).toBe(1);
      expect(tail).not.toMatch(/\bawait\b/);
    });

    it('cannot reject after the answer: its background function calls its issuer inside a try with a catch', () => {
      const body = functionBody('issueCentralRecoveryInBackground');
      const tried = body.indexOf('try {');
      const issued = body.indexOf('issueCentralRecoveryLink(');
      expect(tried).toBeGreaterThan(-1);
      expect(issued).toBeGreaterThan(tried);
      expect(body.indexOf('catch', issued)).toBeGreaterThan(issued);
    });
  });

  describe('accounts', () => {
    it('creates no user by the admin API’s direct calls', () => {
      const directCalls = ['create' + 'User', 'inviteUser' + 'ByEmail'];
      expect(SOURCES.length).toBeGreaterThan(5);
      for (const [name, code] of SOURCES) {
        for (const call of directCalls) expect(code, name).not.toContain(call);
      }
    });

    it('creates no account for a recovery request: the recovery arm of the shared issue never calls the account-creating dependency, and the link issue mints only through it', () => {
      const issue = functionBody('mintAccountLink', SIGN_IN_LINK_CODE);
      const start = issue.indexOf("if (mail === 'recovery') {");
      expect(start).toBeGreaterThan(-1);
      const end = issue.indexOf('} else {', start);
      expect(end).toBeGreaterThan(start);
      const arm = issue.slice(start, end);
      expect(arm).toContain('minter.mintRecoveryToken(');
      expect(arm).not.toContain('createPasswordlessUser');
      for (const effect of ['createPasswordlessUser(', 'mintMagicLink(', 'mintRecoveryToken(']) {
        expect(LINK_ISSUE_CODE, effect).not.toContain(`.${effect}`);
        expect(CENTRAL_RECOVERY_CODE, effect).not.toContain(`.${effect}`);
      }
      // Which mail a request that names no project earns, and so whether an account is created, is the database's answer alone.
      expect(LINK_ISSUE_CODE).toContain('const recipient = await scope.settle();');
      expect(LINK_ISSUE_CODE).toContain('const { address, mail } = recipient;');
      expect(LINK_ISSUE_CODE).toContain('mintAccountLink(core, { origin, address, mail, locale, app })');
      expect(CENTRAL_RECOVERY_CODE).toContain('settle: () => deps.eligibility(request.email),');
      expect(CENTRAL_RECOVERY_CODE).not.toMatch(/\bmail: '/);
      expect(CENTRAL_RECOVERY_CODE).not.toMatch(/\bmail = /);
      expect(CODE).toContain('...linkMinter(admin),');
    });

    it('mails no token of an invite: the call that creates the user reads no data of its answer', () => {
      const invite = LINK_MINTER_CODE.split('\n').filter((line) => line.includes("type: 'invite'"));
      expect(invite.length).toBeGreaterThan(0);
      for (const line of invite) {
        expect(line).not.toMatch(/\bdata\b/);
        expect(line).not.toContain('hashed_token');
      }
    });
  });

  describe('no address becomes an account’s by any route but the mailed link', () => {
    /** Every admin update in the function's modules whose arguments carry an email key, as `file: arguments`. */
    const carrying = SOURCES.flatMap(([name, code]) =>
      Array.from(code.matchAll(/updateUserById\(([^;]*?)\)\s*;/gs))
        .map((match) => match[1])
        .filter((args) => /\bemail\b/.test(args))
        .map((args) => `${name}: ${args}`)
    );

    it('writes no typed address to an account: the one admin update carrying an address is guarded to the placeholder, and no update goes through the caller’s own session', () => {
      expect(carrying).toHaveLength(1);
      expect(carrying[0].startsWith('index.ts: ')).toBe(true);
      const guard = CODE.indexOf('if (!isPlaceholderEmail(email)) throw');
      expect(guard).toBeGreaterThan(-1);
      expect(guard).toBeLessThan(CODE.indexOf('updateUserById('));
      for (const [name, code] of SOURCES) expect(code, `a user update in ${name}`).not.toMatch(/\bupdateUser\(/);
    });

    it('confirms no address on the service’s word: email_confirm only in the admin update that puts the placeholder back', () => {
      const confirming = SOURCES.reduce(
        (total, [, code]) => total + (code.match(/\bemail_confirm\b/g)?.length ?? 0),
        0
      );
      expect(confirming).toBe(carrying.length);
      expect(carrying[0]).toContain('email_confirm');
    });

    it('verifies no token with the secret key: the effects of the address confirmation name neither the key nor an Authorization header', () => {
      expect(functionBody('addressConfirmationDeps')).not.toMatch(/SERVICE_ROLE|SECRET_KEYS|secretKey|Authorization/);
    });
  });

  describe('the address confirmation', () => {
    it('cannot answer before its work: its branch hands nothing to the runtime', () => {
      expect(branchOf('confirm-address')).not.toContain('EdgeRuntime');
    });

    it('lets no body name the user: the caller is read from the auth service by their own token', () => {
      expect(CODE).toContain('getUser(token)');
      expect(CODE).not.toMatch(/request\.(userId|user_id)/);
    });

    it('makes no service-role client before the caller’s token is accepted: the client is made lazily, and every effect comes after the caller is read', () => {
      const deps = functionBody('addressConfirmationDeps');
      expect(deps).toMatch(/\?\?=\s*secretClient\(\)/);
      expect(deps).not.toMatch(/(?<!\?\?)=\s*secretClient\(\)/);
      const read = CONFIRMATION_CODE.indexOf('deps.callerAccount(');
      expect(read).toBeGreaterThan(-1);
      for (const effect of [
        'deps.takeSlot(',
        'deps.emailInvitationHold(',
        'deps.generateEmailChange(',
        'deps.verifyCurrent(',
        'deps.sendMail('
      ]) {
        expect(CONFIRMATION_CODE.indexOf(effect), effect).toBeGreaterThan(read);
      }
    });

    it('says nothing of an invitation without a slot: the invitation-hold question comes after the slot and before any link', () => {
      const asked = CONFIRMATION_CODE.indexOf('deps.emailInvitationHold(');
      expect(asked).toBeGreaterThan(CONFIRMATION_CODE.indexOf('deps.takeSlot('));
      expect(asked).toBeLessThan(CONFIRMATION_CODE.indexOf('deps.generateEmailChange('));
    });
  });

  describe('the mail', () => {
    it('cannot bypass the configured transport: the function makes no transport, every send of the shared mailer is in its one sendMail function, and its one other transport only asks whether the server is reachable', () => {
      expect(count(CODE, 'createTransport(')).toBe(0);
      expect(count(CODE, '.sendMail(')).toBe(0);
      const send = functionBody('sendMail', MAILER_CODE);
      expect(count(send, 'createTransport(')).toBeGreaterThan(0);
      const verify = functionBody('verifyTransport', MAILER_CODE);
      expect(count(send, 'createTransport(') + count(verify, 'createTransport(')).toBe(
        count(MAILER_CODE, 'createTransport(')
      );
      expect(verify).not.toContain('.sendMail(');
      expect(count(send, '.sendMail(')).toBe(count(MAILER_CODE, '.sendMail('));
    });

    it('cannot send as a sender a caller chose, or to a recipient it did not name: the sender is the configured one, and there is no copy', () => {
      const send = functionBody('sendMail', MAILER_CODE);
      expect(send).toMatch(/const \{ config, from \} = requireSmtpTransport\(\);/);
      expect(functionBody('requireSmtpTransport', MAILER_CODE)).toMatch(/from: configuredSender\(smtp\)/);
      expect(send).not.toContain('request');
      expect(send).not.toMatch(/\b(cc|bcc)\b/);
    });

    it("takes its From and Reply-To only from the project's identity on the configured sender", () => {
      const send = functionBody('sendMail', MAILER_CODE);
      expect(send).toMatch(/mailIdentity\(\{\s*smtpFrom: from,/);
      expect(send).toContain('.sendMail(composeMessage(mail, identity));');
      expect(send).not.toMatch(/\breplyTo:/);
    });
  });

  describe('the request', () => {
    it('cannot steer a link with a header: it names none of the headers a caller could set an origin with', () => {
      const hostOnly = "if (mode.mode !== 'host') return answer(BAD_REQUEST_BODY, 400);";
      expect(count(CODE, hostOnly)).toBe(1);
      expect(CODE.replace(hostOnly, '')).not.toMatch(
        /['"`](origin|referer|host|x-forwarded-host|x-forwarded-for|x-real-ip)['"`]/i
      );
    });

    it('reads no request header but Authorization, and no answer header but the Location of the redirect question', () => {
      const headerReads = Array.from(CODE.matchAll(/(\w+)\.headers\.get\(\s*'([^']*)'\s*\)/g)).map(
        (match) => `${match[1]}:${match[2]}`
      );
      expect(headerReads.length).toBeGreaterThan(0);
      expect([...new Set(headerReads)]).toEqual(['req:Authorization']);
      const checkReads = Array.from(DEPLOYMENT_CHECKS_CODE.matchAll(/(\w+)\.headers\.get\(\s*'([^']*)'\s*\)/g)).map(
        (match) => `${match[1]}:${match[2]}`
      );
      expect(checkReads).toEqual(['response:location']);
      expect(CODE).toMatch(/admitWitness\(\s*parsed,\s*authorization,\s*secretKey\s*\)/);
      expect(count(CODE, '.headers.get(')).toBe(headerReads.length);
      expect(CODE).not.toMatch(/\breq\s*\[/);
      expect(CODE).not.toMatch(/\brequest\.headers\b/);
    });
  });

  describe('the per-caller limit', () => {
    /** The block of the handler that takes the caller's slot, from its condition to its closing brace. */
    function takeBlock(): string {
      const start = CODE.indexOf('if (takesCallerSlot(request.operation)) {');
      expect(start, 'the block of the caller take was not found in the handler').toBeGreaterThan(-1);
      const end = CODE.indexOf('\n    }\n', start);
      expect(end).toBeGreaterThan(start);
      return CODE.slice(start, end);
    }

    /** The central caller take of a recovery that names no project, from the call to the Retry-After check. */
    function centralTake(): string {
      const body = functionBody('answerCentralRecovery');
      const start = body.indexOf("'access_caller_take_central'");
      expect(start, 'the central caller take was not found').toBeGreaterThan(-1);
      const end = body.indexOf('if (seconds !== null) return tooManyRequests(seconds);', start);
      expect(end).toBeGreaterThan(start);
      return body.slice(start, end + 'if (seconds !== null) return tooManyRequests(seconds);'.length);
    }

    /** The arguments of every log call of the handler, with their string literals removed. */
    const logArguments = Array.from(CODE.matchAll(LOG_CALL)).map((match) => match[1].replace(/'[^']*'/g, ''));

    it('is taken once, in the handler, after the request is parsed and before the first operation branch', () => {
      expect(count(CODE, "'access_caller_take'")).toBe(1);
      const take = CODE.indexOf("'access_caller_take'");
      expect(take).toBeGreaterThan(CODE.indexOf('async function handleRequest('));
      expect(take).toBeGreaterThan(CODE.indexOf('parseAccountAccessRequest(body)'));
      expect(take).toBeGreaterThan(CODE.indexOf('admitWitness(parsed,'));
      expect(take).toBeLessThan(CODE.indexOf('request.operation ==='));
      const between = CODE.slice(
        CODE.indexOf('admitWitness(parsed,'),
        CODE.indexOf('if (takesCallerSlot(request.operation)) {')
      );
      expect(between).not.toContain('return ');
    });

    it('is taken for the operations takesCallerSlot names, each branch coming after it, and asked in no branch of code-sign-in or confirm-address', () => {
      const block = takeBlock();
      expect(block).toMatch(/secretClient\(\s*\)\.rpc\(\s*'access_caller_take',/);
      expect(CODE).not.toContain('request.operation !== ');
      const blockStart = CODE.indexOf(block);
      for (const operation of ['request-link', 'request-recovery', 'confirm-address']) {
        expect(CODE.indexOf(`if (request.operation === '${operation}') {`), operation).toBeGreaterThan(blockStart);
      }
      expect(
        CODE.indexOf("if (request.operation === 'code-sign-in') return codeSignIn(request, requestLog);")
      ).toBeGreaterThan(blockStart);
      expect(CODE.indexOf('return await checkCode(request, requestLog);')).toBeGreaterThan(blockStart);
      expect(branchOf('confirm-address')).not.toContain('access_caller_take');
      expect(functionBody('codeSignIn')).not.toContain('access_caller_take');
    });

    it('passes the request’s project and the address callerAddress reads, and stores the address nowhere', () => {
      const block = takeBlock();
      expect(block).toContain('p_project_id: request.projectId,');
      expect(block).toContain('p_address: callerAddress(req.headers)');
      expect(count(centralTake(), 'p_address: callerAddress(req.headers)')).toBe(1);
      const passed = count(CODE, 'p_address: callerAddress(req.headers)');
      expect(count(CODE, 'callerAddress(')).toBe(passed);
      expect(count(CODE, 'p_address')).toBe(passed);
      expect(CODE).not.toMatch(/=\s*callerAddress\(/);
      expect(CODE).not.toContain('cf-connecting-ip');
      expect(CODE).not.toContain('CALLER_ADDRESS_HEADER');
    });

    it('fails closed: a failed take is logged and answered 500 internal, never admitted', () => {
      const block = takeBlock();
      const failureStart = block.indexOf('if (error) {');
      expect(failureStart, 'the failure arm of the caller take was not found').toBeGreaterThan(-1);
      const failureArm = block.slice(failureStart, block.indexOf('}', failureStart));
      expect(failureArm).toMatch(/(?<![\w.])requestLog\(/);
      expect(failureArm).toContain('return answer(INTERNAL_ERROR_BODY, 500);');
      expect(count(failureArm, 'return ')).toBe(1);
    });

    it('fails closed on a throw: one try covers the witness admission and the take, and its catch logs and answers 500 internal', () => {
      const handler = functionBody('serveRequest');
      const tryStart = handler.indexOf('try {', handler.indexOf("req.headers.get('Authorization')"));
      const catchStart = handler.indexOf('} catch (error) {', tryStart);
      expect(tryStart, 'the try around the witness admission and the take was not found').toBeGreaterThan(-1);
      const guarded = handler.slice(tryStart, catchStart);
      expect(guarded).toContain('admitWitness(parsed,');
      expect(guarded).toContain("'access_caller_take'");
      const catchArm = handler.slice(catchStart, handler.indexOf('\n  }\n', catchStart));
      expect(catchArm).toMatch(/(?<![\w.])requestLog\(/);
      expect(catchArm).toContain('return answer(INTERNAL_ERROR_BODY, 500);');
      expect(count(catchArm, 'return ')).toBe(1);
    });

    it('answers a refused caller with 429, its Retry-After and the one body, whatever the operation', () => {
      const block = takeBlock();
      expect(block).toContain('const seconds = retryAfterSeconds(retryAfter);');
      expect(block).toContain('if (seconds !== null) return tooManyRequests(seconds);');
      expect(count(block, 'return ')).toBe(2);
      // Every use but the function's own declaration.
      expect(count(CODE, 'tooManyRequests(')).toBe(
        count(CODE, 'if (seconds !== null) return tooManyRequests(seconds);') + 1
      );
      expect(functionBody('tooManyRequests')).toContain(
        "return answer(TOO_MANY_REQUESTS_BODY, 429, { 'Retry-After': String(seconds) });"
      );
      expect(functionBody('answer')).toContain(
        'return jsonAnswer(body, status, { ...CORS_HEADERS, ...extraHeaders });'
      );
    });

    it('is taken for a recovery that names no project from the central bucket, once, after the witness and before the answer, failing closed alike', () => {
      expect(count(CODE, "'access_caller_take_central'")).toBe(1);
      const body = functionBody('answerCentralRecovery');
      const take = centralTake();
      expect(body.indexOf('admitWitness(parsed,')).toBeGreaterThan(-1);
      expect(body.indexOf("'access_caller_take_central'")).toBeGreaterThan(body.indexOf('admitWitness(parsed,'));
      expect(body.indexOf("'access_caller_take_central'")).toBeLessThan(body.indexOf('answer(ACCEPTED_BODY, 200)'));
      expect(take).not.toContain('p_project_id');
      const failureArm = take.slice(take.indexOf('if (error) {'), take.indexOf('}', take.indexOf('if (error) {')));
      expect(failureArm).toContain('return answer(INTERNAL_ERROR_BODY, 500);');
      expect(take).toContain('if (seconds !== null) return tooManyRequests(seconds);');
      const catchArm = body.slice(
        body.indexOf('} catch (error) {'),
        body.indexOf('\n  }\n', body.indexOf('} catch (error) {'))
      );
      expect(catchArm).toContain('return answer(INTERNAL_ERROR_BODY, 500);');
    });

    it('sends every answer, the 429 and the preflight among them, with the CORS headers that expose Retry-After', () => {
      expect(CODE).not.toContain("'Access-Control-");
      const preflight = "return new Response('ok', { status: 200, headers: CORS_HEADERS });";
      expect(CODE).toContain(preflight);
      expect(count(CODE, 'new Response(')).toBe(
        count(functionBody('answer'), 'new Response(') + count(CODE, preflight)
      );
      expect(count(CODE, 'jsonAnswer(')).toBe(count(functionBody('answer'), 'jsonAnswer('));
      expect(functionBody('answer')).toContain('...CORS_HEADERS');
    });

    it('writes no log line that holds the caller’s address or the request’s headers', () => {
      expect(logArguments.length).toBeGreaterThan(3);
      for (const args of logArguments) {
        expect(args, `a log call with the arguments ${args}`).not.toMatch(
          /\b(req|headers|callerAddress|retryAfter|seconds)\b/
        );
      }
    });
  });

  describe('the project', () => {
    it('reads nothing from its environment but the assets origin and the platform’s address: the mode, the project, the site and the Admin App’s origin are the shared served-project decision’s', () => {
      const literalReads = Array.from(CODE.matchAll(/Deno\.env\.get\(\s*'([A-Z0-9_]+)'\s*\)/g)).map(
        (match) => match[1]
      );
      expect(literalReads.length).toBe(count(CODE, 'Deno.env.get('));
      expect([...new Set(literalReads)].sort()).toEqual(['ASSETS_URL', 'SUPABASE_URL']);
      expect(CODE).toMatch(
        /^import \{ projectResolution, readAdminOrigin, servedProject \} from '\.\.\/_shared\/servedProjectEnv\.ts';$/m
      );
      for (const variable of ['PUBLIC_PROJECT_ID', 'SITE_URL', 'ADMIN_ORIGIN', 'PROJECT_RESOLUTION']) {
        expect(CODE, variable).not.toContain(variable);
      }
      expect(CODE).not.toMatch(/\b(configuredSiteUrl|servesProject|requireEnv)\b/);
    });

    it('gives the assets origin to the sign-in and recovery mails, which go out without a logo when it is missing, and not to the address-confirmation mail or the recovery served as the deployment', () => {
      expect(functionBody('configuredAssetsOrigin')).toContain(
        "return readAssetsOrigin(Deno.env.get('ASSETS_URL'), requestLog);"
      );
      expect(functionBody('linkIssueDeps')).toContain('const assetsOrigin = configuredAssetsOrigin(requestLog);');
      expect(functionBody('linkIssueDeps')).toContain('fetchMailSettings(admin, projectId, assetsOrigin)');
      for (const plain of ['addressConfirmationDeps', 'centralRecoveryDeps']) {
        expect(functionBody(plain), plain).not.toContain('configuredAssetsOrigin');
      }
    });

    it('takes its keys from the shared key helper and its clients from the shared client factory: the caller is read with the publishable key, and the admin client and the code sign-in hold the secret key', () => {
      expect(CODE).toMatch(/import \{[^}]*\bpublishableKey\b[^}]*\} from '\.\.\/_shared\/apiKeys\.ts';/);
      expect(CODE).toMatch(/import \{[^}]*\bsecretKey\b[^}]*\} from '\.\.\/_shared\/apiKeys\.ts';/);
      expect(CODE).toMatch(/import \{[^}]*\bpublishableClient\b[^}]*\} from '\.\.\/_shared\/clients\.ts';/);
      expect(CODE).toMatch(/import \{[^}]*\bsecretClient\b[^}]*\} from '\.\.\/_shared\/clients\.ts';/);
      expect(functionBody('codeSignIn')).not.toContain('publishableClient(');
      expect(functionBody('addressConfirmationDeps')).toMatch(/\bvisitor\s*=\s*publishableClient\(/);
      expect(functionBody('addressConfirmationDeps')).toContain('apikey: publishableKey()');
      expect(functionBody('authServiceAccess', codeOf(CLIENTS_SOURCE))).toContain('apikey: publishableKey()');
    });

    it('serves for a request that names a project only a project the shared decision serves: decided after the parse and before the witness, the caller slot and any operation', () => {
      const handler = functionBody('handleRequest');
      const parsedAt = handler.indexOf('parseAccountAccessRequest(');
      const decidedAt = handler.indexOf('servedProject(parsed.projectId, secretClient())');
      expect(parsedAt).toBeGreaterThan(-1);
      expect(decidedAt).toBeGreaterThan(parsedAt);
      expect(count(CODE, 'servedProject(')).toBe(1);
      for (const later of ['admitWitness(', "'access_caller_take'", 'request.operation ===']) {
        expect(CODE.indexOf(later), later).toBeGreaterThan(CODE.indexOf('servedProject(parsed.projectId'));
      }
    });

    it('serves a request that names no project only in host mode: decided by the shared mode after the parse and before the project decision, the witness, the caller slot and any work', () => {
      const handler = functionBody('handleRequest');
      const branch = 'if (isCentralRecovery(parsed)) return serveCentralRecovery(req, parsed);';
      expect(count(CODE, branch)).toBe(1);
      expect(handler.indexOf(branch)).toBeGreaterThan(handler.indexOf('parseAccountAccessRequest('));
      expect(handler.indexOf(branch)).toBeLessThan(handler.indexOf('servedProject(parsed.projectId'));
      expect(count(CODE, 'serveCentralRecovery(')).toBe(2);
      const serve = functionBody('serveCentralRecovery');
      expect(count(CODE, 'projectResolution()')).toBe(1);
      expect(serve).toContain('projectResolution()');
      const hostOnly = "if (mode.mode !== 'host') return answer(BAD_REQUEST_BODY, 400);";
      expect(serve).toContain(hostOnly);
      const unusable = serve.indexOf("if (mode.mode === 'unusable') {");
      expect(unusable).toBeGreaterThan(serve.indexOf('projectResolution()'));
      const unusableArm = serve.slice(unusable, serve.indexOf('\n  }\n', unusable));
      expect(unusableArm).toContain('return answer(INTERNAL_ERROR_BODY, 500);');
      expect(unusable).toBeLessThan(serve.indexOf(hostOnly));
      expect(count(CODE, 'answerCentralRecovery(')).toBe(2);
      expect(serve.indexOf('answerCentralRecovery(')).toBeGreaterThan(serve.indexOf(hostOnly));
      expect(serve).toContain('answerCentralRecovery(req, parsed, mode.adminOrigin)');
      for (const work of ['admitWitness(', 'access_caller_take', 'EdgeRuntime']) {
        expect(serve, work).not.toContain(work);
      }
    });

    it('answers an unserved project the bad request and an undecidable one the internal error, as before', () => {
      const handler = functionBody('handleRequest');
      const decision = handler.slice(handler.indexOf('try {', handler.indexOf('parseAccountAccessRequest(')));
      const catchArm = decision.slice(decision.indexOf('} catch (error) {'), decision.indexOf('\n  }\n'));
      expect(catchArm).toContain(
        "log('the served project could not be decided; nothing served', describeFailure(error));"
      );
      expect(catchArm).toContain('return answer(INTERNAL_ERROR_BODY, 500);');
      expect(handler).toContain('if (!served.served) return answer(BAD_REQUEST_BODY, 400);');
    });

    it('builds every link from the served project’s origins, or for a recovery that names no project from the host mode’s Admin App origin: each deps factory takes them from the decision, not from the environment', () => {
      expect(functionBody('linkIssueDeps')).toMatch(/origin: served\.origin,\s*adminOrigin: served\.adminOrigin,/);
      expect(functionBody('addressConfirmationDeps')).toMatch(/origin: served\.origin,/);
      expect(functionBody('centralRecoveryDeps')).toMatch(/^function centralRecoveryDeps\(adminOrigin: string\)/);
      expect(functionBody('centralRecoveryDeps')).toMatch(/return \{\s*adminOrigin,/);
      expect(count(CODE, 'centralRecoveryDeps(')).toBe(2);
      expect(functionBody('issueCentralRecoveryInBackground')).toContain('centralRecoveryDeps(adminOrigin)');
      expect(functionBody('answerCentralRecovery')).toContain('issueCentralRecoveryInBackground(request, adminOrigin)');
      for (const builder of ['linkIssueDeps', 'addressConfirmationDeps', 'centralRecoveryDeps']) {
        expect(functionBody(builder), builder).not.toMatch(/SITE_URL|Deno\.env\.get\(\s*'(?!SUPABASE_URL)/);
      }
    });

    it('refuses an incomplete mail transport before any effect: each builder of a mailing flow checks the three required SMTP values before it returns its effects', () => {
      const check = functionBody('configuredMailTransport');
      expect(check).toContain('requireSmtpTransport()');
      for (const builder of ['linkIssueDeps', 'addressConfirmationDeps', 'centralRecoveryDeps']) {
        const body = functionBody(builder);
        const checkedAt = body.indexOf('configuredMailTransport()');
        expect(checkedAt, builder).toBeGreaterThan(-1);
        expect(body.indexOf('return {'), builder).toBeGreaterThan(checkedAt);
      }
    });

    it('asks the database about no project but the request’s', () => {
      const passed = Array.from(CODE.matchAll(/p_project_id:\s*([\w.]+)/g)).map((match) => match[1]);
      expect(passed.length).toBeGreaterThan(0);
      expect(passed.length).toBe(count(CODE, 'p_project_id'));
      for (const value of passed) expect(['request.projectId', 'projectId']).toContain(value);
    });
  });

  describe('clients and sessions', () => {
    it('keeps no session in a worker: every client comes from the shared factory, which builds each with persistSession and autoRefreshToken off', () => {
      expect(CODE).not.toContain('createClient(');
      expect(CODE).not.toContain('supabase-js');
      const clients = codeOf(CLIENTS_SOURCE);
      expect(clients).toMatch(/const SESSIONLESS = \{\s*persistSession:\s*false,\s*autoRefreshToken:\s*false\s*\}/);
      const sessionless = Array.from(
        clients.matchAll(
          /createClient\([^;]*?auth:\s*(?:SESSIONLESS|\{\s*\.\.\.options\.auth,\s*\.\.\.SESSIONLESS\s*\})/g
        )
      );
      expect(sessionless.length).toBeGreaterThan(0);
      expect(sessionless).toHaveLength(count(clients, 'createClient('));
    });

    it('signs the claimant in on a secret-key client of its own, which the auth service asks for no second bot check token, and never answers with the claimant', () => {
      const signIn = functionBody('codeSignIn');
      expect(signIn).toMatch(/\bsignInClient\s*=\s*secretClient\(\);/);
      expect(count(signIn, 'signInClient')).toBe(2);
      expect(signIn).toContain('signInClient.auth.signInWithPassword(');
      expect(signIn).not.toMatch(/answer\([^)]*claimant/);
    });

    it('keeps no state about a caller at module level: no module-level let or var', () => {
      expect(CODE).not.toMatch(/^(let|var)\s/m);
      expect(LINK_ISSUE_CODE).not.toMatch(/^(let|var)\s/m);
      expect(CENTRAL_RECOVERY_CODE).not.toMatch(/^(let|var)\s/m);
      expect(CONFIRMATION_CODE).not.toMatch(/^(let|var)\s/m);
    });
  });

  describe('the memory of the deployment checks', () => {
    /** Every module-level `const` with an initialiser, as `[name, the start of its initialiser]`. */
    const moduleConstants = Array.from(CODE.matchAll(/^const (\w+) = (.*)$/gm)).map((match) => [match[1], match[2]]);

    it('keeps no state about a caller at module level: every module constant is a literal, the frozen header set, a logger or a deployment check with its expiring memory', () => {
      expect(moduleConstants.length).toBeGreaterThan(0);
      for (const [name, initialiser] of moduleConstants) {
        expect(initialiser, `the module-level constant ${name}`).toMatch(
          /^('[^']*';|\d+;|Object\.freeze\(\{|makeLog\('account-access'\);|bindLog\(log, \{ scope: 'deployment' \}\);|create(SignUp|Redirect)Check\(\{ access: authServiceAccess \}\);)/
        );
      }
    });

    it('holds no boolean, Map or Set that could remember a check for a worker’s lifetime', () => {
      expect(CODE).not.toMatch(/new (Map|Set|WeakMap|WeakSet)\b/);
      expect(CODE).not.toMatch(/^(?:const|let|var) \w+(?:: \w+)? = (?:true|false)\b/m);
      expect(CODE).not.toMatch(/^(?:const|let|var) \w+(?:: [^=]+)? = (?:\[|\{)/m);
    });

    it('cannot keep a reopened sign-up closed: a memory forgets within its bounded lifetime and remembers only a positive answer', () => {
      expect(SIGN_UP_CHECK_TTL_MS).toBeLessThanOrEqual(60000);
      expect(REDIRECT_CHECK_TTL_MS).toBeLessThanOrEqual(600000);
      expect(count(CODE, '.remember(')).toBe(0);
      const remembered = count(DEPLOYMENT_CHECKS_CODE, 'memory.remember(');
      expect(remembered).toBe(2);
      expect(Array.from(DEPLOYMENT_CHECKS_CODE.matchAll(/if \((closed|admitted)\) memory\.remember\(/g))).toHaveLength(
        remembered
      );
    });
  });

  describe('the log', () => {
    /** The arguments of the one `call` line: the operation and the answered status, and nothing else. */
    const CALL_LINE = "'call', { event: 'call', operation: parsed.operation, status: response.status }";

    /** The one line of a request that names no project in an unusable mode: the variable, which is configuration. */
    const UNUSABLE_LINE = "'the project mode is unusable; nothing served', { variable: mode.variable }";

    it('writes one call line per served request, after the bind, with its operation and the answered status', () => {
      const handler = functionBody('handleRequest');
      const bound = handler.indexOf('const requestLog = bindLog(');
      const served = handler.indexOf('const response = await serveRequest(req, parsed, served, requestLog);');
      const line = handler.indexOf(`requestLog(${CALL_LINE});`);
      expect(bound).toBeGreaterThan(-1);
      expect(served).toBeGreaterThan(bound);
      expect(line).toBeGreaterThan(served);
      expect(handler.slice(line)).toMatch(/^[^\n]*\n\s*return response;$/);
      expect(count(CODE, "requestLog('call',")).toBe(1);
      expect(Array.from(CODE.matchAll(/(?<!function )\bserveRequest\(/g))).toHaveLength(1);
    });

    it('writes one call line per request served as the deployment, with the scope and no project, after the host check', () => {
      const serve = functionBody('serveCentralRecovery');
      const responded = serve.indexOf('const response = await answerCentralRecovery(req, parsed, mode.adminOrigin);');
      const line = serve.indexOf(`deploymentScopeLog(${CALL_LINE});`);
      expect(responded).toBeGreaterThan(
        serve.indexOf("if (mode.mode !== 'host') return answer(BAD_REQUEST_BODY, 400);")
      );
      expect(line).toBeGreaterThan(responded);
      expect(serve.slice(line)).toMatch(/^[^\n]*\n\s*return response;$/);
    });

    it('answers a request to mail an invitation without the caller’s token by the refusal, asks for the invitation with that token and never the secret key, and writes its one call line', () => {
      const serve = functionBody('serveAdminInvitationMail');
      expect(serve).toContain('token === null');
      expect(serve).toContain('answer(UNAUTHENTICATED_BODY, 401)');
      expect(serve.slice(serve.indexOf(`deploymentScopeLog(${CALL_LINE});`))).toMatch(/^[^\n]*\n\s*return response;$/);
      const deps = functionBody('adminInvitationMailDeps');
      expect(deps).toContain('publishableClient({ global: { headers: { Authorization: `Bearer ${token}` } } })');
      expect(deps).toContain("caller.rpc('admin_invitation_mail_request'");
      expect(count(deps, 'secretClient()')).toBe(1);
      expect(count(CODE, "deploymentScopeLog('call',")).toBe(2);
    });

    it('writes every line of a request that names no project through the scope-bound writer, never through the project-bound or the unbound one', () => {
      for (const name of ['serveCentralRecovery', 'answerCentralRecovery', 'issueCentralRecoveryInBackground']) {
        const body = functionBody(name);
        expect(body, name).not.toMatch(/(?<![\w.])(?:log|requestLog)\(/);
        expect(body, name).toMatch(/(?<![\w.])deploymentScopeLog\(/);
      }
      expect(functionBody('centralRecoveryDeps')).toMatch(/\n {4}log: deploymentScopeLog\n {2}\};$/);
      expect(CODE).toMatch(/^const deploymentScopeLog = bindLog\(log, \{ scope: 'deployment' \}\);$/m);
      expect(count(CODE, "scope: 'deployment'")).toBe(1);
    });

    it('sends the mail of a recovery that names no project with no project’s settings: the deployment’s sender and default contact', () => {
      expect(CENTRAL_RECOVERY_CODE).toContain('settings: async () => EMPTY_MAIL_SETTINGS,');
      expect(CENTRAL_RECOVERY_CODE).not.toContain('sendMail');
      expect(functionBody('centralRecoveryDeps')).toMatch(/\n {4}sendMail,\n/);
      expect(CENTRAL_RECOVERY_CODE).not.toMatch(/mailSettings|account_access_mail_settings/);
    });

    it('makes every send through sendLogged, which writes its mail line, and hands each the mail settings', () => {
      for (const [name, code] of [
        ['linkIssue.ts', LINK_ISSUE_CODE],
        ['addressConfirmation.ts', CONFIRMATION_CODE]
      ] as const) {
        const logged = Array.from(
          code.matchAll(
            /await sendLogged\((?:core|deps), \{ mail: (?:MAIL_KINDS\[app\]\[mail\]|'addressConfirmation'), locale \}, \(\) =>\s*(?:core|deps)\.sendMail\(([^;]*?)\)\s*\);/g
          )
        ).map((match) => match[1]);
        expect(logged.length, name).toBeGreaterThan(0);
        for (const args of logged) expect(args, name).toMatch(/, settings$/);
        expect(count(code, '.sendMail('), name).toBe(logged.length);
        expect(count(code, 'sendLogged('), name).toBe(logged.length);
      }
    });

    /** The identifiers that hold an address, a code, a password, a token or a request anywhere in the handler. */
    const SENSITIVE = [
      'recipient',
      'claimant',
      'address',
      'email',
      'to',
      'code',
      'password',
      'tokenHash',
      'hashed_token',
      'session',
      'signedIn',
      'data',
      'request',
      'body',
      'link'
    ];

    it('cannot be written around its function name: no console call but in the shared logger, made once with the function’s name', () => {
      expect(CODE).not.toContain('console.');
      expect(CENTRAL_RECOVERY_CODE).not.toContain('console.');
      expect(CODE).toMatch(/^const log = makeLog\('account-access'\);$/m);
      expect(count(CODE, 'makeLog(')).toBe(1);
      const logger = functionBody('makeLog', FAILURE_DETAIL_CODE);
      expect(count(logger, 'console.')).toBe(1);
      expect(count(FAILURE_DETAIL_CODE, 'console.')).toBe(1);
      expect(logger).toContain('console.error(JSON.stringify(line))');
    });

    it('cannot carry a value: it is called with a fixed message and, at most, the name and code of a caught failure', () => {
      const calls = Array.from(CODE.matchAll(LOG_CALL)).map((match) => match[1].replace(/\s+/g, ' ').trim());
      expect(calls.length).toBeGreaterThan(0);
      expect(calls).toContain(UNUSABLE_LINE);
      for (const args of calls) {
        if (args === CALL_LINE || args === UNUSABLE_LINE) continue;
        expect(args, `a log call with the arguments ${args}`).toMatch(
          /^'[^'$]*'(, describeFailure\((error|lookupError)\))?$/
        );
      }
    });

    it('receives none of the identifiers that hold an address, a code, a password or a token', () => {
      const calls = Array.from(CODE.matchAll(LOG_CALL)).map((match) => match[1].replace(/'[^']*'/g, ''));
      for (const args of calls) {
        for (const identifier of SENSITIVE) {
          expect(args, `the identifier ${identifier} in a log call`).not.toMatch(new RegExp(`\\b${identifier}\\b`));
        }
      }
    });

    it('binds its logger to the served project right after the decision, and writes no line after it through the unbound one', () => {
      const bind = 'const requestLog = bindLog(log, { project: served.projectId });';
      expect(count(CODE, bind)).toBe(1);
      const boundAt = CODE.indexOf(bind);
      expect(boundAt).toBeGreaterThan(CODE.indexOf('if (!served.served) return answer(BAD_REQUEST_BODY, 400);'));
      expect(CODE.slice(boundAt)).not.toMatch(/(?<![\w.])log\(/);
      expect(CODE.slice(0, boundAt)).toMatch(/(?<![\w.])log\(/);
    });

    it('passes only the bound logger to every deps object of a served request', () => {
      for (const builder of ['linkIssueDeps', 'addressConfirmationDeps']) {
        const calls = Array.from(CODE.matchAll(new RegExp(`(?<!function )\\b${builder}\\(([^)]*)\\)`, 'g'))).map(
          (match) => match[1]
        );
        expect(calls.length, builder).toBeGreaterThan(0);
        for (const args of calls) expect(args, builder).toBe('served, requestLog');
        expect(functionBody(builder), builder).toMatch(/\n {4}log: requestLog\n {2}\};$/);
      }
    });

    it('cannot carry a value inside the link issue either', () => {
      expect(LINK_ISSUE_CODE).not.toContain('console.');
      const calls = Array.from(LINK_ISSUE_CODE.matchAll(/\bsay\(core, (.*)\);$/gm)).map((match) => match[1]);
      expect(calls.length).toBeGreaterThan(0);
      for (const args of calls) {
        expect(args, `a log call with the arguments ${args}`).toMatch(
          /^'[^'$]*'(, describeFailure\((error|releaseError|witnessError)\))?$/
        );
      }
      expectLogsOnlyThroughSharedSay(LINK_ISSUE_CODE);
    });

    it('writes no line of its own in the recovery that names no project: the shared link issue writes them all', () => {
      expect(CENTRAL_RECOVERY_CODE).not.toMatch(/\b(?:say|log)\(/);
      expect(CENTRAL_RECOVERY_CODE).not.toContain('project');
    });

    it('cannot carry a value inside the address confirmation either', () => {
      expect(CONFIRMATION_CODE).not.toContain('console.');
      const calls = Array.from(CONFIRMATION_CODE.matchAll(/\bsay\(\s*deps,\s*([\s\S]*?)\);$/gm)).map((match) =>
        match[1].replace(/\s+/g, ' ').trim()
      );
      expect(calls.length).toBeGreaterThan(0);
      for (const args of calls) {
        expect(args, `a log call with the arguments ${args}`).toMatch(
          /^'[^'$]*',? ?(describeFailure\((error|releaseError)\),?)?$/
        );
      }
      expectLogsOnlyThroughSharedSay(CONFIRMATION_CODE);
    });
  });
});
