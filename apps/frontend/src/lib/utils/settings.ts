import { mergeSettings, StoredSettingsSchema, testConditionVariant } from '@openvaa/app-shared';
import type { DynamicSettings, StaticSettings } from '@openvaa/app-shared';

/**
 * Merge settings over other settings, member by member at every depth: `mergeSettings` from `@openvaa/app-shared` with `skipNullAtRoot`.
 *
 * - Where both sides hold an object, the two are merged member by member, so a member that `additional` does not name keeps the value `target` has.
 * - In every other case the value from `additional` replaces the value from `target` whole. Lists and scalars are therefore never combined: a list in `additional` is the list in the result.
 * - An object at one of the paths of `SETTINGS_REPLACED_WHOLE` is replaced whole as well, so a stored `contestantApp.servedEntityTypes` is the map in the result and no shipped entity type survives beside it.
 * - A member of `additional` whose value is `undefined` is skipped at every depth. A member whose value is `null` is skipped at the root; below the root it replaces the value `target` has.
 * - A key named `__proto__`, `constructor` or `prototype` is never merged.
 *
 * `target` is never mutated and nothing is cloned: every merged level is a new object, and the subtrees `additional` does not touch are shared with `target` by reference. `target` may be a reactive proxy.
 * @param target - The static settings or complete `AppSettings`
 * @param additional - The dynamic or complete settings to add, which may be a deep partial of them
 * @returns Complete `AppSettings`
 */
export function mergeAppSettings(
  target: StaticSettings | AppSettings,
  additional: AppSettings | DynamicSettings
): AppSettings {
  return mergeSettings(target, additional, { skipNullAtRoot: true }) as AppSettings;
}

/**
 * Build the INITIAL effective `AppSettings` value for `appContext`'s `$state`, folding in the DB override synchronously.
 *
 * This is the pure, server-and-client-safe init merge used at `$state` init so the server-rendered HTML already carries the DB override (no post-hydration default→override flash). The DB override is applied only when it exists and is not an `Error` (a failed loader result); otherwise the base static∪dynamic merge is returned unchanged.
 *
 * With `testCondition`, the variant of that condition in the stored `testConditions` is merged over the stored layer as `mergeAppSettings` merges (lists replace whole), and that layer is validated with `StoredSettingsSchema` before it is used. A name the stored layer does not define, or a layer that fails the schema, leaves the result as it is without a condition. The variant applies to the page settings only: route loads that merge settings on their own call this without a condition (see phase 228).
 *
 * Internal helper (K1-compliant — not a renamed public symbol); it exists so the SSR-init merge can be unit-asserted without a running dev server.
 *
 * @param staticSettings - The static (hardcoded) settings
 * @param dynamicSettings - The dynamic (build-time) settings
 * @param dbData - The DB-sourced `page.data.appSettingsData` (or `Error`/`undefined`)
 * @param testCondition - The name of the active test condition, if any
 * @returns The merged `AppSettings` including the DB override, and the condition's variant, when present
 */
export function mergeInitialAppSettings(
  staticSettings: StaticSettings,
  dynamicSettings: DynamicSettings,
  dbData: DynamicSettings | Error | undefined,
  testCondition?: string
): AppSettings {
  const base = mergeAppSettings(staticSettings, dynamicSettings);
  if (!dbData || dbData instanceof Error) return base;
  return mergeAppSettings(base, withTestCondition(dbData, testCondition) ?? dbData);
}

/**
 * The stored settings layer with a test condition's variant merged in, when the layer defines the condition and the result passes the stored schema.
 *
 * `notifications` is left out of the check: the data provider hands its titles and contents over localised into strings, which the schema's locale objects refuse, and it has validated them before localising.
 * @param dbData - The stored settings layer.
 * @param testCondition - The condition name, if any.
 * @returns The layer with the variant, or `undefined` when no variant applies.
 */
function withTestCondition(dbData: DynamicSettings, testCondition: string | undefined): DynamicSettings | undefined {
  const variant = testConditionVariant({ conditions: dbData.testConditions, name: testCondition });
  if (variant === undefined) return undefined;
  // reason: a variant is a deep partial of the dynamic settings, as the stored layer itself is, and the merge keeps the layer's shape.
  const layer = mergeSettings(dbData, variant) as DynamicSettings;
  const { notifications: _notifications, ...checked } = layer;
  return StoredSettingsSchema.safeParse(checked).success ? layer : undefined;
}
