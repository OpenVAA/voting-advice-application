/**
 * Unit tests for the states of the device walk: each is a dataset `tests/scripts/device-walk-seed.ts` can seed and the application can read.
 *
 * Run: yarn test:unit:tests deviceWalkStates
 */
import { mergeSettings, StoredSettingsSchema, validateStoredCustomization } from '@openvaa/app-shared';
import { BUILT_IN_TEMPLATES } from '@openvaa/dev-seed';
import { describe, expect, it } from 'vitest';
import { DEVICE_WALK_STATE_NAMES, DEVICE_WALK_STATES, deviceWalkState } from './deviceWalkStates';

/** The poster the writer stores for a template that declares one, as a storage path pair. */
const STORED_POSTER = { path: 'project/branding/poster.png', pathDark: 'project/branding/poster-dark.png' };

/** The settings row a template writes. */
function templateSettings(template: string): Record<string, unknown> {
  return (BUILT_IN_TEMPLATES[template]?.app_settings?.fixed?.[0]?.settings ?? {}) as Record<string, unknown>;
}

describe('DEVICE_WALK_STATES', () => {
  it('holds the states of the checklist', () => {
    expect(DEVICE_WALK_STATE_NAMES).toEqual([
      'front',
      'pages',
      'video',
      'question',
      'ranking',
      'elections',
      'constituency',
      'research'
    ]);
  });

  it.each(DEVICE_WALK_STATE_NAMES)('%s names a registered template', (name) => {
    expect(Object.keys(BUILT_IN_TEMPLATES)).toContain(DEVICE_WALK_STATES[name].template);
  });

  it.each(DEVICE_WALK_STATE_NAMES)("%s's settings are valid over the template's", (name) => {
    const { template, settings = {} } = DEVICE_WALK_STATES[name];
    const parsed = StoredSettingsSchema.safeParse(mergeSettings(templateSettings(template), settings));
    expect(parsed.error?.issues ?? []).toEqual([]);
    // The schema drops some members it refuses instead of failing, so each written value must also come through the parse.
    expect(parsed.data).toMatchObject(settings);
  });

  it.each(DEVICE_WALK_STATE_NAMES)("%s's customization is valid over the stored one", (name) => {
    const stored = { poster: STORED_POSTER };
    const customization = DEVICE_WALK_STATES[name].customization?.(stored) ?? stored;
    expect(customization).toMatchObject(stored);
    expect(() => validateStoredCustomization(customization)).not.toThrow();
  });

  it.each(DEVICE_WALK_STATE_NAMES)("%s changes only questions of the template's", (name) => {
    const { template, questions = {} } = DEVICE_WALK_STATES[name];
    const known = (BUILT_IN_TEMPLATES[template]?.questions?.fixed ?? []).map((question) => question.external_id);
    expect(known).toEqual(expect.arrayContaining(Object.keys(questions)));
  });

  it.each(DEVICE_WALK_STATE_NAMES)('%s opens a path and names no host', (name) => {
    expect(DEVICE_WALK_STATES[name].path).toMatch(/^\/en(\/|\?|$)/);
  });
});

describe('deviceWalkState', () => {
  it('returns the named state', () => {
    expect(deviceWalkState('video')).toBe(DEVICE_WALK_STATES.video);
  });

  it.each(['videos', 'toString', ''])('refuses the unknown name %j and lists the known ones', (name) => {
    expect(() => deviceWalkState(name)).toThrow(
      `unknown state '${name}'; expected one of ${DEVICE_WALK_STATE_NAMES.join(', ')}`
    );
  });
});
