import { dynamicSettings, StoredSettingsSchema } from '@openvaa/app-shared';
import { describe, expect, expectTypeOf, it } from 'vitest';
import type { DynamicSettings, StoredSettings } from '@openvaa/app-shared';

/**
 * The stored schema of `app_settings.settings` and the settings type are written separately, so these tests hold them equal for the per-project `analytics`, `mail` and `admin` members.
 *
 * The type-level assertions live in the frontend because `@openvaa/app-shared`'s `tsconfig.json` excludes its own test files, so an `expectTypeOf` there is never type-checked. `svelte-check` (`yarn workspace @openvaa/frontend typecheck`) checks this file, and that is where a drift fails: vitest erases the types and passes either way.
 */
describe('the stored settings schema matches the settings type', () => {
  it('has the same analytics members', () => {
    expectTypeOf<NonNullable<StoredSettings['analytics']>>().toEqualTypeOf<Partial<DynamicSettings['analytics']>>();
  });

  it('has the same mail members', () => {
    expectTypeOf<NonNullable<StoredSettings['mail']>>().toEqualTypeOf<Partial<DynamicSettings['mail']>>();
  });

  it('has the same contact members, the stored email being optional', () => {
    expectTypeOf<NonNullable<StoredSettings['admin']>>().toEqualTypeOf<
      Partial<NonNullable<DynamicSettings['admin']>>
    >();
  });
});

describe('a project that stores none of the per-project keys', () => {
  it('parses, and runs on the shipped defaults: analytics on, the modes and the sender name from the deployment, no project contact', () => {
    expect(StoredSettingsSchema.safeParse({}).success).toBe(true);
    expect(dynamicSettings.analytics).toEqual({ trackEvents: false, enabled: true });
    expect('consentMode' in dynamicSettings.analytics).toBe(false);
    expect('visitIdMode' in dynamicSettings.analytics).toBe(false);
    expect(dynamicSettings.mail).toEqual({});
    expect('admin' in dynamicSettings).toBe(false);
  });
});

describe('appVersion is deployment-wide', () => {
  it('is a member of neither the stored settings nor the dynamic settings type', () => {
    expectTypeOf<'appVersion' extends keyof StoredSettings ? true : false>().toEqualTypeOf<false>();
    expectTypeOf<'appVersion' extends keyof DynamicSettings ? true : false>().toEqualTypeOf<false>();
  });

  it('is refused as an unknown key by the strict stored settings schema', () => {
    expect(StoredSettingsSchema.safeParse({ appVersion: { version: 2 } }).success).toBe(false);
  });
});
