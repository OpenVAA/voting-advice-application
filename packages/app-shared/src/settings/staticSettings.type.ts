import type { z } from 'zod';
import type { StaticSettingsSchema } from './staticSettings.schema';

/**
 * The settings compiled into `@openvaa/app-shared`: the values of `staticSettings.ts`, with `instance/staticSettings.json` merged over them by the build when it exists. They cannot change after the build.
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
