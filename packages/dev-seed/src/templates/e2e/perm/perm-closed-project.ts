/**
 * perm-closed-project minimal-data template: a project that is NOT open for voters.
 *
 * Purpose: the closed-project state, which no other template produces: every other seeded project is open. The `openForVoters: false` slot makes the writer's final pass set `projects.open_for_voters = false` on the target project.
 *
 * The settings keep both apps available and the app out of maintenance, so a maintenance page seen against this template can only have been caused by the project being closed.
 *
 * The closed project carries the `perm-branding` customization, so the spec can prove that an anonymous visitor receives the branding before the project opens.
 *
 * ⚠ `yarn db:seed --template perm-closed-project` closes the DEFAULT project (`00000000-0000-0000-0000-000000000001`), which is what a local `yarn dev` serves; `yarn db:seed:teardown --prefix e2e-perm-closed-project-` undoes the closure, not the branding, which `yarn db:reset` or seeding a template that declares `customization: {}`, such as `e2e/base`, removes. The E2E setup targets the E2E project instead.
 *
 * Topology: 1 election, 1 CG with 1 CO, 1 candidate, 1 opinion Likert-5 question, via `buildMinimal`.
 *
 * Prefix discipline: `externalIdPrefix: 'e2e-perm-closed-project-'`, distinct from every other perm template.
 */

import { PERM_BRANDING_CUSTOMIZATION } from './perm-branding';
import { buildMinimal } from '../../_helpers/buildMinimal';
import type { Template } from '../../../template/types';

const P = 'e2e-perm-closed-project-';

export const permClosedProjectTemplate: Template = {
  ...buildMinimal({
    externalIdPrefix: P,
    candidates: 1,
    opinionQuestions: 1,
    infoQuestions: 0,
    settingsOverlay: {
      access: { contestantApp: true, underMaintenance: false }
    },
    customization: PERM_BRANDING_CUSTOMIZATION
  }),
  openForVoters: false
};

export default permClosedProjectTemplate;
