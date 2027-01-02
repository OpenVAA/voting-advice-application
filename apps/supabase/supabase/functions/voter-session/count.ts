/**
 * The answer of the voter-session function to one request.
 *
 * No Deno imports and no URL imports, so the module can be imported by both the Edge Function and vitest: what it calls comes in as {@link CountDeps}.
 */

import { describeFailure, say } from '../_shared/failureDetail.ts';
import { isPlainObject, isUuid } from '../_shared/guards.ts';
import { presentsDerivedCredential } from '../_shared/serverCredential.ts';
import type { Log } from '../_shared/failureDetail.ts';

/** What the credential is derived for. The frontend server derives the same credential from the same text (`CREDENTIAL_PURPOSE` in `apps/frontend/src/lib/server/voterSessionKeys.ts`); the two must be identical, and change together. */
const CREDENTIAL_PURPOSE = 'openvaa/voter-session/credential/v1';

/** What {@link countVisit} needs of the request and of the database. */
export interface CountDeps {
  /** The credential the request presents, or null. */
  presented: string | null;
  /** The configured secret, undefined while it is unset. */
  secret: string | undefined;
  /** Reads the body as JSON; called only after the caller presented the credential. */
  readBody: () => Promise<unknown>;
  /** Counts one visit to a project and says whether it may go on. */
  count: (projectId: string) => Promise<unknown>;
  log: Log;
}

/** An HTTP answer: `admitted` on a counted or refused visit, else `status` with one word. */
export type CountAnswer =
  | { status: 200; body: { admitted: boolean } }
  | { status: 400 | 401 | 500; body: { status: 'bad-request' | 'unauthorized' | 'internal' } };

/**
 * Count one visit to the project the body names, for the frontend server alone.
 *
 * @returns `admitted`, false only when the database answers a literal `false`; `unauthorized` (401) without the server's credential, `bad-request` (400) for a body that names no project, and `internal` (500) while the secret is unset or when the database fails, both logged
 */
export async function countVisit({ presented, secret, readBody, count, log }: CountDeps): Promise<CountAnswer> {
  let project: string | undefined;
  try {
    if (!(await presentsDerivedCredential(presented, secret, CREDENTIAL_PURPOSE)))
      return { status: 401, body: { status: 'unauthorized' } };
    const body = await readBody().catch(() => null);
    const projectId = isPlainObject(body) ? body.project_id : null;
    if (!isUuid(projectId)) return { status: 400, body: { status: 'bad-request' } };
    project = projectId;
    return { status: 200, body: { admitted: (await count(projectId)) !== false } };
  } catch (error) {
    say({ log }, 'the visit could not be counted', { ...describeFailure(error), project });
    return { status: 500, body: { status: 'internal' } };
  }
}
