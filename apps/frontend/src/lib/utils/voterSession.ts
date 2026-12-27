import { log } from '@openvaa/app-shared';
import { API_ROOT } from '#lib/api/base/universalApiRoutes.ts';

/** The endpoint that counts a visit to the project's questions and results. */
export const VOTER_SESSION_PATH = `${API_ROOT}/voter-session`;

/** How long the questions and results wait for the answer before the visit is let in. */
const TIMEOUT_MS = 4000;

/**
 * Ask the server to count this browser's visit to the project's questions and results, and whether it may go on. The server counts a browser once until it is closed.
 *
 * Never rejects: a failed call, or one that takes longer than {@link TIMEOUT_MS}, is logged and lets the visit in.
 * @returns `false` when the project has had all the visits it may have.
 */
export async function admitVoterSession(): Promise<boolean> {
  try {
    const response = await fetch(VOTER_SESSION_PATH, { method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`status ${response.status}`);
    return ((await response.json()) as { admitted?: unknown }).admitted !== false;
  } catch (e) {
    log.error('The visit could not be counted', { reason: e instanceof Error ? e.message : String(e) });
    return true;
  }
}
