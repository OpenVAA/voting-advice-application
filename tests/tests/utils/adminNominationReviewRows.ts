/**
 * @file Service-role reads and writes of the rows the Admin App's nomination-review spec works on, for `fixtures/admin/adminNominationReview.fixture.ts` and the spec. Every read throws on a failure; none answers it as "nothing there".
 */

import { expect } from '@playwright/test';
import { REVIEW_CANDIDATES, REVIEW_NAME_PREFIX, REVIEW_PARTY } from './adminNominationReviewData';
import { readRows } from './permStateSteps';
import { SupabaseAdminClient } from './supabaseAdminClient';
import type { ReviewCandidateKey } from './adminNominationReviewData';
import type { Row } from './permStateSteps';

/** The suite project's service-role client, with its REST client and project reachable. */
class ReviewClient extends SupabaseAdminClient {
  table(table: string) {
    return this.client.from(table);
  }
  get raw() {
    return this.client;
  }
  get project(): string {
    return this.projectId;
  }
}

let reviewClient: ReviewClient | undefined;

/**
 * The spec's service-role client, made on first use: its constructor throws when `SUPABASE_URL` is unset, which at module load would fail `playwright test --list`.
 */
export function svc(): ReviewClient {
  reviewClient ??= new ReviewClient();
  return reviewClient;
}

/** The storage bucket entity images are kept in. */
const logos = () => svc().raw.storage.from('public-assets');

/** The storage folder of a party's logo. */
const logoFolder = (partyId: string) => `${svc().project}/organizations/${partyId}`;

/** The data of an answer, or a thrown error naming `what` failed. */
export function ok<TData = unknown>(answer: { data: unknown; error: { message: string } | null }, what: string): TData {
  if (answer.error) throw new Error(`adminNominationReview: ${what}: ${answer.error.message}`);
  return answer.data as TData;
}

/** The rows of a table of the suite's project whose `column` is one of `values`. */
export function reviewRows(table: string, column: string, values: ReadonlyArray<string>): Promise<Array<Row>> {
  return readRows(svc(), 'adminNominationReview', table, { [column]: { $in: [...values] } });
}

/** The id of a reserved candidate or of the reserved party. */
export function entityIdOf(externalId: string): Promise<string> {
  return svc().entityId({
    entityType: externalId === REVIEW_PARTY.externalId ? 'organization' : 'candidate',
    externalId
  });
}

/** A reserved candidate's nomination as the database holds it now. */
export async function nominationOf(key: ReviewCandidateKey): Promise<Row> {
  const [row] = await reviewRows('nominations', 'external_id', [REVIEW_CANDIDATES[key].nomination.externalId]);
  if (!row) throw new Error(`adminNominationReview: no nomination of ${key}`);
  return row;
}

/** The parties under the spec's name prefix other than the reserved one. */
export async function createdParties(): Promise<
  Array<{ id: string; name: unknown; confirmed: boolean; image: unknown }>
> {
  const q = svc()
    .table('organizations')
    .select('id, name, confirmed, image, external_id')
    .eq('project_id', svc().project);
  const rows =
    ok<Array<{ id: string; name: unknown; confirmed: boolean; image: unknown; external_id: unknown }> | null>(
      await q.like('name->>en', `${REVIEW_NAME_PREFIX}%`),
      'reading the created parties'
    ) ?? [];
  return rows.filter((row) => row.external_id !== REVIEW_PARTY.externalId);
}

/** The parties {@link removeCreatedParties} deleted, whose logo folders {@link leftoverLogos} reads. */
const removedPartyIds = new Set<string>();

/**
 * Delete every party under the spec's name prefix but the reserved one, with its stored logo, and the reserved party's nominations. A nomination under one of them must have been put back first.
 */
export async function removeCreatedParties(): Promise<void> {
  const partyId = await entityIdOf(REVIEW_PARTY.externalId);
  ok(
    await svc().table('nominations').delete().eq('organization_id', partyId),
    "deleting the reserved party's nominations"
  );
  for (const { id } of await createdParties()) {
    const files = (ok<Array<{ name: string }> | null>(await logos().list(logoFolder(id)), 'listing a logo') ?? []).map(
      (f) => `${logoFolder(id)}/${f.name}`
    );
    if (files.length) ok(await logos().remove(files), 'removing a logo');
    ok(await svc().table('organizations').delete().eq('id', id), 'deleting a created party');
    removedPartyIds.add(id);
  }
}

/**
 * Make a party with a nomination in the child's contest, made by the child's own editor, and set it as the child's parent, as a contestant who names a new party does. The editor must hold its entity editor grant alone, so the nomination is provisional: no privileged account made it.
 *
 * @returns The party's name and its nomination's id.
 */
export async function insertProvisional(
  parentType: 'organization',
  childNominationId: string,
  editor: { readonly id: string }
): Promise<{ name: string; nominationId: string }> {
  const grants = ok(
    await svc().table('grants').select('scope, role, target_type').eq('user_id', editor.id),
    'reading grants'
  );
  expect(grants, 'the maker holds its entity editor grant alone').toEqual([
    { scope: 'entity', role: 'editor', target_type: 'candidate' }
  ]);
  const [child] = await reviewRows('nominations', 'id', [childNominationId]);
  const name = `${REVIEW_NAME_PREFIX} Provisional ${crypto.randomUUID().slice(0, 8)}`;
  const entity = { project_id: svc().project, name: { en: name }, confirmed: false };
  const party = ok<{ id: string }>(
    await svc().table(`${parentType}s`).insert(entity).select('id').single(),
    `inserting an ${parentType}`
  );
  const { election_id, constituency_id, election_round } = child;
  const provisional = {
    project_id: svc().project,
    organization_id: party.id,
    election_id,
    constituency_id,
    election_round
  };
  const insert = svc()
    .table('nominations')
    .insert({ ...provisional, confirmed: false, created_by: editor.id });
  const nomination = ok<{ id: string }>(await insert.select('id').single(), 'inserting a provisional nomination');
  await svc().update('nominations', childNominationId, { parent_nomination_id: nomination.id, custom_data: null });
  return { name, nominationId: String(nomination.id) };
}

/** The logo files left in the folders of the parties {@link removeCreatedParties} deleted. */
export async function leftoverLogos(): Promise<Array<string>> {
  const left: Array<string> = [];
  for (const id of removedPartyIds)
    left.push(
      ...(ok<Array<{ name: string }> | null>(await logos().list(logoFolder(id)), 'listing a logo') ?? []).map(
        (f) => `${id}/${f.name}`
      )
    );
  return left;
}
