import { ThemeInputSchema } from '@openvaa/app-shared';
import { z } from 'zod';
import { BRANDING_GROUPS, FONT_SLOTS, IMAGE_SLOTS, PAGE_HERO_SLOTS } from '#lib/admin/branding/brandingGroups.ts';
import { NOT_PREVIEWED } from './notPreviewed';
import { LocalizedTextsSchema, VersionSchema } from '../schemas';
import type { BrandingGroup } from '#lib/admin/branding/brandingGroups.ts';
import type { CommandRegistry } from '../command.type';

/** Images and font files are files, which a tool's arguments cannot hold. */
const FILES_ONLY = { tool: false, reason: 'It sends files, which a connected program cannot do.' } as const;

/** Null when the project has no branding of its own yet. */
const expectedVersion = VersionSchema.nullable();

/** Images to store by name: `light`, `dark`, or a locale's own, e.g. `locale.fi.light`. One left out stays as it is. */
const ImageFilesSchema = z.record(z.string(), z.file());

const ImageSlotSchema = z.enum(IMAGE_SLOTS);
const PageHeroSlotSchema = z.enum(PAGE_HERO_SLOTS);

/** One stored image, by a name of {@link ImageFilesSchema}. */
const variant = z.string();

const FontFields = { family: z.string().trim(), style: z.enum(['sans', 'serif']) };

const PartnerLogoSchema = z.strictObject({ id: z.string().min(1), expectedVersion });

/** The Commands on the project's branding. All of it is one stored row, whose version every one of them names. */
export const BRANDING_COMMANDS = {
  saveColors: {
    description: 'Save the project’s colours. A dark scheme that is left out is derived from the light one.',
    payload: z.strictObject({ theme: ThemeInputSchema, expectedVersion }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  saveFont: {
    description:
      'Save the project’s font: from a stylesheet, or from uploaded files, the stored ones when none is given.',
    payload: z.strictObject({
      font: z.discriminatedUnion('source', [
        z.strictObject({ source: z.literal('stylesheet'), ...FontFields, stylesheetUrl: z.string().trim() }),
        z.strictObject({
          source: z.literal('upload'),
          ...FontFields,
          files: z.partialRecord(z.enum(FONT_SLOTS), z.file())
        })
      ]),
      expectedVersion
    }),
    effect: 'change',
    programUse: FILES_ONLY,
    large: true
  },
  saveBrandingImage: {
    description: 'Save the images of one place, such as the logo, and the alt text of a poster.',
    payload: z.strictObject({
      slot: ImageSlotSchema,
      files: ImageFilesSchema,
      alt: LocalizedTextsSchema.optional(),
      expectedVersion
    }),
    effect: 'change',
    programUse: FILES_ONLY,
    large: true
  },
  removeBrandingImage: {
    description: 'Remove an image of one place. Its light image takes the others with it.',
    payload: z.strictObject({ slot: ImageSlotSchema, variant, expectedVersion }),
    effect: 'delete',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  savePageHero: {
    description: 'Save the image at the top of one content page, and its alt text.',
    payload: z.strictObject({
      slot: PageHeroSlotSchema,
      files: ImageFilesSchema,
      alt: LocalizedTextsSchema.optional(),
      expectedVersion
    }),
    effect: 'change',
    programUse: FILES_ONLY,
    large: true
  },
  removePageHero: {
    description: 'Remove an image at the top of one content page. Its light image takes the others with it.',
    payload: z.strictObject({ slot: PageHeroSlotSchema, variant, expectedVersion }),
    effect: 'delete',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  savePartnerLogo: {
    description: 'Save a partner’s logo, its alt text and its link, or add one when no id is given.',
    payload: z.strictObject({
      id: z.string().min(1).optional(),
      files: ImageFilesSchema,
      alt: LocalizedTextsSchema.optional(),
      /** The link; empty removes it. */
      href: z.string().trim().optional(),
      expectedVersion
    }),
    effect: 'change',
    programUse: FILES_ONLY,
    large: true
  },
  movePartnerLogo: {
    description: 'Move a partner’s logo one place up or down the list.',
    payload: PartnerLogoSchema.extend({ direction: z.enum(['up', 'down']) }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  removePartnerLogo: {
    description: 'Remove a partner’s logo.',
    payload: PartnerLogoSchema,
    effect: 'delete',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  removePartnerLogoImage: {
    description: 'Remove one image of a partner’s logo other than its light one.',
    payload: PartnerLogoSchema.extend({ variant }),
    effect: 'delete',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  resetBranding: {
    description: 'Return a part of the branding, such as the colours, to the default.',
    payload: z.strictObject({
      group: z.enum(Object.keys(BRANDING_GROUPS) as [BrandingGroup, ...Array<BrandingGroup>]),
      expectedVersion
    }),
    effect: 'delete',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  }
} as const satisfies CommandRegistry;
