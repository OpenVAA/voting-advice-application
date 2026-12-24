import { isPlainObject } from '@openvaa/app-shared';
import type { StoredSettings } from '@openvaa/app-shared';

/** The stored `analytics` member of a project's settings. */
type StoredAnalytics = NonNullable<StoredSettings['analytics']>;

/**
 * Keep a project's analytics off when its stored switch is not on, whatever became of the switch's siblings in the parse.
 *
 * `StoredSettingsSchema` validates `analytics` as one object, so a single refused member leaves no parsed `analytics` at all, and the shipped switch, which is on, would apply. A stored `enabled` that is present and not `true` therefore answers `enabled: false` over whatever the parse kept: a valid `false` beside a refused sibling, and a value of its own that is not a boolean, both fail closed. An absent or `null` switch is nothing stored, and the parsed value is answered unchanged.
 * @param raw - The unvalidated `analytics` value, as stored or as `get_public_app_settings` answers it.
 * @param parsed - What the parse kept of it, `undefined` when it kept nothing.
 * @returns The parsed value, with `enabled: false` when the stored switch is not on.
 */
export function holdAnalyticsSwitch(raw: unknown, parsed: StoredAnalytics | undefined): StoredAnalytics | undefined {
  if (!isPlainObject(raw) || raw.enabled == null || raw.enabled === true) return parsed;
  return { ...parsed, enabled: false };
}
