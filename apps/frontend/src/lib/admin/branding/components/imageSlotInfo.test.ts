/**
 * The image slots' types and limits the editor states agree with the rules the server checks uploads against.
 */

import { describe, expect, it } from 'vitest';
import { IMAGE_SLOT_RULES } from '#lib/server/branding/brandingUpload.ts';
import { formatSize, IMAGE_SLOT_LIMITS, imageTypes, imageTypesText } from './imageSlotInfo';
import { IMAGE_SLOTS } from '../brandingGroups';

const BYTES = { kilobyte: 1024, megabyte: 1024 * 1024 } as const;
const MIME_OF = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml' } as const;

describe('the image slot limits', () => {
  it.each(IMAGE_SLOTS)('%s accepts the types and sizes the server accepts', (slot) => {
    const rules = IMAGE_SLOT_RULES[slot];
    const limits = IMAGE_SLOT_LIMITS[slot];
    expect(imageTypes(slot).accept.split(',').sort()).toEqual(
      Object.keys(rules)
        .map((type) => MIME_OF[type as keyof typeof MIME_OF])
        .sort()
    );
    expect(limits.raster.amount * BYTES[limits.raster.unit]).toBe(rules.png);
    expect(limits.svg ? limits.svgLimit.amount * BYTES[limits.svgLimit.unit] : undefined).toBe(rules.svg);
  });

  it('joins the type names and formats sizes in the locale', () => {
    expect(imageTypesText('poster', 'en')).toBe('PNG, JPEG, or WebP');
    expect(formatSize({ amount: 5, unit: 'megabyte' }, 'en')).toBe('5 MB');
  });
});
