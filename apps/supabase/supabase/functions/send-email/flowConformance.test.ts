/**
 * Source-level conformance gate over `send-email`'s authority decision: of the modules that read the caller's claims, the one whose failure is an outage.
 *
 * THIS MODULE IS EASY TO MISS AMONG THE CLAIM READERS, which are four frontend modules and this one. It is NOT a display read: it gates BULK SEND, so a reader left on a retired claim key (`payload.user_roles || []`) evaluates to the empty list and every administrator loses bulk send — a silent authorisation outage. That is why the set of claim readers is derived from the tree rather than taken from any document.
 *
 * In the shape of `identity-callback/envReadSites.test.ts`: `index.ts` imports `nodemailer` through an `npm:` specifier, and its clients from `_shared/clients.ts`, which imports `@supabase/supabase-js` the same way; only Deno resolves them, so it cannot be imported by vitest, and the properties are asserted against the module's SOURCE TEXT.
 *
 * THE PERMISSION VOCABULARY IS DERIVED, NEVER TRANSCRIBED. It is read out of the declarative enum source at `schema/000-enums.sql`, and its size is pinned at 23.
 *
 * WHAT THAT PIN ACTUALLY GUARDS. An empty vocabulary does NOT make every membership check pass; the OPPOSITE happens: with `PERMISSIONS === []`, `expect(outside).toEqual([])` fails (every named literal becomes "outside") and `expect(PERMISSIONS).toContain('project.edit_entities')` fails too. An empty derivation reddens loudly on its own. What the pin guards is a PARTIAL derivation — a regex that still matches but stops short, so a legitimate literal reads as a non-member and the file reports a confusing "permission outside the enum" rather than the parse failure that caused it. The pin turns that into one named red at the source.
 *
 * AND THE PIN RUNS BEFORE THEM. A peer `it` block would run alongside the assertions it claims to precede rather than as a precondition of them. The `beforeAll` below throws, which aborts the whole describe, so every membership assertion in this file runs only on a vocabulary that parsed.
 *
 * THE GATE'S ANSWER IS ASSERTED AS USED, NOT ONLY AS PRESENT. Asserting presence alone stays green with the refusal condition replaced by a constant false. Three assertions bind the use — the gate is the shared module's and not a local shadow, the refusal is conditioned on the gate's answer and precedes the service-role client, and bulk send is bound to the configured project with recipients resolved only there — and each one reddens when its property is broken.
 */

import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const INDEX_SOURCE = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');
const BULK_SOURCE = readFileSync(new URL('./bulkSend.ts', import.meta.url), 'utf8');
const TEMPLATE_SOURCE = readFileSync(new URL('../_shared/templateVars.ts', import.meta.url), 'utf8');
const ENUM_SOURCE = readFileSync(new URL('../../schema/000-enums.sql', import.meta.url), 'utf8');

/** The 23 permission verbs, derived from the declarative enum declaration at run time. */
function derivePermissionVocabulary(sql: string): Array<string> {
  const block = sql.match(/CREATE TYPE public\.grant_permission AS ENUM\s*\(([\s\S]*?)\);/);
  if (!block) return [];
  return Array.from(block[1].matchAll(/'([^']+)'/g)).map((m) => m[1]);
}

const PERMISSIONS = derivePermissionVocabulary(ENUM_SOURCE);

/** The shape of a permission literal wherever one appears in TypeScript source. */
const PERMISSION_SHAPED = /\b(?:feedback|account|project|entity|nomination)\.[a-z0-9_]+\b/g;

/**
 * `index.ts` with its comments removed, for the assertions that must measure CODE.
 *
 * `PERMISSION_SHAPED` applied to the raw file text matches PROSE as readily as source. Of the two `project.edit_entities` occurrences in `send-email/index.ts`, the first is in the comment block above the gate and only the second is executable, so on the raw text `names the permission bulk send asks for` would be satisfied by that comment alone — a module that had dropped the permission from its code entirely would still pass it.
 *
 * The NEGATIVE check (`names no permission literal outside the derived enum`) keeps reading the raw text on purpose: a permission named only in prose, and not a member of the 23, is a documentation defect this file should still catch.
 */
const CODE_ONLY = INDEX_SOURCE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/** `bulkSend.ts` with its comments removed. */
const BULK_CODE = BULK_SOURCE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/** The arguments of the one `call` line: bulk or dry-run and the answered status, and nothing else. */
const CALL_LINE =
  "'call', { event: 'call', operation: dry_run === true ? 'dry-run' : 'bulk', status: response.status }";

const RETIRED_CLAIM_KEYS = ['user_roles', 'user_role_type', 'role_scope_type'] as const;

describe('send-email flow conformance', () => {
  // THE PRECONDITION, ENFORCED AS ONE. Throwing here aborts the describe, so no membership assertion below can run against a vocabulary that failed to parse -- which is what the title's "before any membership assertion uses it" claims and what a peer `it` guard could not deliver.
  beforeAll(() => {
    if (PERMISSIONS.length !== 23) {
      throw new Error(
        `derivePermissionVocabulary parsed ${PERMISSIONS.length} members out of schema/000-enums.sql, expected 23 -- every membership assertion below would measure a vocabulary that is not the enum's`
      );
    }
  });

  it('derived a 23-member permission vocabulary before any membership assertion uses it', () => {
    expect(PERMISSIONS.length).toBe(23);
  });

  it('read a non-empty index.ts, and it is the module under test', () => {
    expect(INDEX_SOURCE.length).toBeGreaterThan(1000);
    expect(INDEX_SOURCE).toContain('nodemailer');
  });

  it('names at least one permission literal IN CODE, so the membership assertion below is not vacuous', () => {
    // Measured over `CODE_ONLY` rather than the raw text: the first of this module's two `project.edit_entities` occurrences is prose in the comment above the gate, so the raw form is satisfiable by a comment.
    const named = Array.from(CODE_ONLY.matchAll(PERMISSION_SHAPED)).map((m) => m[0]);
    expect(named.length).toBeGreaterThan(0);
    expect(named).toContain('project.edit_entities');
  });

  it('names no permission literal outside the derived enum', () => {
    const named = Array.from(INDEX_SOURCE.matchAll(PERMISSION_SHAPED)).map((m) => m[0]);
    const outside = named.filter((n) => !PERMISSIONS.includes(n));
    expect(outside).toEqual([]);
  });

  it('names the permission bulk send asks for, and it is a member of the ratified 23 (D-30, operator S-3 NOTE)', () => {
    // IN CODE. The raw-text form of the first assertion would be satisfied by the comment above the gate in `index.ts` alone.
    expect(CODE_ONLY).toContain('project.edit_entities');
    expect(PERMISSIONS).toContain('project.edit_entities');
  });

  it.each(RETIRED_CLAIM_KEYS)('reads no retired claim key: %s', (key) => {
    // THE KEY, NOT ONE ACCESS FORM OF IT. Assertions such as `not.toContain('payload.' + key)` and `not.toContain("['" + key + "']")` could only redden if a future edit reintroduced that exact variable NAME as well as that exact access form, and the token `payload` does not occur anywhere in this module -- the gate reads no claim at all -- so `const claims = decodeTokenPayload(jwt); claims.user_roles` would slip through them untouched. Since the module contains none of the three key names in any form, binding the bare name costs nothing and is the assertion the test's own title makes.
    expect(INDEX_SOURCE).not.toContain(key);
  });

  it('asks the database for the authority decision rather than re-deriving it (SPEC section 9, 162-REVIEW WR-09)', () => {
    // The decision is one `user_can` call through the caller's own client, on the project the request names. A gate that reads `payload.grants` and matches (scope, role) pairs in TypeScript is the shape refused here: its account arm admits an account admin of ANY account, because which account owns a project is a reach rule only the database holds.
    //
    // AND THE GATE'S ANSWER IS THE SOLE INPUT TO THE REFUSAL. Asserting the call TEXT is present, and locating the assignment by its `const mayBulkSend = await callerMayOnProject(callerClient` PREFIX, constrains nothing about what else contributes to `mayBulkSend`: `const mayBulkSend = (await callerMayOnProject(...)) || body.debugBypass === true` satisfies both (`await X || Y` parses as `(await X) || Y`, so the prefix still matches), names no retired pattern, and leaves this file green while any authenticated caller posting `{"debugBypass": true}` bulk-sends. The WHOLE assignment statement is therefore bound, terminator included, and the number of assignments to the gate variable is pinned at one so a later re-assignment cannot widen it either.
    expect(INDEX_SOURCE).toContain("callerMayOnProject(callerClient, project_id, 'project.edit_entities')");
    expect(INDEX_SOURCE).toMatch(
      /\n\s*const mayBulkSend = await callerMayOnProject\(callerClient, project_id, 'project\.edit_entities'\);\n/
    );
    expect(INDEX_SOURCE.split(/\bmayBulkSend\s*=/).length - 1).toBe(1);
    expect(INDEX_SOURCE).not.toContain('payload.grants');
    expect(INDEX_SOURCE).not.toMatch(/g\.scope\s*===/);
    expect(INDEX_SOURCE).not.toMatch(/g\.role\s*===/);
  });

  it('takes its gate from the callerAuthority module and declares none of its own', () => {
    // Guards a LOCAL SHADOW of the helper: a same-named function declared in index.ts would satisfy every call-shape assertion here while answering whatever it likes.
    expect(INDEX_SOURCE).toContain("import { callerMayOnProject } from '../_shared/callerAuthority.ts';");
    expect(INDEX_SOURCE).not.toMatch(/\bfunction\s*\*?\s*callerMayOnProject\b/);
    expect(INDEX_SOURCE).not.toMatch(/\b(?:const|let|var)\s+callerMayOnProject\b/);
  });

  it('refuses on the answer of the gate, with a 403 it RETURNS, before the service-role client exists', () => {
    // The gate's answer must end the request: the refusal is matched as one contiguous block whose answer is `return`ed, so a refusal that is built but not returned, or a condition replaced by a constant, reddens this test. The service-role client must come after the block ends.
    const refusal = INDEX_SOURCE.match(/if \(!mayBulkSend\) \{\s*return jsonAnswer\(([\s\S]*?)\);\s*\}/);
    expect(refusal).not.toBeNull();
    expect(refusal![1]).toMatch(/, 403$/);
    expect(refusal![1]).toContain('Forbidden: caller may not send bulk email for this project');
    const gateAt = INDEX_SOURCE.indexOf('const mayBulkSend = await callerMayOnProject(callerClient');
    expect(gateAt).toBeGreaterThan(-1);
    expect(refusal!.index!).toBeGreaterThan(gateAt);
    const adminAt = INDEX_SOURCE.indexOf('secretClient(');
    expect(adminAt).toBeGreaterThan(refusal!.index! + refusal![0].length);
  });

  it('binds bulk send to the served project after the gate, and resolves recipients only in that project', () => {
    // Guards a REQUEST-CHOSEN project: a caller who passes the gate for one project could otherwise resolve another project's recipients through the service-role client.
    const gateRefusalAt = CODE_ONLY.indexOf('Forbidden: caller may not send bulk email for this project');
    const adminAt = CODE_ONLY.indexOf('const supabaseAdmin = secretClient();', gateRefusalAt);
    const decidedAt = CODE_ONLY.indexOf('servedProject(project_id, supabaseAdmin)', adminAt);
    const refusedAt = CODE_ONLY.indexOf(
      "if (!served.served) return jsonAnswer({ error: 'Invalid project_id' }, 400);",
      decidedAt
    );
    const fromAt = CODE_ONLY.indexOf("jsonAnswer({ error: 'Invalid from' }, 400)", refusedAt);
    const resolveAt = CODE_ONLY.indexOf("rpc('resolve_email_variables'", fromAt);
    expect(gateRefusalAt).toBeGreaterThan(-1);
    expect(adminAt).toBeGreaterThan(gateRefusalAt);
    expect(decidedAt).toBeGreaterThan(adminAt);
    expect(refusedAt).toBeGreaterThan(decidedAt);
    expect(fromAt).toBeGreaterThan(refusedAt);
    expect(resolveAt).toBeGreaterThan(fromAt);
    expect(CODE_ONLY).toContain('p_project_id: projectId,');
    expect(CODE_ONLY).not.toContain('p_project_id: project_id');
    expect(CODE_ONLY).toMatch(/^import \{ servedProject \} from '\.\.\/_shared\/servedProjectEnv\.ts';$/m);
    expect(CODE_ONLY).not.toMatch(/PUBLIC_PROJECT_ID|'SITE_URL'|'ADMIN_ORIGIN'|requireEnv/);
  });

  it('answers a served-project decision that throws with the fixed internal error and a line holding only the failure', () => {
    const decision = CODE_ONLY.slice(CODE_ONLY.indexOf('servedProject(project_id, supabaseAdmin)'));
    const catchArm = decision.slice(decision.indexOf('} catch (error) {'), decision.indexOf('if (!served.served)'));
    expect(catchArm).toContain("log('the served project could not be decided; nothing sent', describeFailure(error));");
    expect(catchArm).toContain("return jsonAnswer({ error: 'Internal server error' }, 500);");
  });

  it('accepts a caller sender that is the configured one as written or its bare address, and refuses any other', () => {
    expect(CODE_ONLY).toMatch(/const accepted = \[sender, bareAddress\(sender\)\]/);
    expect(CODE_ONLY).toMatch(/!accepted\.includes\(from\.trim\(\)\.toLowerCase\(\)\)/);
  });

  it('sends as the served project: its settings read once for the served project, the identity composed on the configured sender', () => {
    expect(CODE_ONLY).toContain('mailSettings: () => fetchMailSettings(supabaseAdmin, projectId),');
    expect(CODE_ONLY).toContain('smtpFrom: configuredSender(smtp),');
    expect(CODE_ONLY).toContain('defaultReplyTo: defaultReplyTo(),');
    expect(BULK_CODE).toMatch(/mailIdentity\(\{\s*smtpFrom: deps\.smtpFrom,/);
    expect(BULK_CODE).toContain('mailSettingsOrEmpty(deps, () => deps.mailSettings())');
  });

  it('binds its logger to the served project right after the decision, and writes no line after it through the unbound one', () => {
    expect(CODE_ONLY).toMatch(/^const log = makeLog\('send-email'\);$/m);
    const bind = 'const requestLog = bindLog(log, { project: served.projectId });';
    expect(CODE_ONLY.split(bind).length - 1).toBe(1);
    const boundAt = CODE_ONLY.indexOf(bind);
    expect(boundAt).toBeGreaterThan(
      CODE_ONLY.indexOf("if (!served.served) return jsonAnswer({ error: 'Invalid project_id' }, 400);")
    );
    const afterBind = CODE_ONLY.slice(boundAt, CODE_ONLY.indexOf('} catch (err) {', boundAt));
    expect(afterBind).not.toMatch(/(?<![\w.])log\(/);
    const served = CODE_ONLY.slice(CODE_ONLY.indexOf('async function sendForProject('));
    expect(served).not.toMatch(/(?<![\w.])log\(/);
    expect(CODE_ONLY).toContain('log: requestLog');
  });

  it('writes one call line per served request, with bulk or dry-run and the answered status, and logs no value', () => {
    const line = `requestLog(${CALL_LINE});`;
    expect(CODE_ONLY.split(line).length - 1).toBe(1);
    expect(CODE_ONLY.indexOf(line)).toBeGreaterThan(CODE_ONLY.indexOf('const response = await sendForProject('));
    expect(CODE_ONLY).not.toContain('console.');
    expect(BULK_CODE).not.toContain('console.');
    for (const call of CODE_ONLY.matchAll(/(?<![\w.])(?:log|requestLog)\((.*)\);$/gm)) {
      if (call[1] === CALL_LINE) continue;
      expect(call[1]).toMatch(/^'[^'$]*', describeFailure\((error|err|rpcError)\)$/);
    }
  });

  it('logs a failure to resolve the variables and answers it without the database’s message', () => {
    expect(CODE_ONLY).toMatch(
      /if \(rpcError\) \{\s*requestLog\('the template variables could not be resolved', describeFailure\(rpcError\)\);\s*return jsonAnswer\(\{ error: 'Failed to resolve template variables' \}, 500\);/
    );
    expect(CODE_ONLY).not.toContain('rpcError.message');
  });

  it('renders each recipient in one language or not at all, and answers a dry run from the same batch it would send', () => {
    expect(CODE_ONLY).toContain('...(mail ?? { error: INCOMPLETE_MAIL_ERROR })');
    expect(CODE_ONLY).toContain('results: dryRunResults(renderedEmails)');
    expect(CODE_ONLY).toContain('await sendBulk(renderedEmails, {');
  });

  it('asks the gate through the CALLER client, before the service-role client exists', () => {
    expect(INDEX_SOURCE).not.toMatch(/callerMayOnProject\(\s*supabaseAdmin/);
    const gateAt = INDEX_SOURCE.indexOf('callerMayOnProject(callerClient');
    const adminAt = INDEX_SOURCE.indexOf('secretClient(');
    expect(gateAt).toBeGreaterThan(-1);
    expect(adminAt).toBeGreaterThan(gateAt);
  });

  it('takes its clients from the shared client factory: the caller client the publishable key with the caller’s own Authorization, the admin client the secret key', () => {
    expect(INDEX_SOURCE).toMatch(/import \{[^}]*\bpublishableClient\b[^}]*\} from '\.\.\/_shared\/clients\.ts';/);
    expect(INDEX_SOURCE).toMatch(/import \{[^}]*\bsecretClient\b[^}]*\} from '\.\.\/_shared\/clients\.ts';/);
    expect(INDEX_SOURCE).not.toMatch(/\b(createClient|publishableKey|secretKey)\(/);
    expect(INDEX_SOURCE).not.toMatch(/Deno\.env\.get\('SUPABASE_[A-Z_]*'\)/);
    expect(INDEX_SOURCE.split('secretClient(').length - 1).toBe(1);
    expect(INDEX_SOURCE).toMatch(
      /\bcallerClient\s*=\s*publishableClient\(\s*\{\s*global:\s*\{\s*headers:\s*\{\s*Authorization:\s*authHeader\s*\}\s*\}/
    );
    expect(INDEX_SOURCE).toMatch(/\bsupabaseAdmin\s*=\s*secretClient\(\s*\)/);
  });

  it('sends the HTML part with escaped variables and never as a caller-chosen sender (162-REVIEW WR-02)', () => {
    expect(TEMPLATE_SOURCE).toContain('html: renderTemplateHtml(body, vars)');
    expect(CODE_ONLY).toContain('renderInOneLanguage({');
    expect(INDEX_SOURCE).toContain("jsonAnswer({ error: 'Invalid from' }, 400)");
    // THE SENDER ACTUALLY USED, POSITIVELY: the envelope sender is the identity composed on the configured sender at the one send site.
    // It sits inside `sendLogged`, which writes the mail's one line.
    expect(BULK_CODE).toMatch(
      /await sendLogged\(deps, \{ mail: 'bulk', locale: mail\.locale \}, \(\) =>\s*deps\.transport\.sendMail\(composeMessage\(\{ \.\.\.mail, html, to: mail\.email \}, identity\)\)\s*\);/
    );
    expect(BULK_CODE.split('.sendMail(').length - 1).toBe(1);
    // No `from:` in executable code of either module, so a caller-chosen sender added beside the identity reddens.
    expect(BULK_CODE.split(/\bfrom:\s/).length - 1).toBe(0);
    expect(CODE_ONLY.split(/\bfrom:\s/).length - 1).toBe(0);
    expect(`${CODE_ONLY}${BULK_CODE}`).not.toMatch(/from:\s*(?:from\b|body\.|req\b|[a-zA-Z_$][\w$]*\s*(?:\?\?|\|\|))/);
  });

  it('writes no grant at all — it is an authorisation gate, not an identity entry point', () => {
    expect(INDEX_SOURCE).not.toContain('writeEntityGrant');
    expect(INDEX_SOURCE).not.toContain(".from('grants')");
  });
});
