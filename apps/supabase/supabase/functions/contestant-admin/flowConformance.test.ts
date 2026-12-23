/**
 * Source-level conformance of contestant-admin's gate: the order of the checks before the service-role client, the permission asked, the actor passed on, the optional mask, the mails' assets origin, and the one logger.
 *
 * `handler.ts` and `deps.ts` import, through the shared clients and mailer, npm packages by `npm:` specifiers, which only Deno resolves, so vitest cannot import them unreplaced and the properties are asserted against their source text, with comments removed.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** A module's source with its comments removed, so an assertion measures code and not prose. */
function codeOf(file: string): string {
  return readFileSync(new URL(file, import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

const INDEX = codeOf('./index.ts');
const HANDLER = codeOf('./handler.ts');
const DEPS = codeOf('./deps.ts');
const OPERATIONS = codeOf('./operations.ts');

/** The arguments of the one `call` line: the operation and the answered status, and nothing else. */
const CALL_LINE = "'call', { event: 'call', operation: request.operation, status: response.status }";

/** The position of the first occurrence of a fragment, failing when it is absent. */
function at(source: string, fragment: string): number {
  const index = source.indexOf(fragment);
  expect(index, `${fragment} is in the source`).toBeGreaterThanOrEqual(0);
  return index;
}

describe('contestant-admin flow conformance', () => {
  it('serves the handler, and the entry point holds nothing else', () => {
    expect(INDEX.trim()).toBe("import { handleRequest } from './handler.ts';\n\nDeno.serve(handleRequest);");
    expect(HANDLER).toContain('export async function handleRequest(req: Request): Promise<Response> {');
  });

  it('parses the body, then verifies the caller and asks its authority, and only then makes the service-role client, decides the served project and runs the operation', () => {
    const order = [
      "req.method === 'OPTIONS'",
      "req.method !== 'POST'",
      'req.json()',
      'parseContestantAdminRequest(',
      "req.headers.get('Authorization')",
      'callerClient.auth.getUser()',
      'callerMayOnProject(',
      'secretClient()',
      'project = await projectFor(request, admin);',
      "if (project === null) return refuse('bad-request');",
      'const requestLog = bindLog(log, { project: project.projectId });',
      'runContestantAdminOperation('
    ].map((fragment) => at(HANDLER, fragment));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('makes the caller client with the publishable key and the caller token, and asks project.edit_entities through it', () => {
    expect(HANDLER).toMatch(/import \{[^}]*\bpublishableClient\b[^}]*\} from '\.\.\/_shared\/clients\.ts';/);
    expect(HANDLER).toMatch(/publishableClient\(\{\s*global: \{ headers: \{ Authorization: authorization \} \}/);
    expect(HANDLER).toContain("callerMayOnProject(callerClient, request.projectId, 'project.edit_entities')");
    expect(HANDLER).toMatch(/if \(!\(await callerMayOnProject\([^)]*\)\)\)\s*return refuse\('forbidden'\)/);
    expect(HANDLER).toMatch(/if \(userError \|\| !callerUser\) return refuse\('unauthenticated'\)/);
  });

  it('makes the service-role client once, in the handler, after the gate', () => {
    expect(HANDLER.match(/secretClient\(\)/g)).toHaveLength(1);
    for (const source of [DEPS, OPERATIONS]) {
      expect(source).not.toContain('secretClient(');
      expect(source).not.toContain('secretKey(');
      expect(source).not.toContain('createClient(');
    }
    expect(HANDLER).not.toContain('createClient(');
  });

  it('answers an undecidable served project the internal error with a line naming only the failure', () => {
    const decision = HANDLER.slice(at(HANDLER, 'project = await projectFor(request, admin);'));
    const catchArm = decision.slice(decision.indexOf('} catch (error) {'), decision.indexOf('if (project === null)'));
    expect(catchArm).toContain(
      "log('the served project could not be decided; nothing served', describeFailure(error));"
    );
    expect(catchArm).toContain("return refuse('internal');");
    expect(HANDLER).toMatch(
      /^import \{ hostlessProject, servedProject \} from '\.\.\/_shared\/servedProjectEnv\.ts';$/m
    );
  });

  it('reads no project, site or Admin App origin itself: every link starts with the served project origin', () => {
    expect(`${HANDLER}${DEPS}`).not.toMatch(/PUBLIC_PROJECT_ID|'SITE_URL'|'ADMIN_ORIGIN'|requireEnv/);
    expect(DEPS).toMatch(/origin: project\.origin,/);
    expect(DEPS).toMatch(/\n {4}log: requestLog\n {2}\};/);
  });

  it('passes the bound logger to the deps, and writes no line through the unbound one after the decision', () => {
    expect(HANDLER).toContain('contestantAdminDeps(admin, project, requestLog)');
    const boundAt = at(HANDLER, 'const requestLog = bindLog(log, { project: project.projectId });');
    const servedPart = HANDLER.slice(boundAt, HANDLER.indexOf('} catch (error) {', boundAt));
    expect(servedPart).not.toMatch(/(?<![\w.])log\(/);
    expect(HANDLER.slice(at(HANDLER, 'async function serveOperation('))).not.toMatch(/(?<![\w.])log\(/);
  });

  it('writes one call line per served request, with its operation and the answered status', () => {
    const line = `requestLog(${CALL_LINE});`;
    expect(HANDLER.split(line).length - 1).toBe(1);
    expect(HANDLER.indexOf(line)).toBeGreaterThan(at(HANDLER, 'const response = await serveOperation('));
  });

  it('hands every send the project settings, and makes each through sendLogged, which writes its mail line', () => {
    const sends = Array.from(OPERATIONS.matchAll(/deps\.sendMail\(([^;]*?)\)\s*\);/g)).map((match) => match[1]);
    expect(sends.length).toBeGreaterThan(0);
    for (const args of sends) expect(args).toMatch(/, settings$/);
    expect(OPERATIONS.split('deps.sendMail(').length - 1).toBe(sends.length);
    const logged = OPERATIONS.match(
      /await sendLogged\(\s*deps,\s*\{ mail: [^{}]*, locale(?:: noticeLocale)? \},\s*\(\) =>\s*deps\.sendMail\(/g
    );
    expect(logged).toHaveLength(sends.length);
  });

  it('passes the verified caller as the actor, and no body field', () => {
    expect(HANDLER).toMatch(
      /runContestantAdminOperation\(\s*request,\s*actorId,\s*contestantAdminDeps\(admin, project, requestLog\)\s*\)/
    );
    expect(HANDLER).toContain('serveOperation(request, callerUser.id, admin, project, requestLog)');
    expect(`${HANDLER}${OPERATIONS}`).not.toMatch(/\bp_actor:\s*request\./);
    expect(OPERATIONS).toMatch(/p_actor: actorId/);
  });

  it('reads the mask optionally, never through requireEnv', () => {
    expect(`${HANDLER}${DEPS}`).not.toContain("requireEnv('IDENTITY_MATCH_MASK'");
    expect(DEPS).toContain("resolveIdentityMask(Deno.env.get('IDENTITY_MATCH_MASK'))");
  });

  it('reads the assets origin only for the settings of a branded mail, so that a request without one logs nothing about it', () => {
    expect(DEPS.match(/readAssetsOrigin\(/g)).toHaveLength(1);
    expect(DEPS).toMatch(
      /mailSettings: \(projectId, \{ branded \}\) =>\s*fetchMailSettings\(\s*admin,\s*projectId,\s*branded \? readAssetsOrigin\(Deno\.env\.get\('ASSETS_URL'\), 'contestant-admin:'\) : undefined\s*\)/
    );
  });

  it('writes to the console only in the logger, and logs only describeFailure output', () => {
    expect(HANDLER).not.toContain('console.');
    expect(OPERATIONS).not.toContain('console.');
    expect(DEPS).not.toContain('console.');
    expect(DEPS).toMatch(/^export const log = makeLog\('contestant-admin'\);$/m);
    expect(DEPS).toMatch(/^import \{ makeLog \} from '\.\.\/_shared\/failureDetail\.ts';$/m);
    for (const call of HANDLER.matchAll(/\b(?:log|requestLog)\(([^)]*\)?)\)/g)) {
      if (call[1] === CALL_LINE) continue;
      expect(call[1]).toMatch(/^'[^'$]*'(, describeFailure\(error\))?$/);
    }
  });

  it('answers fixed errors only, by their names', () => {
    expect(HANDLER).not.toMatch(/jsonAnswer\(\{ error: [^}]*(message|String\()/);
    for (const call of HANDLER.matchAll(/refuse\(([^)]*)\)/g)) {
      expect(call[1]).toMatch(/^('[a-z-]+'|outcome\.error|error: ContestantAdminError)$/);
    }
  });

  it('asks both deployment checks before the database is asked for a link', () => {
    const order = ['deps.signUpClosed()', 'deps.redirectAdmitted(', "deps.rpc('admin_link_request'"].map((fragment) =>
      at(OPERATIONS, fragment)
    );
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(DEPS).toMatch(/^const signUpClosed = createSignUpCheck\(/m);
    expect(DEPS).toMatch(/^const redirectAdmitted = createRedirectCheck\(/m);
  });

  it('builds every link for the Contestant App', () => {
    expect(OPERATIONS).toContain("app: 'contestant'");
    expect(OPERATIONS).not.toContain("app: 'admin'");
  });
});
