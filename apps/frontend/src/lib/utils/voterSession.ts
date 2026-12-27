import { createDataProvider } from '#lib/api/dataProvider.ts';
import { requirePageProjectId } from '#lib/contexts/utils/pageProject.ts';
import { readTabItem, writeTabItem } from './tabStorage';

/** The `sessionStorage` key under which a tab remembers that its visit to a project was counted. */
const KEY_PREFIX = 'voter-session-counted-';

/**
 * Count this browser tab's visit to the project's questions and results, once, and say whether it may go on. A visit that was let in stays so for as long as the tab is open. A tab whose `sessionStorage` cannot be used is counted again after a reload.
 * @returns `false` when the project has had all the visits it may have.
 */
export async function admitVoterSession(): Promise<boolean> {
  const projectId = requirePageProjectId();
  const key = KEY_PREFIX + projectId;
  if (readTabItem(key) !== null) return true;
  const admitted = await createDataProvider({ fetch, browser: true, projectId }).startVoterSession();
  if (admitted) writeTabItem(key, '1');
  return admitted;
}
