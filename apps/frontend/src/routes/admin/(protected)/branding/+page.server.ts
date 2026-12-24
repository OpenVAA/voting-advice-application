/**
 * The Admin App's branding page: the project's colours, font, logos, favicon, posters, link preview image, partner logos and the content pages' hero images.
 *
 * Admission is the protected layout's. The load answers a caller it does not admit with `mayEdit` false and makes no call; for anyone else it asks `project.edit_app_settings` and reads the stored row only for a holder. It never returns any part of the session.
 *
 * Every action opens with `requireBrandingEditor`, before the form is read, and then hands the request's writer, its project and the form to the action logic in `#lib/server/branding/brandingActions.ts`, for a partner logo in `#lib/server/branding/partnerLogoActions.ts`, or for a content page's hero image in `#lib/server/branding/pageHeroActions.ts`. An action answers `{ type: 'saved', notice, version }`, or `fail(400 | 401 | 403 | 409 | 500, failure)` with a `BrandingActionFailure`.
 */

import { fail } from '@sveltejs/kit';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import {
  loadBranding,
  removeImage,
  reset,
  saveColours,
  saveFont,
  saveImage
} from '#lib/server/branding/brandingActions.ts';
import { removePageHero, savePageHero } from '#lib/server/branding/pageHeroActions.ts';
import {
  movePartnerLogo,
  removePartnerLogo,
  removePartnerLogoImage,
  savePartnerLogo
} from '#lib/server/branding/partnerLogoActions.ts';
import { requireBrandingEditor } from '#lib/server/branding/requireBrandingEditor.ts';
import { constants } from '#lib/utils/constants.ts';
import type { BrandingActionInput, BrandingActionResult } from '#lib/server/branding/brandingActions.ts';
import type { Actions, RequestEvent } from './$types';

export async function load({ fetch, locals, parent }) {
  const { admitted } = await parent();
  if (!admitted) return { mayEdit: false as const, loadFailed: false as const };
  return loadBranding({ writer: createAdminWriter({ fetch, locals }), supabaseUrl: constants.PUBLIC_SUPABASE_URL });
}

export const actions = {
  saveColours: async (event) => {
    const denied = await requireBrandingEditor(event);
    if (denied) return denied;
    return respond(saveColours(await inputOf(event)));
  },

  saveFont: async (event) => {
    const denied = await requireBrandingEditor(event);
    if (denied) return denied;
    return respond(saveFont(await inputOf(event)));
  },

  saveImage: async (event) => {
    const denied = await requireBrandingEditor(event);
    if (denied) return denied;
    return respond(saveImage(await inputOf(event)));
  },

  removeImage: async (event) => {
    const denied = await requireBrandingEditor(event);
    if (denied) return denied;
    return respond(removeImage(await inputOf(event)));
  },

  reset: async (event) => {
    const denied = await requireBrandingEditor(event);
    if (denied) return denied;
    return respond(reset(await inputOf(event)));
  },

  savePartnerLogo: async (event) => {
    const denied = await requireBrandingEditor(event);
    if (denied) return denied;
    return respond(savePartnerLogo(await inputOf(event)));
  },

  movePartnerLogo: async (event) => {
    const denied = await requireBrandingEditor(event);
    if (denied) return denied;
    return respond(movePartnerLogo(await inputOf(event)));
  },

  removePartnerLogo: async (event) => {
    const denied = await requireBrandingEditor(event);
    if (denied) return denied;
    return respond(removePartnerLogo(await inputOf(event)));
  },

  removePartnerLogoImage: async (event) => {
    const denied = await requireBrandingEditor(event);
    if (denied) return denied;
    return respond(removePartnerLogoImage(await inputOf(event)));
  },

  savePageHero: async (event) => {
    const denied = await requireBrandingEditor(event);
    if (denied) return denied;
    return respond(savePageHero(await inputOf(event)));
  },

  removePageHero: async (event) => {
    const denied = await requireBrandingEditor(event);
    if (denied) return denied;
    return respond(removePageHero(await inputOf(event)));
  }
} satisfies Actions;

/** Read the form, then build the writer the action logic runs on. */
async function inputOf(event: RequestEvent): Promise<BrandingActionInput> {
  const form = await event.request.formData();
  const writer = createAdminWriter({ fetch: event.fetch, locals: event.locals });
  return { writer, projectId: writer.projectId, form };
}

/** Answer the action logic's result: its success, or a `fail` with its status. */
async function respond(result: Promise<BrandingActionResult>) {
  const outcome = await result;
  return outcome.ok ? outcome.data : fail(outcome.status, outcome.data);
}
