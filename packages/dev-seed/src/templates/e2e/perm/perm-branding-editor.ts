/**
 * perm-branding-editor minimal-data template: the dataset the branding editor's E2E spec brands through the Admin App.
 *
 * Topology: `buildMinimal`'s default shape with 2 candidates and 2 opinion (Likert-5) questions in 1 election, 1 CG with 1 CO, and 2 organisations. The project stays open for voters.
 *
 * The template declares no `customization`, so `setupFromTemplate` empties the column and removes the project's branding objects before the spec runs: every brand the spec checks is one it saved itself. The header sits on `base-200`, so the header background follows the project theme.
 *
 * Prefix discipline: `externalIdPrefix: 'e2e-perm-brand-editor-'`, which no other dataset's prefix begins with: the `perm-branding` teardown's `'e2e-perm-branding-'` would match a `'e2e-perm-branding-editor-'` row.
 */

import { buildMinimal } from '../../_helpers/buildMinimal';
import type { Template } from '../../../template/types';

const P = 'e2e-perm-brand-editor-';

export const permBrandingEditorTemplate: Template = buildMinimal({
  externalIdPrefix: P,
  candidates: 2,
  opinionQuestions: 2,
  settingsOverlay: { header: { background: 'base-200' } }
});

export default permBrandingEditorTemplate;
