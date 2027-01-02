/** The preview links of a project: made, with the address told once, and withdrawn. */

import { fail } from '@sveltejs/kit';
import { ROUTE } from '#lib/routes/index.ts';
import { adminRpcFailure } from './actionFailures';
import type { AdminWriter } from '#lib/api/adminWriter.ts';
import type { PreviewLinkDays } from '#lib/api/base/adminWriter/contestants.type.ts';

const LOG_PREFIX = '[Admin App preview links]';

/**
 * Make a preview link.
 * @param writer - The admin's writer.
 * @param appOrigin - The absolute origin the project's Voter App is served on, or `null` when it has none yet.
 * @param options - The link's name and how many days it works.
 * @returns `{ type: 'created', href, expiresAt }` with the link's address, which is told here alone and never logged; 422 `preview-link-limit`; 409 `feature-not-allowed` or `no-address`; 400, 403 or 500.
 */
export async function createPreviewLink(
  writer: Pick<AdminWriter, 'createPreviewLink'>,
  appOrigin: string | null,
  { name, days }: { name: string; days: PreviewLinkDays }
) {
  if (appOrigin === null) return fail(409, { type: 'no-address' as const });
  const outcome = await writer.createPreviewLink(name, days);
  if (outcome.type === 'preview-link-limit') return fail(422, { type: outcome.type });
  if (outcome.type === 'feature-not-allowed') return fail(409, { type: outcome.type });
  if (outcome.type !== 'success') return adminRpcFailure(outcome, LOG_PREFIX, 'createPreviewLink');
  return {
    type: 'created' as const,
    href: new URL(`${ROUTE.AppPreview}/${outcome.secret}`, appOrigin).href,
    expiresAt: outcome.expiresAt
  };
}

/**
 * Withdraw a preview link.
 * @param writer - The admin's writer.
 * @param id - The link.
 * @returns `{ type: 'withdrawn' }`, also for a link already gone; 403 or 500.
 */
export async function removePreviewLink(writer: Pick<AdminWriter, 'removePreviewLink'>, id: string) {
  const outcome = await writer.removePreviewLink(id);
  if (outcome.type !== 'success') return adminRpcFailure(outcome, LOG_PREFIX, 'removePreviewLink');
  return { type: 'withdrawn' as const };
}
