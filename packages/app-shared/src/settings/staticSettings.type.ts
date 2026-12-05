import type { z } from 'zod';
import type { StaticSettingsSchema } from './staticSettings.schema';

/**
 *  These settings can only be set by editing the `staticSettings.ts` file and they cannot, thus, change after initialisation.
 *
 * The type is inferred from `StaticSettingsSchema`, which carries the documentation of every member.
 */
export type StaticSettings = z.infer<typeof StaticSettingsSchema>;

/**
 * The colours of one theme, the shape of both `colors.light` and `colors.dark`.
 */
export type ThemeColors = StaticSettings['colors']['light'];

/**
 * Settings shared by every `dataAdapter` variant, readable without narrowing on `type`.
 */
export type DataAdapterBase = Pick<StaticSettings['dataAdapter'], 'pageSize'>;

export type LocalDataAdapter = Extract<StaticSettings['dataAdapter'], { type: 'local' }>;

export type SupabaseDataAdapter = Extract<StaticSettings['dataAdapter'], { type: 'supabase' }>;
