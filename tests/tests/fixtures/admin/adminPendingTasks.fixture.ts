/**
 * @file Steps of the Admin App's nomination-review spec (`specs/admin/admin-nomination-review.spec.ts`). The service-role steps throw on a failed read or write; none answers a failure as "nothing there".
 *
 *   - `createReviewPersonas()` / `removeReviewPersonas()` — make or remove the spec's users: a project admin, a project editor, an admin of another project only, and the editor of each reserved candidate, whose language is stored as `EDITOR_LOCALES` names it.
 *   - `restoreReviewRows(personas?)` — put the reserved rows and their nominations back as the dataset seeds them, delete their outcome notices, the reserved party's nominations and every party a test created, and put the stored languages back.
 *   - `assertRowsRestored()` — no created party, logo, notice or added nomination is left, and every reserved candidate's names and confirmation and every reserved nomination are as seeded; `assertNothingLeft()` — that, and no user of the spec is left.
 *   - `reviewRows`, `nominationOf`, `entityIdOf`, `createdParties`, `removeCreatedParties`, `insertPlaceholder` — the service-role steps of `utils/adminNominationReviewRows.ts`, re-exported.
 *   - `openQueue(page, query)` — open the Pending tasks page at a query and wait for its table.
 *   - `signInAs(page, editor, key)` — sign an editor in to the Contestant App and wait for its candidate's home; answers the candidate's id.
 *   - `openNominationsAs(page, editor, key)` — sign an editor in and open its candidate's nominations page.
 */

import { expect } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import { OTHER_PROJECT_ID } from '../../utils/adminContestantsData';
import {
  ADMIN_NOMINATION_REVIEW_ADDRESS_PREFIX as PREFIX,
  EDITOR_LOCALES,
  QUEUE_TEST_IDS,
  REVIEW_CANDIDATE_KEYS as KEYS,
  REVIEW_CANDIDATES,
  REVIEW_PARTY,
  seededNominationOf
} from '../../utils/adminNominationReviewData';
import {
  createdParties,
  entityIdOf,
  insertPlaceholder,
  leftoverLogos,
  nominationOf,
  ok,
  removeCreatedParties,
  reviewRows,
  svc
} from '../../utils/adminNominationReviewRows';
import { buildRoute } from '../../utils/buildRoute';
import { freshInvitationAddress } from '../../utils/invitationConstants';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { createContestantLoginPage } from '../contestant/contestantLoginPage.fixture';
import type { Page } from '@playwright/test';
import type { ReviewCandidateKey } from '../../utils/adminNominationReviewData';
import type { Persona } from './adminContestants.fixture';

export { createdParties, entityIdOf, insertPlaceholder, nominationOf, removeCreatedParties, reviewRows };

export type ReviewPersona = Persona & { readonly id: string };

export interface ReviewPersonas {
  readonly admin: ReviewPersona;
  readonly projectEditor: ReviewPersona;
  readonly otherAdmin: ReviewPersona;
  readonly editors: Readonly<Record<ReviewCandidateKey, ReviewPersona>>;
}

const candidateIds = () => Promise.all(KEYS.map((key) => entityIdOf(REVIEW_CANDIDATES[key].externalId)));

async function register(role: string, entityExternalId?: string): Promise<ReviewPersona> {
  const persona = { email: freshInvitationAddress(`${PREFIX}${role}-`), password: `Rev1ew!${crypto.randomUUID()}` };
  const entityGrants = entityExternalId ? [{ entityType: 'candidate' as const, externalId: entityExternalId }] : [];
  if (role === 'admin') await svc.forceRegisterAdmin(persona.email, persona.password);
  else if (role === 'other-admin')
    await new SupabaseAdminClient(undefined, undefined, OTHER_PROJECT_ID).forceRegisterAdmin(
      persona.email,
      persona.password
    );
  else await svc.forceRegisterUser(persona.email, persona.password, { entityGrants });
  const user = await svc.getAuthUserByEmail(persona.email);
  if (!user) throw new Error(`adminPendingTasks: no user ${persona.email}`);
  return { ...persona, id: user.id };
}

export async function createReviewPersonas(): Promise<ReviewPersonas> {
  await removeReviewPersonas();
  const projectEditor = await register('project-editor');
  const grant = { user_id: projectEditor.id, scope: 'project', target_type: null, role: 'editor' };
  ok(await svc.table('grants').insert({ ...grant, target_id: svc.project }), 'granting the project editor');
  const editors = {} as Record<ReviewCandidateKey, ReviewPersona>;
  for (const key of KEYS) editors[key] = await register(`editor-${key}`, REVIEW_CANDIDATES[key].externalId);
  const personas = {
    admin: await register('admin'),
    projectEditor,
    otherAdmin: await register('other-admin'),
    editors
  };
  await restoreLocales(personas);
  return personas;
}

export async function removeReviewPersonas(): Promise<void> {
  await svc.removeUsersByEmailPrefix(PREFIX);
}

async function restoreLocales({ editors }: ReviewPersonas): Promise<void> {
  for (const key of KEYS) {
    const metadata = { user_metadata: { preferred_locale: EDITOR_LOCALES[key] } };
    ok(await svc.raw.auth.admin.updateUserById(editors[key].id, metadata), 'storing a language');
  }
}

export async function restoreReviewRows(personas?: ReviewPersonas): Promise<void> {
  const ids = await candidateIds();
  for (const [index, key] of KEYS.entries()) {
    const { firstName, lastName, confirmed } = REVIEW_CANDIDATES[key];
    await svc.update('candidates', ids[index], { first_name: firstName, last_name: lastName, confirmed, image: null });
    const seeded = await nominationOf(key);
    await svc.update('nominations', String(seeded.id), seededNominationOf(key));
    const added = (await reviewRows('nominations', 'candidate_id', [ids[index]])).filter((n) => n.id !== seeded.id);
    for (const { id } of added)
      ok(await svc.table('nominations').delete().eq('id', String(id)), 'deleting a nomination');
  }
  const partyId = await entityIdOf(REVIEW_PARTY.externalId);
  const party = { name: { en: REVIEW_PARTY.name }, short_name: null, confirmed: false, image: null };
  await svc.update('organizations', partyId, party);
  for (const column of ['candidate_id', 'organization_id'])
    ok(
      await svc
        .table('contestant_requests')
        .delete()
        .in(column, [...ids, partyId]),
      'deleting the notices'
    );
  await removeCreatedParties();
  if (personas) await restoreLocales(personas);
}

export async function assertNothingLeft(): Promise<void> {
  expect(await svc.countUsersByEmailPrefix(PREFIX)).toBe(0);
  await assertRowsRestored();
}

export async function assertRowsRestored(): Promise<void> {
  expect(await createdParties()).toEqual([]);
  expect(await leftoverLogos()).toEqual([]);
  const ids = await candidateIds();
  for (const [index, key] of KEYS.entries()) {
    const { firstName, lastName, confirmed } = REVIEW_CANDIDATES[key];
    const [row] = await reviewRows('candidates', 'id', [ids[index]]);
    expect(row, key).toMatchObject({ first_name: firstName, last_name: lastName, confirmed });
  }
  expect(await reviewRows('contestant_requests', 'candidate_id', ids)).toEqual([]);
  expect(await reviewRows('nominations', 'organization_id', [await entityIdOf(REVIEW_PARTY.externalId)])).toEqual([]);
  expect(await reviewRows('nominations', 'candidate_id', ids)).toHaveLength(KEYS.length);
  for (const key of KEYS) expect(await nominationOf(key), key).toMatchObject(seededNominationOf(key));
}

export async function openQueue(page: Page, query: Record<string, string> = {}): Promise<void> {
  const search = new URLSearchParams(query).toString();
  await page.goto(`${buildRoute({ route: 'AdminAppPendingTasks', locale: 'en' })}${search ? `?${search}` : ''}`);
  await expect(page.getByTestId(QUEUE_TEST_IDS.table)).toBeVisible({ timeout: TIMEOUTS.slowPage });
}

export async function signInAs(page: Page, editor: Persona, key: ReviewCandidateKey): Promise<string> {
  const entityId = await entityIdOf(REVIEW_CANDIDATES[key].externalId);
  await createContestantLoginPage(page).signInFromCold(editor.email, editor.password);
  await expect(page).toHaveURL(new RegExp(`/candidate/${entityId}`), { timeout: TIMEOUTS.slowPage });
  return entityId;
}

export async function openNominationsAs(page: Page, editor: Persona, key: ReviewCandidateKey): Promise<void> {
  const params = { entityType: 'candidate', entityId: await signInAs(page, editor, key) };
  await page.goto(buildRoute({ route: 'ContestantAppNominations', locale: 'en', params }));
  await expect(page.getByTestId(QUEUE_TEST_IDS.nominations)).toBeVisible({ timeout: TIMEOUTS.slowPage });
}
