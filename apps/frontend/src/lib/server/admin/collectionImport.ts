/**
 * The parts of a collection's export and import actions that no collection owns: the bodies the browser posts, the stored rows a format cannot carry, and the last checks of a planned commit. Each takes the format, the rows or the plan it works on, never a request, so any server code can use it.
 */

import { collectionsOf, IMPORT_MAX_ITEMS } from '@openvaa/app-shared';
import { fail } from '@sveltejs/kit';
import { z } from 'zod';
import type { InterchangeFormat, InterchangeIssue } from '@openvaa/app-shared';
import type { ImportPlan, ImportRowVersion, RefusedRow } from '#lib/admin/collections/import/importPlan.type.ts';

/**
 * What a commit posts beside its patch.
 * - `versions`: the version of each row the preview recorded.
 * - `confirmed`: the external ids of the rows whose change the admin confirmed.
 */
export type PostedCommit = {
  versions: ReadonlyArray<ImportRowVersion>;
  confirmed: ReadonlyArray<string>;
};

/**
 * The schema of the versions a commit posts.
 * @param format - The interchange format, whose kinds the versions name.
 * @returns The schema, which holds at most the format's item limit for each of its collections, and as many again for the nominations that its entities carry.
 */
export function rowVersionsSchema(format: InterchangeFormat) {
  const collections = collectionsOf(format).map(([, collection]) => collection);
  const ofCollection = z.strictObject({
    kind: z.enum(collections.map(({ kind }) => kind)),
    external_id: z.string().min(1),
    updated_at: z.string().min(1).nullable()
  });
  const hasNominations = collections.some(({ recordKeys }) => recordKeys.includes('nominations'));
  const version: z.ZodType<ImportRowVersion> = hasNominations
    ? z.union([ofCollection, NominationVersionSchema])
    : ofCollection;
  return z.array(version).max(IMPORT_MAX_ITEMS * (collections.length + (hasNominations ? 1 : 0)));
}

const NominationVersionSchema = z.strictObject({
  kind: z.literal('nomination'),
  id: z.string().min(1),
  updated_at: z.string().min(1)
}) satisfies z.ZodType<ImportRowVersion>;

/** The schema of the confirmed external ids a commit posts. */
export const ConfirmedIdsSchema = z.array(z.string()).max(IMPORT_MAX_ITEMS);

/**
 * The stored rows that keep an export from being written, once each per code. An omitted image is not one of them.
 * @param format - The interchange format.
 * @param issues - The issues of reading the stored rows into a document.
 * @param rows - The stored rows by the name of their collection, in the order they were read.
 * @returns The rows, each named by its id.
 */
export function refusedRowsOf(
  format: InterchangeFormat,
  issues: ReadonlyArray<InterchangeIssue>,
  rows: Readonly<Record<string, ReadonlyArray<{ id: string }>>>
): Array<RefusedRow> {
  const kinds = new Map<string, string>(collectionsOf(format).map(([name, { kind }]) => [name, kind]));
  const items = new Map<string, RefusedRow>();
  for (const { code, path } of issues) {
    if (code === 'image_omitted') continue;
    const [name, index] = path;
    if (typeof name !== 'string' || typeof index !== 'number') continue;
    const kind = kinds.get(name);
    const id = rows[name]?.[index]?.id;
    if (kind && id) items.set(`${kind}:${id}:${code}`, { kind, id, code });
  }
  return [...items.values()];
}

/** Each row's external id by its id, for the rows that have one. */
export function idToExternalId(rows: ReadonlyArray<{ id: string; external_id: string | null }>): Map<string, string> {
  return new Map(rows.flatMap(({ id, external_id }) => (external_id === null ? [] : [[id, external_id] as const])));
}

/** Each row's id by its external id, for the rows that have one. */
export function externalIdLookup(
  rows: ReadonlyArray<{ id: string; external_id: string | null }>
): Record<string, string> {
  return Object.fromEntries(rows.flatMap(({ id, external_id }) => (external_id === null ? [] : [[external_id, id]])));
}

/**
 * Why a plan made again on the server must not be written: it has error rows, it changes nothing, or it is not the plan the admin previewed and confirmed.
 * @param plan - The server's own plan.
 * @param posted - The versions and confirmations the browser posted.
 * @returns The refusal, or undefined when the plan may be written.
 */
export function planRefusal(plan: Pick<ImportPlan, 'summary' | 'commit' | 'confirmSet'>, posted: PostedCommit) {
  if (plan.summary.errors > 0) return fail(422, { type: 'invalid' as const, rows: plan.summary.errors });
  if (!plan.commit) return fail(400, { type: 'nothing' as const });
  const versions = differingVersions(plan.commit.versions, posted.versions);
  if (versions > 0) return stale(versions);
  const confirmations = symmetricDifference(plan.confirmSet, posted.confirmed);
  if (confirmations > 0) return stale(confirmations);
}

/** A 409 for an import whose stored rows or confirmation set changed since the preview. */
export function stale(count: number) {
  return fail(409, { type: 'stale' as const, count });
}

/** A 422 naming the stored rows the interchange format cannot carry. */
export function refusedRows<TRow extends RefusedRow>(items: Array<TRow>) {
  return fail(422, { type: 'refusedRows' as const, items });
}

/** How many rows' versions differ between the plan's row versions and the posted ones. */
function differingVersions(planned: ReadonlyArray<ImportRowVersion>, posted: ReadonlyArray<ImportRowVersion>): number {
  function keyOf(version: ImportRowVersion): string {
    return `${version.kind}:${'id' in version ? version.id : version.external_id}`;
  }
  const plannedVersions = new Map(planned.map((entry) => [keyOf(entry), entry.updated_at]));
  const postedVersions = new Map(posted.map((entry) => [keyOf(entry), entry.updated_at]));
  let count = 0;
  for (const [key, version] of plannedVersions)
    if (!postedVersions.has(key) || postedVersions.get(key) !== version) count++;
  for (const key of postedVersions.keys()) if (!plannedVersions.has(key)) count++;
  return count;
}

/** How many ids are in one list and not the other. */
function symmetricDifference(a: ReadonlyArray<string>, b: ReadonlyArray<string>): number {
  const left = new Set(a);
  const right = new Set(b);
  return [...left].filter((id) => !right.has(id)).length + [...right].filter((id) => !left.has(id)).length;
}
