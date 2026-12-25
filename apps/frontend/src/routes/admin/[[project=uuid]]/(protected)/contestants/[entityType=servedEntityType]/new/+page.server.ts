/**
 * A new candidate or party, with its first nomination and an invitation when the admin gives them: all are saved, or nothing is.
 *
 * One invited by a registration code answers with the code, which is told nowhere else; any other opens its editor, for its image and answers.
 */

import { NominationInputSchema } from '@openvaa/app-shared';
import { redirect } from '@sveltejs/kit';
import { withOutcome } from '#lib/admin/collections/withOutcome.ts';
import { CONTESTANTS } from '#lib/admin/entities/entities.ts';
import { projectLocales } from '#lib/admin/utils/localeNames.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute } from '#lib/routes/index.ts';
import { badInput } from '#lib/server/admin/actionFailures.ts';
import { createRow } from '#lib/server/admin/collectionPages.ts';
import { collectionNewRoute } from '#lib/server/admin/collectionRoutes.ts';
import { emailOf, jsonFieldOf } from '#lib/server/admin/formFields.ts';
import { readNominationChoices } from '#lib/server/admin/nominations.ts';
import { adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
import type { ContestantInvitationInput, ServedEntityType } from '@openvaa/app-shared';
import type { Actions, PageServerLoadEvent, RequestEvent } from './$types';

const route = collectionNewRoute(
  ({ entityType }) => CONTESTANTS[entityType as ServedEntityType],
  'AdminAppContestants'
);

export async function load(event: PageServerLoadEvent) {
  const { admitted } = await event.parent();
  if (!admitted) return { ...(await route.load(event)), choices: null, choicesFailed: false, mayConfirm: false };
  const writer = createAdminWriter(event);
  const [editor, choices, mayNominate, mayConfirm] = await Promise.all([
    route.load(event),
    readNominationChoices(writer, event.params.entityType),
    writer.callerMayOnProject('project.edit_nominations'),
    writer.callerMayOnProject('nomination.confirm')
  ]);
  return {
    ...editor,
    choices: mayNominate ? choices : null,
    choicesFailed: mayNominate && choices === null,
    mayConfirm
  };
}

export const actions = {
  save: adminFormAction(async ({ params }: RequestEvent, form, writer) => {
    const { entityType } = params;
    const nomination = form.has('nomination') ? jsonFieldOf(form.get('nomination'), NominationInputSchema) : undefined;
    const invitation = invitationOf(form);
    if (nomination === null || invitation === undefined) return badInput();

    const reply = await createRow(CONTESTANTS[entityType], writer, form, projectLocales(), (columns) =>
      writer.createContestant(`${entityType}s`, columns, nomination ?? null, invitation)
    );
    if (!('type' in reply) || reply.code !== null) return reply;
    // A server action has no current page to carry params over from, so the project the URL names is passed on by hand.
    const href = buildRoute({
      route: 'AdminAppContestantEdit',
      entityType,
      entityId: reply.id,
      project: params.project,
      locale: getLocale()
    });
    redirect(303, withOutcome(href, 'created'));
  })
} satisfies Actions;

/** The invitation the form asks for, null for none, or undefined for one of another shape. */
function invitationOf(form: FormData): ContestantInvitationInput | null | undefined {
  switch (form.get('invitation') ?? '') {
    case '':
      return null;
    case 'code':
      return { mode: 'code' };
    case 'email': {
      const email = emailOf(form.get('invitation_email'));
      return email ? { mode: 'email', email } : undefined;
    }
    default:
      return undefined;
  }
}
