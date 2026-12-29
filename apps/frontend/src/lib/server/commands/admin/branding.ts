import { fail } from '@sveltejs/kit';
import {
  removeBrandingImage,
  resetBranding,
  saveBrandingImage,
  saveColors,
  saveFont
} from '#lib/server/branding/brandingActions.ts';
import { removePageHero, savePageHero } from '#lib/server/branding/pageHeroActions.ts';
import {
  movePartnerLogo,
  removePartnerLogo,
  removePartnerLogoImage,
  savePartnerLogo
} from '#lib/server/branding/partnerLogoActions.ts';
import type { BRANDING_COMMANDS } from '#lib/commands/admin/branding.ts';
import type { BrandingActionResult, BrandingAdmin } from '#lib/server/branding/brandingSave.ts';
import type { CommandHandlers } from '../command.type';
import type { AdminCommandContext } from './adminCommandContext.type';

/**
 * The Commands on the project's branding. Each answers `{ type: 'saved', notice, version }`, or `fail(400 | 403 | 409 | 500, failure)` with a `BrandingActionFailure`.
 */
export const brandingCommands = {
  saveColors: handler(saveColors),
  saveFont: handler(saveFont),
  saveBrandingImage: handler(saveBrandingImage),
  removeBrandingImage: handler(removeBrandingImage),
  savePageHero: handler(savePageHero),
  removePageHero: handler(removePageHero),
  savePartnerLogo: handler(savePartnerLogo),
  movePartnerLogo: handler(movePartnerLogo),
  removePartnerLogo: handler(removePartnerLogo),
  removePartnerLogoImage: handler(removePartnerLogoImage),
  resetBranding: handler(resetBranding)
} satisfies CommandHandlers<typeof BRANDING_COMMANDS, AdminCommandContext>;

/** A handler that runs a branding action on the request's writer and its project. */
function handler<TPayload>(run: (admin: BrandingAdmin, payload: TPayload) => Promise<BrandingActionResult>) {
  return async ({ writer }: AdminCommandContext, payload: TPayload) => {
    const outcome = await run({ writer, projectId: writer.projectId }, payload);
    return outcome.ok ? outcome.data : fail(outcome.status, outcome.data);
  };
}
