/**
 * Every built-in template's `contestantApp` settings root.
 *
 * Each entry of `BUILT_IN_TEMPLATES` states the whole root in `app_settings.fixed[0].settings`: the question settings and the served entity types, each with its registration modes. The root is parsed through `StoredSettingsSchema` and the parsed value equals the declaration, so a template names no value twice and lists every value in canonical order.
 *
 * A template with no settings fragment fails by name. The one exception is named in {@link WRITES_NO_SETTINGS}: a template that must leave its project's settings as they are, which is checked to write no settings row at all.
 *
 * contract: pure shape assertions. No Supabase imports.
 */

import { dynamicSettings, StoredSettingsSchema } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { BUILT_IN_TEMPLATES } from '../../src';
import { MINIMAL_BASE_APP_SETTINGS } from '../../src/templates/e2e/perm/shared';

type FragmentView = { fixed?: Array<Record<string, unknown>> };
type ContestantAppRoot = {
  questions?: Record<string, unknown>;
  nominations?: Record<string, unknown>;
  servedEntityTypes?: Record<string, unknown>;
};

/**
 * Templates seeded into a project whose settings must not change, so they write no settings row. `load-served` seeds the load test's data into the project a deployment serves.
 */
const WRITES_NO_SETTINGS = new Set(['load-served']);

const TEMPLATE_NAMES = Object.keys(BUILT_IN_TEMPLATES).filter((name) => !WRITES_NO_SETTINGS.has(name));
const checked = new Set<string>();

/**
 * The served entity types, with their registration modes, each dataset family declares. The E2E base dataset serves both types, the perm family keeps the single-type app, and the two differ on purpose. Three perm datasets are each a family of their own, because an organization's editor signs in on them: `perm-organization-editing`, `perm-unnominated-entities` and `perm-contestant-nominations` serve both types.
 */
const SERVED_BY_FAMILY = {
  default: {
    title: 'serves both entity types, with email and code registration for both',
    servedEntityTypes: {
      candidate: { registrationModes: ['email', 'code'] },
      organization: { registrationModes: ['email', 'code'] }
    }
  },
  'e2e/base': {
    title: 'serves both entity types, with email and code registration for both',
    servedEntityTypes: {
      candidate: { registrationModes: ['email', 'code'] },
      organization: { registrationModes: ['email', 'code'] }
    }
  },
  'perm-organization-editing': {
    title: 'serves both entity types, with email and code registration for candidates and none for organizations',
    servedEntityTypes: {
      candidate: { registrationModes: ['email', 'code'] },
      organization: { registrationModes: [] }
    }
  },
  'perm-unnominated-entities': {
    title: 'serves both entity types, with email and code registration for candidates and none for organizations',
    servedEntityTypes: {
      candidate: { registrationModes: ['email', 'code'] },
      organization: { registrationModes: [] }
    }
  },
  'perm-contestant-nominations': {
    title: 'serves both entity types, with email and code registration for candidates and none for organizations',
    servedEntityTypes: {
      candidate: { registrationModes: ['email', 'code'] },
      organization: { registrationModes: [] }
    }
  },
  perm: {
    title: 'serves candidates only, with email and code registration',
    servedEntityTypes: { candidate: { registrationModes: ['email', 'code'] } }
  }
};

function familyOf(name: string): keyof typeof SERVED_BY_FAMILY {
  return name === 'default' ||
    name === 'e2e/base' ||
    name === 'perm-organization-editing' ||
    name === 'perm-unnominated-entities' ||
    name === 'perm-contestant-nominations'
    ? name
    : 'perm';
}

/**
 * The settings object a built-in template writes, or an error that names the template.
 */
function settingsOf(name: string): Record<string, unknown> {
  const fragment = (BUILT_IN_TEMPLATES[name] as unknown as Record<string, unknown>).app_settings as
    FragmentView | undefined;
  const settings = fragment?.fixed?.[0]?.settings;
  if (settings == null || typeof settings !== 'object' || Array.isArray(settings))
    throw new Error(`built-in template '${name}' has no app_settings.fixed[0].settings object`);
  return settings as Record<string, unknown>;
}

function rootOf(name: string): ContestantAppRoot {
  return (settingsOf(name).contestantApp ?? {}) as ContestantAppRoot;
}

function sortedKeys(value: unknown): string {
  return value != null && typeof value === 'object' ? Object.keys(value).sort().join(',') : '';
}

describe.each(TEMPLATE_NAMES)('BUILT_IN_TEMPLATES[%s] — the contestantApp root', (name) => {
  it('states every key of the default contestantApp root and of its question and nomination settings', () => {
    checked.add(name);
    const root = rootOf(name);
    const wholeRootMessage =
      'every built-in states the whole contestantApp root (see the file docblock); a key added to dynamicSettings.contestantApp must be stated here too';
    expect(sortedKeys(root), wholeRootMessage).toBe(sortedKeys(dynamicSettings.contestantApp));
    expect(sortedKeys(root.questions), wholeRootMessage).toBe(sortedKeys(dynamicSettings.contestantApp.questions));
    expect(sortedKeys(root.nominations), wholeRootMessage).toBe(sortedKeys(dynamicSettings.contestantApp.nominations));
  });

  it('is accepted by the stored-settings schema and equals what the schema reads back', () => {
    const root = rootOf(name);
    const result = StoredSettingsSchema.safeParse({ contestantApp: root });
    expect(result.success).toBe(true);
    expect(result.data?.contestantApp).toEqual(root);
  });

  const served = SERVED_BY_FAMILY[familyOf(name)];

  it(served.title, () => {
    const root = rootOf(name);
    expect(root.servedEntityTypes).toEqual(served.servedEntityTypes);
  });
});

describe.each([...WRITES_NO_SETTINGS])('BUILT_IN_TEMPLATES[%s] — no settings row', (name) => {
  it('is registered and writes no settings row', () => {
    checked.add(name);
    expect(BUILT_IN_TEMPLATES[name]).toBeDefined();
    expect((BUILT_IN_TEMPLATES[name] as unknown as Record<string, unknown>).app_settings).toEqual({ count: 0 });
  });
});

describe('BUILT_IN_TEMPLATES — the contestantApp root across the registry', () => {
  it('is checked in every built-in template', () => {
    expect(checked.size).toBeGreaterThan(0);
    expect(checked.size).toBe(Object.keys(BUILT_IN_TEMPLATES).length);
  });

  it('the minimal perm settings serve candidates only while the E2E base serves both types, on purpose', () => {
    const minimal = ((MINIMAL_BASE_APP_SETTINGS as Record<string, unknown>).contestantApp ?? {}) as ContestantAppRoot;
    const base = rootOf('e2e/base').servedEntityTypes ?? {};
    expect(Object.keys(minimal.servedEntityTypes ?? {})).toEqual(['candidate']);
    expect(Object.keys(base)).toEqual(['candidate', 'organization']);
    expect(minimal.servedEntityTypes?.candidate).toEqual(base.candidate);
  });

  it('perm-hide-hero hides the hero and keeps the served entity types of the minimal base', () => {
    const root = rootOf('perm-hide-hero');
    const reference = ((MINIMAL_BASE_APP_SETTINGS as Record<string, unknown>).contestantApp ?? {}) as ContestantAppRoot;
    expect(root.questions).toEqual({ hideHero: true, hideVideo: false });
    expect(root.servedEntityTypes).toEqual({ candidate: { registrationModes: ['email', 'code'] } });
    expect(root.servedEntityTypes).toEqual(reference.servedEntityTypes);
  });
});
