import { createDataProvider } from '#lib/api/dataProvider.ts';
import { requirePageProjectId } from '#lib/contexts/utils/pageProject.ts';

/** The `sessionStorage` key under which a tab remembers that its visit to a project was counted. */
const KEY_PREFIX = 'visit-counted-';

/**
 * Count this browser tab's visit to the project's questions and results, once, and say whether it may go on. A visit that was let in stays so for as long as the tab is open.
 * @returns `false` when the project has had all the visits it may have.
 */
export async function admitVisit(): Promise<boolean> {
  const projectId = requirePageProjectId();
  const key = KEY_PREFIX + projectId;
  if (readKey(key)) return true;
  const admitted = await createDataProvider({ fetch, browser: true, projectId }).startVoterSession();
  if (admitted) writeKey(key);
  return admitted;
}

/** Whether the tab holds the key. A `sessionStorage` that cannot be read holds none, so the tab's visit is counted again after a reload. */
function readKey(key: string): boolean {
  try {
    return sessionStorage.getItem(key) !== null;
  } catch {
    return false;
  }
}

function writeKey(key: string): void {
  try {
    sessionStorage.setItem(key, '1');
  } catch {
    // The visit is counted again after a reload.
  }
}
