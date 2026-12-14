/**
 * The accounts and codes of the manual walk of the candidate flow, on a local stack, and their removal.
 *
 * Run from the repository root:
 *   yarn tsx tests/scripts/manual-walk-setup.ts               # prepare (removes everything of an earlier preparation first)
 *   yarn tsx tests/scripts/manual-walk-setup.ts --teardown    # remove everything, print counts
 *   yarn tsx tests/scripts/manual-walk-setup.ts --check       # exit 1 when anything of the walk remains
 *   ... --project <uuid>                                       # another project than the suite's, which must exist
 *
 * It works in the project the E2E suite seeds (`E2E_PROJECT_ID` of the root `.env`, the committed default when unset) and refuses any other unless `--project` names one that exists. It refuses the default project and a Supabase URL that is not local. The project must hold the `e2e/base` dataset ({@link SEED_COMMAND}) and its database the link-request completion witness ({@link WITNESS_COMMAND}).
 *
 * Preparing makes, under the address prefix {@link WALK_PREFIX}:
 *   1. two open registration codes, each for a seeded candidate nobody has registered, one for the Finnish pass and one for the English;
 *   2. an email invitation for a third such candidate, whose sign-in mail is sent at once, with the address's one-mail-a-minute slot given back so the walk can ask again straight away;
 *   3. a user with no password and no grant, who meets the set-password view: a project-scope invitation, a sign-in mail through `account-access`, then the invitation withdrawn;
 *   4. the editor of a fourth such candidate, with no password and the terms of use accepted, who sets a password through the reset path during the walk.
 *
 * Every mail is read in Mailpit. The script prints addresses, the codes the walk types and where each mail is; never a mailed URL, a session or a password, and it sets no password.
 *
 * Removing undoes all of it: the users under the prefix with their grants and invitations, every other editor grant and every invitation on the four candidates, their nominations and contestant requests, and the four candidates' own columns back to the dataset's empty, unconfirmed state.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// The admin client reads the Supabase URL and key when its module loads, so the environment comes first.
process.loadEnvFile(path.join(REPO_ROOT, '.env'));

const { SupabaseAdminClient, resolveE2eProjectId, TEST_PROJECT_ID } =
  await import('../tests/utils/supabaseAdminClient');
const { requestLink } = await import('../tests/utils/accountAccessClient');
const { INVITATION_ADDRESS_PREFIXES } = await import('../tests/utils/invitationConstants');
const { supabaseUrl } = await import('../tests/utils/supabaseUrl');

/** The local-part prefix of every address the walk uses. */
const WALK_PREFIX = 'manual-walk-';

/** The domain of the walk's addresses; the local stack delivers every address to Mailpit. */
const WALK_DOMAIN = 'test.openvaa.local';

/** Mailpit's web interface. */
const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324';

/** The command that seeds the dataset the walk registers candidates of, into the suite's project. */
const SEED_COMMAND = `yarn db:seed --template e2e/base --project-id ${resolveE2eProjectId()}`;

/** The command that installs the link-request completion witness, which no migration creates and a reset removes. */
const WITNESS_COMMAND =
  'psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 -f apps/supabase/supabase/tests/fixtures/invitation-link-witness.psql';

/** The walk's fixed addresses. */
const ADDRESS = Object.freeze({
  codeFi: `${WALK_PREFIX}code-fi@${WALK_DOMAIN}`,
  codeEn: `${WALK_PREFIX}code-en@${WALK_DOMAIN}`,
  invited: `${WALK_PREFIX}invited@${WALK_DOMAIN}`,
  passwordless: `${WALK_PREFIX}passwordless@${WALK_DOMAIN}`,
  candidate: `${WALK_PREFIX}candidate@${WALK_DOMAIN}`
});

/**
 * The `e2e/base` candidates the walk registers, each seeded unconfirmed with both names and no nomination, answer or editor. They are reserved for specs of the suite, which the walk never runs beside; the teardown gives them back in the state the dataset seeds.
 */
const CANDIDATE = Object.freeze({
  codeFi: 'test-e2e-base-ca-registration',
  codeEn: 'test-e2e-base-ca-recovery',
  invited: 'test-e2e-base-ca-invitation',
  candidate: 'test-e2e-base-ca-scan-used'
});

const WALK_CANDIDATES: ReadonlyArray<string> = Object.values(CANDIDATE);

type Mode = 'prepare' | 'teardown' | 'check';

/** What the command line asks for. */
function parseArguments(argv: ReadonlyArray<string>): { mode: Mode; project?: string } {
  let mode: Mode = 'prepare';
  let project: string | undefined;
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];
    if (argument === '--teardown') mode = 'teardown';
    else if (argument === '--check') mode = 'check';
    else if (argument === '--project') project = argv[++index]?.trim().toLowerCase();
    else throw new Error(`unknown argument '${argument}'; expected --teardown, --check or --project <uuid>`);
  }
  if (argv.includes('--project') && !project) throw new Error('--project needs a uuid');
  return { mode, project };
}

/** Write one line to standard output. */
function say(line = ''): void {
  process.stdout.write(`${line}\n`);
}

/** The service-role client of the walk: the suite's admin client plus the few reads and writes only the walk needs. */
class WalkAdminClient extends SupabaseAdminClient {
  /** The project the client works in. */
  get project(): string {
    return this.projectId;
  }

  /** Whether a project row with this id exists. */
  async projectExists(): Promise<boolean> {
    const { data, error } = await this.client.from('projects').select('id').eq('id', this.projectId);
    if (error) throw new Error(`reading the project failed: ${error.message}`);
    return (data ?? []).length === 1;
  }

  /** The ids of the walk's candidates, by external id. Throws naming the dataset run when one is missing. */
  async walkCandidateIds(): Promise<Map<string, string>> {
    const { data, error } = await this.client
      .from('candidates')
      .select('id, external_id')
      .eq('project_id', this.projectId)
      .in('external_id', [...WALK_CANDIDATES]);
    if (error) throw new Error(`reading the candidates failed: ${error.message}`);
    const ids = new Map((data ?? []).map((row) => [String(row.external_id), String(row.id)]));
    const missing = WALK_CANDIDATES.filter((externalId) => !ids.has(externalId));
    if (missing.length > 0) {
      throw new Error(`the project holds no candidate ${missing.join(', ')}: seed it first with ${SEED_COMMAND}`);
    }
    return ids;
  }

  /** Create a user with a confirmed address and no password. */
  async createUserWithoutPassword(email: string): Promise<void> {
    const { error } = await this.client.auth.admin.createUser({ email, email_confirm: true });
    if (error) throw new Error(`creating the user ${email} failed: ${error.message}`);
  }

  /** Delete the rows of a table in this project whose column holds one of the ids, and return how many went. */
  async deleteWhereIn(table: string, column: string, ids: ReadonlyArray<string>): Promise<number> {
    if (ids.length === 0) return 0;
    const { data, error } = await this.client
      .from(table)
      .delete()
      .eq('project_id', this.projectId)
      .in(column, [...ids])
      .select('id');
    if (error) throw new Error(`deleting from ${table} failed: ${error.message}`);
    return (data ?? []).length;
  }

  /** Count the rows of a table in this project whose column holds one of the ids. */
  async countWhereIn(table: string, column: string, ids: ReadonlyArray<string>): Promise<number> {
    if (ids.length === 0) return 0;
    const { count, error } = await this.client
      .from(table)
      .select('id', { count: 'exact', head: true })
      .eq('project_id', this.projectId)
      .in(column, [...ids]);
    if (error) throw new Error(`counting in ${table} failed: ${error.message}`);
    return count ?? 0;
  }

  /** Delete every editor grant on the candidates, whoever holds it, and return how many went. */
  async deleteEditorGrantsOn(candidateIds: ReadonlyArray<string>): Promise<number> {
    const { data, error } = await this.client
      .from('grants')
      .delete()
      .eq('scope', 'entity')
      .eq('target_type', 'candidate')
      .in('target_id', [...candidateIds])
      .select('id');
    if (error) throw new Error(`deleting the editor grants failed: ${error.message}`);
    return (data ?? []).length;
  }

  /** How many grants name one of the candidates. */
  async countGrantsOn(candidateIds: ReadonlyArray<string>): Promise<number> {
    const { count, error } = await this.client
      .from('grants')
      .select('id', { count: 'exact', head: true })
      .eq('scope', 'entity')
      .eq('target_type', 'candidate')
      .in('target_id', [...candidateIds]);
    if (error) throw new Error(`counting the grants failed: ${error.message}`);
    return count ?? 0;
  }

  /** Put the candidates' own columns back as the dataset seeds them: unconfirmed, no answer, image or description. */
  async restoreCandidates(candidateIds: ReadonlyArray<string>): Promise<number> {
    const { data, error } = await this.client
      .from('candidates')
      .update({ confirmed: false, answers: {}, image: null, info: null, short_name: null })
      .eq('project_id', this.projectId)
      .in('id', [...candidateIds])
      .select('id');
    if (error) throw new Error(`restoring the candidates failed: ${error.message}`);
    return (data ?? []).length;
  }

  /** How many of the candidates are not as the dataset seeds them. */
  async countAlteredCandidates(candidateIds: ReadonlyArray<string>): Promise<number> {
    const { data, error } = await this.client
      .from('candidates')
      .select('confirmed, answers, image, info, short_name')
      .eq('project_id', this.projectId)
      .in('id', [...candidateIds]);
    if (error) throw new Error(`reading the candidates failed: ${error.message}`);
    return (data ?? []).filter(
      (row) =>
        row.confirmed !== false ||
        Object.keys((row.answers as Record<string, unknown> | null) ?? {}).length > 0 ||
        row.image !== null ||
        row.info !== null ||
        row.short_name !== null
    ).length;
  }

  /** The invitations of this project addressed to an address under the walk's prefix. */
  async invitationAddressesUnderPrefix(): Promise<Array<string>> {
    const found = await this.findData('invitations', { email: { $like: `${WALK_PREFIX}%` } });
    if (found.type !== 'success') throw new Error(`reading the invitations failed: ${found.cause}`);
    return (found.data ?? []).map((row) => String(row.email));
  }
}

/** Refuse a prefix that a spec's cleanup would also reach, or that would reach a spec's addresses. */
function assertPrefixIsOwn(): void {
  const clash = INVITATION_ADDRESS_PREFIXES.find(
    (prefix) => prefix.startsWith(WALK_PREFIX) || WALK_PREFIX.startsWith(prefix)
  );
  if (clash) throw new Error(`the walk's prefix '${WALK_PREFIX}' overlaps the suite's prefix '${clash}'`);
}

/** Refuse a Supabase URL that is not on this machine. */
function assertLocalStack(): void {
  const host = new URL(supabaseUrl()).hostname;
  if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)) {
    throw new Error(`SUPABASE_URL points at ${host}; the walk's accounts are made on a local stack only`);
  }
}

/** The client for the project the walk may work in, or an error saying why not. */
async function walkClient(requested: string | undefined): Promise<WalkAdminClient> {
  assertLocalStack();
  assertPrefixIsOwn();
  const suiteProject = resolveE2eProjectId();
  const project = requested ?? suiteProject;
  if (project === TEST_PROJECT_ID) throw new Error(`refusing the default project ${TEST_PROJECT_ID}`);
  const client = new WalkAdminClient(undefined, undefined, project);
  if (!(await client.projectExists())) {
    throw new Error(
      project === suiteProject
        ? `the suite's project ${project} does not exist: seed it first with ${SEED_COMMAND}`
        : `no project ${project} exists; --project must name an existing project`
    );
  }
  return client;
}

/** Ask for a sign-in mail and wait until the function has handed it over. */
async function mailSignInLink(client: WalkAdminClient, email: string): Promise<void> {
  const witness = await client.openLinkWitness();
  const answer = await requestLink({ projectId: client.project, email, witness });
  if (answer.status !== 200) throw new Error(`the request for ${email} was answered with ${answer.status}`);
  if ((await client.awaitLinkWitness(witness)) !== 'sent') {
    throw new Error(`no sign-in mail was handed over for ${email}`);
  }
}

/** Remove everything of the walk and return what was removed. */
async function teardown(client: WalkAdminClient): Promise<Record<string, number>> {
  const candidateIds = [...(await client.walkCandidateIds()).values()];
  const users = await client.removeUsersByEmailPrefix(WALK_PREFIX);
  const otherEditorGrants = await client.deleteEditorGrantsOn(candidateIds);
  const invitations = await client.removeInvitations({
    emails: [...(await client.invitationAddressesUnderPrefix()), ...Object.values(ADDRESS)],
    targetIds: candidateIds
  });
  const requests = await client.deleteWhereIn('contestant_requests', 'candidate_id', candidateIds);
  const nominations = await client.deleteWhereIn('nominations', 'candidate_id', candidateIds);
  const candidates = await client.restoreCandidates(candidateIds);
  for (const email of Object.values(ADDRESS)) await client.releaseLinkSlot(email);
  return { users, otherEditorGrants, invitations, requests, nominations, candidatesRestored: candidates };
}

/** What of the walk remains, by kind; all zero when nothing does. */
async function leftovers(client: WalkAdminClient): Promise<Record<string, number>> {
  const candidateIds = [...(await client.walkCandidateIds()).values()];
  return {
    users: await client.countUsersByEmailPrefix(WALK_PREFIX),
    invitationsUnderPrefix: (await client.invitationAddressesUnderPrefix()).length,
    invitationsOnCandidates: await client.countWhereIn('invitations', 'target_id', candidateIds),
    grantsOnCandidates: await client.countGrantsOn(candidateIds),
    nominations: await client.countWhereIn('nominations', 'candidate_id', candidateIds),
    requests: await client.countWhereIn('contestant_requests', 'candidate_id', candidateIds),
    alteredCandidates: await client.countAlteredCandidates(candidateIds)
  };
}

/** Make the walk's accounts and codes, and print where each is. */
async function prepare(client: WalkAdminClient): Promise<void> {
  try {
    await client.openLinkWitness();
  } catch {
    throw new Error(
      `the link-request witness is not installed in this database: install it with ${WITNESS_COMMAND} and run this script again`
    );
  }
  const removed = await teardown(client);
  say(`Removed first: ${formatCounts(removed)}`);

  const [codeFi, codeEn] = await client.createInvitations(
    [
      { target_type: 'candidate', external_id: CANDIDATE.codeFi },
      { target_type: 'candidate', external_id: CANDIDATE.codeEn }
    ],
    { confirmEntity: true }
  );
  if (!codeFi?.code || !codeEn?.code) throw new Error('a code invitation was made without a code');

  await client.inviteByEmail({
    entityType: 'candidate',
    externalId: CANDIDATE.invited,
    email: ADDRESS.invited,
    confirmEntity: true
  });
  await client.releaseLinkSlot(ADDRESS.invited);

  await client.createInvitations([{ scope: 'project', role: 'editor', email: ADDRESS.passwordless }], {
    confirmEntity: false
  });
  await mailSignInLink(client, ADDRESS.passwordless);
  const withdrawn = await client.removeInvitations({ emails: [ADDRESS.passwordless] });
  if (withdrawn !== 1)
    throw new Error(`expected to withdraw one invitation of the user with no password, withdrew ${withdrawn}`);

  await client.createUserWithoutPassword(ADDRESS.candidate);
  await client.grantEntity(ADDRESS.candidate, { entityType: 'candidate', externalId: CANDIDATE.candidate });
  await client.acceptTermsOfUse(ADDRESS.candidate);
  const candidateId = (await client.walkCandidateIds()).get(CANDIDATE.candidate);
  if (candidateId) await client.update('candidates', candidateId, { confirmed: true });

  say();
  say(`Prepared in project ${client.project}. Mail: ${MAILPIT_URL}`);
  say();
  say('| Walk row | What | Candidate | Address | Where |');
  say('|---|---|---|---|---|');
  say(
    `| code registration, fi | code ${codeFi.code} | ${CANDIDATE.codeFi} | type ${ADDRESS.codeFi} | Mailpit, recipient ${ADDRESS.codeFi}, after Continue |`
  );
  say(
    `| code registration, en | code ${codeEn.code} | ${CANDIDATE.codeEn} | type ${ADDRESS.codeEn} | Mailpit, recipient ${ADDRESS.codeEn}, after Continue |`
  );
  say(
    `| email registration | invitation, mail sent, slot given back | ${CANDIDATE.invited} | ${ADDRESS.invited} | Mailpit, recipient ${ADDRESS.invited} |`
  );
  say(
    `| set-password gate, no grant | sign-in mail sent, invitation withdrawn | none | ${ADDRESS.passwordless} | Mailpit, recipient ${ADDRESS.passwordless} |`
  );
  say(
    `| sign-in, profile, answers, preview, log out | editor with no password, terms accepted | ${CANDIDATE.candidate} | ${ADDRESS.candidate} | set it through "Forgot password?"; Mailpit, recipient ${ADDRESS.candidate} |`
  );
  say();
  say('Mailed sign-in and reset mails stay valid for one hour. Finish with --teardown, then --check.');
}

/** One line of counts. */
function formatCounts(counts: Record<string, number>): string {
  return Object.entries(counts)
    .map(([kind, count]) => `${kind} ${count}`)
    .join(', ');
}

async function main(): Promise<number> {
  const { mode, project } = parseArguments(process.argv.slice(2));
  const client = await walkClient(project);
  if (mode === 'prepare') {
    await prepare(client);
    return 0;
  }
  if (mode === 'teardown') {
    say(`Removed from project ${client.project}: ${formatCounts(await teardown(client))}`);
    return 0;
  }
  const remaining = await leftovers(client);
  const clean = Object.values(remaining).every((count) => count === 0);
  say(
    `${clean ? 'Nothing of the walk remains' : 'The walk left'} in project ${client.project}: ${formatCounts(remaining)}`
  );
  return clean ? 0 : 1;
}

try {
  process.exitCode = await main();
} catch (error) {
  process.stderr.write(`manual-walk-setup: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 2;
}
