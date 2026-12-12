/**
 * Source-level conformance of contestant-admin's gate: the order of the checks before the service-role client, the permission asked, the actor passed on, the optional mask, and the one logger.
 *
 * `index.ts` and `deps.ts` import, through the shared clients and mailer, npm packages by `npm:` specifiers, which only Deno resolves, so vitest cannot import them and the properties are asserted against their source text, with comments removed.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONTESTANT_ADMIN_OPERATIONS } from './contract.ts';

/** A module's source with its comments removed, so an assertion measures code and not prose. */
function codeOf(file: string): string {
  return readFileSync(new URL(file, import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

const INDEX = codeOf('./index.ts');
const DEPS = codeOf('./deps.ts');
const OPERATIONS = codeOf('./operations.ts');

/** The position of the first occurrence of a fragment, failing when it is absent. */
function at(source: string, fragment: string): number {
  const index = source.indexOf(fragment);
  expect(index, `${fragment} is in the source`).toBeGreaterThanOrEqual(0);
  return index;
}

describe('contestant-admin flow conformance', () => {
  it('reads the handler, and it serves requests', () => {
    expect(INDEX).toContain('Deno.serve(handleRequest)');
  });

  it('parses the body, then verifies the caller, asks its authority, checks the project, and only then makes the service-role client', () => {
    const order = [
      "req.method === 'OPTIONS'",
      "req.method !== 'POST'",
      'req.json()',
      'parseContestantAdminRequest(',
      "req.headers.get('Authorization')",
      'callerClient.auth.getUser()',
      'callerMayOnProject(',
      'isDeploymentProject(',
      'secretClient()',
      'runContestantAdminOperation('
    ].map((fragment) => at(INDEX, fragment));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('makes the caller client with the publishable key and the caller token, and asks project.edit_entities through it', () => {
    expect(INDEX).toMatch(/import \{[^}]*\bpublishableClient\b[^}]*\} from '\.\.\/_shared\/clients\.ts';/);
    expect(INDEX).toMatch(/publishableClient\(\{\s*global: \{ headers: \{ Authorization: authorization \} \}/);
    expect(INDEX).toContain("callerMayOnProject(callerClient, request.projectId, 'project.edit_entities')");
    expect(INDEX).toMatch(/if \(!\(await callerMayOnProject\([^)]*\)\)\)\s*return refuse\('forbidden'\)/);
    expect(INDEX).toMatch(/if \(userError \|\| !callerUser\) return refuse\('unauthenticated'\)/);
  });

  it('makes the service-role client once, in the handler, after the gate', () => {
    expect(INDEX.match(/secretClient\(\)/g)).toHaveLength(1);
    for (const source of [DEPS, OPERATIONS]) {
      expect(source).not.toContain('secretClient(');
      expect(source).not.toContain('secretKey(');
      expect(source).not.toContain('createClient(');
    }
    expect(INDEX).not.toContain('createClient(');
  });

  it('passes the verified caller as the actor, and no body field', () => {
    expect(INDEX).toContain('runContestantAdminOperation(request, callerUser.id, contestantAdminDeps(admin))');
    expect(`${INDEX}${OPERATIONS}`).not.toMatch(/\bp_actor:\s*request\./);
    expect(OPERATIONS).toMatch(/p_actor: actorId/);
  });

  it('reads the mask optionally, never through requireEnv', () => {
    expect(`${INDEX}${DEPS}`).not.toContain("requireEnv('IDENTITY_MATCH_MASK'");
    expect(DEPS).toContain("resolveIdentityMask(Deno.env.get('IDENTITY_MATCH_MASK'))");
  });

  it('writes to the console only in the logger, and logs only describeFailure output', () => {
    expect(INDEX).not.toContain('console.');
    expect(OPERATIONS).not.toContain('console.');
    expect(DEPS).not.toContain('console.');
    expect(DEPS).toMatch(/^export const log = makeLog\('contestant-admin:'\);$/m);
    expect(DEPS).toMatch(/^import \{ makeLog \} from '\.\.\/_shared\/failureDetail\.ts';$/m);
    for (const call of INDEX.matchAll(/\blog\(([^)]*\)?)\)/g)) {
      expect(call[1]).toMatch(/^'[^'$]*'(, describeFailure\(error\))?$/);
    }
  });

  it('answers fixed errors only, by their names', () => {
    expect(INDEX).not.toMatch(/jsonAnswer\(\{ error: [^}]*(message|String\()/);
    for (const call of INDEX.matchAll(/refuse\(([^)]*)\)/g)) {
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

  it("names every operation of the contract, and how many, in the handler's header", () => {
    const header = readFileSync(new URL('./index.ts', import.meta.url), 'utf8').match(/^\/\*\*[\s\S]*?\*\//)?.[0] ?? '';
    const count = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][
      CONTESTANT_ADMIN_OPERATIONS.length - 1
    ];
    expect(header).toContain(`one of the ${count} operations of \`contract.ts\``);
    for (const operation of CONTESTANT_ADMIN_OPERATIONS) expect(header).toContain(`\`${operation}\``);
  });
});
