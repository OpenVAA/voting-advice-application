import { StoredSettingsSchema } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import {
  APP_SETTING_FIELDS,
  featuresOfGroup,
  groupOf,
  keyOf,
  SETTINGS_GROUPS,
  SETTINGS_WITHOUT_FIELD
} from './settingsFields';

/** A zod schema as far as this file walks it. */
type Schema = {
  shape?: Record<string, Schema>;
  unwrap?: () => Schema;
  def: { type: string; in?: Schema; innerType?: Schema };
};

/** The paths of the members of a schema that hold a value rather than members of their own. */
function leavesOf(schema: Schema, path: Array<string> = []): Array<string> {
  let inner = schema;
  while (!inner.shape && (inner.def.innerType ?? inner.def.in)) inner = (inner.def.innerType ?? inner.def.in)!;
  if (!inner.shape) return [path.join('.')];
  return Object.entries(inner.shape).flatMap(([key, member]) => leavesOf(member, [...path, key]));
}

const leaves = leavesOf(StoredSettingsSchema as unknown as Schema);
const keys = APP_SETTING_FIELDS.map(keyOf);

/** Whether one path is the other or lies under it. */
function within(path: string, root: string): boolean {
  return path === root || path.startsWith(`${root}.`);
}

describe('the settings the Admin App edits', () => {
  it('has a field, or a stated reason for none, for every member of the stored settings', () => {
    expect(leaves.length).toBeGreaterThan(40);
    const missing = leaves.filter(
      (leaf) =>
        !keys.some((key) => within(leaf, key) || within(key, leaf)) &&
        !Object.keys(SETTINGS_WITHOUT_FIELD).some((root) => within(leaf, root))
    );
    expect(missing).toEqual([]);
  });

  it('names no member that the stored settings do not have', () => {
    expect(keys.filter((key) => !leaves.some((leaf) => within(leaf, key) || within(key, leaf)))).toEqual([]);
    expect(Object.keys(SETTINGS_WITHOUT_FIELD).filter((root) => !leaves.includes(root))).toEqual([]);
  });

  it('has every field once', () => {
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(SETTINGS_GROUPS.map(({ id }) => id)).size).toBe(SETTINGS_GROUPS.length);
  });
});

it('offers no second factor by choice, which a user of the Contestant App cannot set up', () => {
  const field = APP_SETTING_FIELDS.find((field) => keyOf(field) === 'access.contestantSecondFactor');
  expect(Object.keys(field?.options ?? {})).toEqual(['off', 'required']);
});

describe('featuresOfGroup', () => {
  it.each([
    ['access', ['identity_provider']],
    ['header', ['hide_credit']],
    ['contact', []]
  ])('answers for %s the features %j', (id, features) => {
    expect(featuresOfGroup(groupOf(id)!)).toEqual(features);
  });
});
