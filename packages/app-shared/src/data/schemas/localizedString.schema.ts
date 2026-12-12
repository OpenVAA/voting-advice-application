import { z } from 'zod';
import type { LocalizedString } from '../localized.type';

/**
 * A localized string as the database stores it: an object keyed by locale.
 */
export const LocalizedStringSchema: z.ZodType<LocalizedString> = z.record(z.string(), z.string());
