import { permEditor } from '../setup/shared/registerAndStoreSession';
import type { PermEditor } from '../setup/shared/registerAndStoreSession';

/** The `external_id` prefix of every row of the `perm-interactive-info` dataset. */
const PREFIX = 'e2e-perm-iinfo-';

/** `external_id` of the dataset's question with info, info sections and a term. */
export const INFO_QUESTION_EXTERNAL_ID = `${PREFIX}qu-popup`;

/** The editor of the dataset's first candidate, whose session the dataset's setup stores. */
export const INTERACTIVE_INFO_EDITOR: PermEditor = permEditor(
  'candidate',
  `${PREFIX}ca-1-1a`,
  'perm-interactive-info-candidate.json'
);
