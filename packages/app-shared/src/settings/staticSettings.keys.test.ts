/**
 * The top-level keys of `StaticSettings`: only what is deployment-wide by nature or a default a project overrides. A new key, or one of the removed `dataAdapter` and `publisherLogo` returning, fails here.
 */

import { describe, expect, it } from 'vitest';
import { staticSettings } from './staticSettings';
import { StaticSettingsSchema } from './staticSettings.schema';

const KEYS = ['admin', 'appVersion', 'colors', 'font', 'supportedLocales'];

describe('the top-level keys of StaticSettings', () => {
  it('are exactly the five deployment-wide keys in the schema', () => {
    expect(Object.keys(StaticSettingsSchema.unwrap().shape).sort()).toEqual(KEYS);
  });

  it('are exactly the five deployment-wide keys in the shipped settings', () => {
    expect(Object.keys(staticSettings).sort()).toEqual(KEYS);
  });
});
