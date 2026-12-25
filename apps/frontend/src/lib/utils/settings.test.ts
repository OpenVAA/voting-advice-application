import { dynamicSettings, staticSettings } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { mergeAppSettings, mergeInitialAppSettings } from './settings';
import type { DynamicSettings, StaticSettings } from '@openvaa/app-shared';

/**
 * Stored settings as a loader hands them over: a deep partial of the settings, typed as the merge's second parameter.
 */
function stored(value: unknown): DynamicSettings {
  return value as DynamicSettings;
}

/**
 * The contract of `mergeAppSettings`: plain objects merge member by member at every depth, lists and scalars are replaced whole, a nullish root is skipped, and `target` is never mutated.
 *
 * The cases use small representative objects cast to the public types where the shape does not matter, and the shipped `staticSettings` and `dynamicSettings` where a shipped default is the thing asserted.
 */
describe('mergeAppSettings', () => {
  it('adds the roots of additional that target lacks', () => {
    const target = { colors: { primary: 'red' }, locales: ['en'] } as unknown as StaticSettings;
    const additional = { matching: { algorithm: 'manhattan' } } as unknown as DynamicSettings;

    const result = mergeAppSettings(target, additional);

    expect(result).toEqual({
      colors: { primary: 'red' },
      locales: ['en'],
      matching: { algorithm: 'manhattan' }
    });
  });

  it('does not mutate the target object, and returns a different object', () => {
    const target = { colors: { primary: 'red' }, locales: ['en'] } as unknown as StaticSettings;
    const targetSnapshot = JSON.parse(JSON.stringify(target));
    const additional = { colors: { secondary: 'green' }, matching: { algorithm: 'manhattan' } };

    const result = mergeAppSettings(target, stored(additional));

    expect(target).toEqual(targetSnapshot);
    expect(result).not.toBe(target);
  });

  it('does not mutate a nested object of the target that it merges into', () => {
    const base = mergeAppSettings(staticSettings, dynamicSettings);
    const snapshot = JSON.parse(JSON.stringify(base));

    const result = mergeAppSettings(
      base,
      stored({ access: { underMaintenance: true }, results: { sections: ['candidate'] } })
    );

    expect(JSON.parse(JSON.stringify(base))).toEqual(snapshot);
    expect(result.access).not.toBe(base.access);
    expect(result.results).not.toBe(base.results);
  });

  it('shares a subtree the source does not touch, by reference', () => {
    const base = mergeAppSettings(staticSettings, dynamicSettings);

    const result = mergeAppSettings(base, stored({ access: { underMaintenance: true } }));

    expect(result.entityDetails).toBe(base.entityDetails);
    expect(result.contestantApp).toBe(base.contestantApp);
    expect(result.results.cardContents).toBe(base.results.cardContents);
  });

  it('skips a root whose value is null or undefined', () => {
    const target = { colors: { primary: 'red' }, locales: ['en'] } as unknown as StaticSettings;
    const additional = {
      colors: null,
      locales: undefined,
      matching: { algorithm: 'manhattan' }
    } as unknown as DynamicSettings;

    const result = mergeAppSettings(target, additional) as unknown as Record<string, unknown>;

    expect(result.colors).toEqual({ primary: 'red' });
    expect(result.locales).toEqual(['en']);
    expect(result.matching).toEqual({ algorithm: 'manhattan' });
  });

  it('merges a root member by member: the members additional does not name survive', () => {
    const target = { colors: { primary: 'red', secondary: 'green' } } as unknown as StaticSettings;
    const additional = { colors: { primary: 'blue' } } as unknown as DynamicSettings;

    const result = mergeAppSettings(target, additional) as unknown as Record<string, unknown>;

    expect(result.colors).toEqual({ primary: 'blue', secondary: 'green' });
  });

  it('keeps the shipped `questions` when the stored `contestantApp` root does not carry it', () => {
    const result = mergeInitialAppSettings(
      staticSettings,
      dynamicSettings,
      stored({
        contestantApp: {
          servedEntityTypes: { candidate: { registrationModes: [] }, organization: { registrationModes: [] } }
        }
      })
    );

    expect(result.contestantApp.questions).toEqual(dynamicSettings.contestantApp.questions);
    expect(result.contestantApp.servedEntityTypes).toEqual({
      candidate: { registrationModes: [] },
      organization: { registrationModes: [] }
    });
  });

  it('keeps the shipped siblings three levels down when one nested member is stored', () => {
    const result = mergeInitialAppSettings(
      staticSettings,
      dynamicSettings,
      stored({ contestantApp: { questions: { hideHero: true } } })
    );

    expect(result.contestantApp).toEqual({
      questions: { hideHero: true, hideVideo: dynamicSettings.contestantApp.questions.hideVideo },
      nominations: dynamicSettings.contestantApp.nominations,
      servedEntityTypes: dynamicSettings.contestantApp.servedEntityTypes
    });
  });

  it('replaces a list whole and never unions it', () => {
    const result = mergeInitialAppSettings(
      staticSettings,
      dynamicSettings,
      stored({ results: { sections: ['organization'] } })
    );

    expect(dynamicSettings.results.sections).toEqual(['candidate', 'organization']);
    expect(result.results.sections).toEqual(['organization']);
  });

  it('replaces the served entity types whole, so that no shipped type survives beside the stored ones', () => {
    const result = mergeInitialAppSettings(
      staticSettings,
      dynamicSettings,
      stored({ contestantApp: { servedEntityTypes: { organization: { registrationModes: ['email'] } } } })
    );

    expect(dynamicSettings.contestantApp.servedEntityTypes).toEqual({ candidate: { registrationModes: [] } });
    expect(result.contestantApp.servedEntityTypes).toEqual({ organization: { registrationModes: ['email'] } });
    expect(result.contestantApp.questions).toEqual(dynamicSettings.contestantApp.questions);
  });

  it('replaces stored served entity types whole when another stored value is merged over them', () => {
    const both = mergeInitialAppSettings(
      staticSettings,
      dynamicSettings,
      stored({
        contestantApp: {
          servedEntityTypes: { candidate: { registrationModes: ['code'] }, organization: { registrationModes: [] } }
        }
      })
    );

    const result = mergeAppSettings(
      both,
      stored({ contestantApp: { servedEntityTypes: { candidate: { registrationModes: ['email'] } } } })
    );

    expect(result.contestantApp.servedEntityTypes).toEqual({ candidate: { registrationModes: ['email'] } });
  });

  it('replaces a stored list with a shorter one, down to empty', () => {
    const withModes = mergeInitialAppSettings(
      staticSettings,
      dynamicSettings,
      stored({
        contestantApp: {
          servedEntityTypes: { candidate: { registrationModes: ['identity_provider', 'email', 'code'] } }
        }
      })
    );

    const result = mergeAppSettings(
      withModes,
      stored({ contestantApp: { servedEntityTypes: { candidate: { registrationModes: [] } } } })
    );

    expect(result.contestantApp.servedEntityTypes.candidate?.registrationModes).toEqual([]);
  });

  it('lets a stored object win over a shipped null, without throwing', () => {
    expect(dynamicSettings.notifications.voterApp).toBeNull();

    const result = mergeInitialAppSettings(
      staticSettings,
      dynamicSettings,
      stored({ notifications: { voterApp: { show: false } } })
    );

    expect(result.notifications.voterApp).toEqual({ show: false });
    expect(result.notifications.contestantApp).toBeNull();
  });

  it('skips a nested undefined, so it does not erase the value beneath it', () => {
    const result = mergeInitialAppSettings(
      staticSettings,
      dynamicSettings,
      stored({
        contestantApp: { questions: undefined, servedEntityTypes: undefined },
        access: { underMaintenance: undefined }
      })
    );

    expect(result.contestantApp).toEqual(dynamicSettings.contestantApp);
    expect(result.access.underMaintenance).toBe(dynamicSettings.access.underMaintenance);
  });

  it('lets a nested null replace the value beneath it', () => {
    const withNotification = mergeInitialAppSettings(
      staticSettings,
      dynamicSettings,
      stored({ notifications: { voterApp: { show: true } } })
    );

    const result = mergeAppSettings(withNotification, stored({ notifications: { voterApp: null } }));

    expect(result.notifications.voterApp).toBeNull();
  });

  it('answers a value deep-equal to the target for the stored value `{}`', () => {
    const base = mergeAppSettings(staticSettings, dynamicSettings);

    const result = mergeAppSettings(base, stored({}));

    expect(result).toEqual(base);
    expect(result).not.toBe(base);
  });

  it('merges an Error passed as the source as nothing', () => {
    const base = mergeAppSettings(staticSettings, dynamicSettings);

    const result = mergeAppSettings(base, stored(new Error('the settings failed to load')));

    expect(result).toEqual(base);
  });

  it.each(['__proto__', 'constructor', 'prototype'])('skips a source key named %s at the root', (key) => {
    const base = mergeAppSettings(staticSettings, dynamicSettings);
    // Parsed from JSON so that `__proto__` is an own key of the source, as it is in a stored value.
    const additional = JSON.parse(`{ "${key}": { "polluted": true }, "access": { "underMaintenance": true } }`);

    const result = mergeAppSettings(base, stored(additional));

    expect(Object.hasOwn(result, key)).toBe(false);
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(result.access.underMaintenance).toBe(true);
  });

  it.each(['__proto__', 'constructor', 'prototype'])('skips a source key named %s inside a merged root', (key) => {
    const base = mergeAppSettings(staticSettings, dynamicSettings);
    const additional = JSON.parse(`{ "access": { "${key}": { "polluted": true }, "underMaintenance": true } }`);

    const result = mergeAppSettings(base, stored(additional));

    expect(Object.hasOwn(result.access, key)).toBe(false);
    expect(Object.getPrototypeOf(result.access)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(result.access.underMaintenance).toBe(true);
    expect(result.access.contestantApp).toBe(dynamicSettings.access.contestantApp);
  });
});

/**
 * SSR-init assertion. `appContext` folds the DB override into the INITIAL `$state` value via `mergeInitialAppSettings` (read synchronously from `page.data.appSettingsData`). Because the merge happens at init — NOT in an `$effect` (which never runs on the server) — the server-rendered HTML already carries the DB override (no post-hydration default→override flash).
 *
 * These assertions are the unit-level equivalent of asserting `initialMergeIncludedDbOverride === true` in a browser: they pass through the same pure init-merge the `$state(...)` declaration calls, with NO `$effect` flush, and prove a sentinel DB-override value is present in the initial value. They FAIL if the merge is reverted to `$effect`-only (because then `mergeInitialAppSettings` would no longer apply `dbData` and the sentinel would be absent).
 */
describe('mergeInitialAppSettings (SSR-init DB-override merge)', () => {
  const staticPart = { colors: { primary: 'red' }, logo: 'default-logo' } as unknown as StaticSettings;
  const dynamicPart = { matching: { algorithm: 'manhattan' } } as unknown as DynamicSettings;

  it('includes a sentinel DB override in the INITIAL value (no $effect needed)', () => {
    // SENTINEL override — distinguishable from both static + dynamic defaults.
    const dbData = { colors: { primary: 'SENTINEL_DB_COLOR' }, logo: 'SENTINEL_DB_LOGO' } as unknown as DynamicSettings;

    const initial = mergeInitialAppSettings(staticPart, dynamicPart, dbData) as unknown as Record<string, unknown>;

    // The DB override IS present in the initial (server/init) value.
    expect(initial.colors).toEqual({ primary: 'SENTINEL_DB_COLOR' });
    expect(initial.logo).toBe('SENTINEL_DB_LOGO');
    // The non-overridden static∪dynamic base is still merged in.
    expect(initial.matching).toEqual({ algorithm: 'manhattan' });
  });

  it('returns the base static∪dynamic merge when dbData is undefined (no DB override available)', () => {
    const initial = mergeInitialAppSettings(staticPart, dynamicPart, undefined) as unknown as Record<string, unknown>;

    expect(initial.colors).toEqual({ primary: 'red' });
    expect(initial.logo).toBe('default-logo');
    expect(initial.matching).toEqual({ algorithm: 'manhattan' });
  });

  it('returns the base merge when dbData is an Error (failed loader result) — does not apply the override', () => {
    const dbData = new Error('appSettingsData load failed') as unknown as DynamicSettings | Error;

    const initial = mergeInitialAppSettings(staticPart, dynamicPart, dbData) as unknown as Record<string, unknown>;

    // Error result must NOT pollute the initial value — base merge only.
    expect(initial.colors).toEqual({ primary: 'red' });
    expect(initial.logo).toBe('default-logo');
  });

  it('does not mutate the static target (purity preserved through the init merge)', () => {
    const target = { colors: { primary: 'red' } } as unknown as StaticSettings;
    const snapshot = JSON.parse(JSON.stringify(target));
    const dbData = { colors: { primary: 'SENTINEL_DB_COLOR' } } as unknown as DynamicSettings;

    mergeInitialAppSettings(target, dynamicPart, dbData);

    expect(target).toEqual(snapshot);
  });
});

describe('mergeInitialAppSettings with a test condition', () => {
  /** A stored layer with a sections list and two conditions. */
  const dbData = stored({
    results: { sections: ['candidate', 'organization'] },
    testConditions: {
      B: { results: { sections: ['organization'] } },
      M: { matching: { minimumAnswers: 2 } }
    }
  });

  it("merges the named condition's variant over the settings, replacing a list whole", () => {
    expect(mergeInitialAppSettings(staticSettings, dynamicSettings, dbData, 'B').results.sections).toEqual([
      'organization'
    ]);
  });

  it('changes only the members the variant names', () => {
    const base = mergeInitialAppSettings(staticSettings, dynamicSettings, dbData);
    const withCondition = mergeInitialAppSettings(staticSettings, dynamicSettings, dbData, 'M');
    expect(withCondition.matching.minimumAnswers).toBe(2);
    expect({ ...withCondition, matching: base.matching }).toEqual(base);
    expect(withCondition.matching).toEqual({ ...base.matching, minimumAnswers: 2 });
  });

  it.each([
    ['an unknown name', dbData, 'C'],
    ['no name', dbData, undefined],
    ['no conditions map', stored({ results: { sections: ['candidate'] } }), 'B'],
    ['an Error payload', new Error('load failed'), 'B'],
    ['no payload', undefined, 'B']
  ])('returns the result without a condition for %s', (_, data, name) => {
    expect(mergeInitialAppSettings(staticSettings, dynamicSettings, data, name)).toEqual(
      mergeInitialAppSettings(staticSettings, dynamicSettings, data)
    );
  });

  it("replaces the stored served entity types whole, so a type the variant leaves out isn't served", () => {
    const served = stored({
      contestantApp: {
        servedEntityTypes: { candidate: { registrationModes: ['code'] }, organization: { registrationModes: [] } }
      },
      testConditions: {
        O: { contestantApp: { servedEntityTypes: { organization: { registrationModes: ['email'] } } } }
      }
    });

    const result = mergeInitialAppSettings(staticSettings, dynamicSettings, served, 'O');

    expect(result.contestantApp.servedEntityTypes).toEqual({ organization: { registrationModes: ['email'] } });
  });

  it('keeps the stored conditions map, which a variant cannot name', () => {
    const merged = mergeInitialAppSettings(staticSettings, dynamicSettings, dbData, 'B');
    expect(merged.testConditions).toEqual(dbData.testConditions);
  });

  it('does not apply a variant whose merge with the stored layer fails the stored schema', () => {
    const data = stored({ testConditions: { S: { survey: { showIn: ['resultsPopup'] } } } });
    expect(mergeInitialAppSettings(staticSettings, dynamicSettings, data, 'S')).toEqual(
      mergeInitialAppSettings(staticSettings, dynamicSettings, data)
    );
  });

  it("merges a variant's notification texts with the stored ones language by language", () => {
    const data = stored({
      notifications: { voterApp: { show: true, title: { en: 'Hello', fi: 'Moi' }, content: { fi: 'Teksti' } } },
      testConditions: { M: { matching: { minimumAnswers: 2 }, notifications: { voterApp: { title: { en: 'Hi' } } } } }
    });
    const merged = mergeInitialAppSettings(staticSettings, dynamicSettings, data, 'M');
    expect(merged.matching.minimumAnswers).toBe(2);
    expect(merged.notifications.voterApp).toEqual({
      show: true,
      title: { en: 'Hi', fi: 'Moi' },
      content: { fi: 'Teksti' }
    });
  });

  it('keeps the analytics switch and modes the project stores, and none it does not store, whatever a variant sets', () => {
    const variant = { analytics: { trackEvents: true, enabled: true, consentMode: 'free', visitIdMode: 'memory' } };
    const storing = stored({ analytics: { enabled: false, consentMode: 'gated' }, testConditions: { F: variant } });
    expect(mergeInitialAppSettings(staticSettings, dynamicSettings, storing, 'F').analytics).toEqual({
      ...dynamicSettings.analytics,
      trackEvents: true,
      enabled: false,
      consentMode: 'gated'
    });
    const storingNone = stored({ testConditions: { F: variant } });
    expect(mergeInitialAppSettings(staticSettings, dynamicSettings, storingNone, 'F').analytics).toEqual({
      ...dynamicSettings.analytics,
      trackEvents: true
    });
  });

  it('keeps a contestant editing lock whatever a variant sets', () => {
    const locked = stored({
      access: { contestantEditing: 'locked' },
      testConditions: { E: { access: { contestantEditing: 'open' } } }
    });
    expect(mergeInitialAppSettings(staticSettings, dynamicSettings, locked, 'E').access.contestantEditing).toBe(
      'locked'
    );
  });

  it('applies a variant that sets a complete survey', () => {
    const survey = { linkTemplate: 'https://survey.example.org/?s={sessionId}', showIn: ['resultsPopup'] };
    const data = stored({ testConditions: { S: { survey } } });
    expect(mergeInitialAppSettings(staticSettings, dynamicSettings, data, 'S').survey).toEqual(survey);
  });
});

/**
 * The `access.underMaintenance` fail-safe.
 *
 * `+layout.svelte` must not derive `underMaintenance` from the RAW loader payload — the DB column alone — with the shipped default duplicated inline as `?? false`. A malformed settings column never becomes an `Error`; partial-preserve degrades it to `{}`, `isValidResult(…, { allowEmpty: true })` accepts that, and an inline default would then resolve the gate to OFF. So a malformed column could silently UN-maintenance a deployment whose build-time `dynamicSettings` had declared `underMaintenance: true`. Nothing would be observably broken, because the duplicate coincides with the shipped default — which is exactly why only a fail-safe-direction assertion catches it.
 *
 * These cases assert the merge behaviour the layout reads. They are paired with the source-level case below, which is what binds them to the layout: the merge resolves fail-safe on its own, so a merge-only assertion would stay green against a layout that bypassed it and would prove nothing.
 */
describe('access.underMaintenance fail-safe (the value the maintenance gate reads)', () => {
  const staticPart = { colors: { primary: 'red' } } as unknown as StaticSettings;
  const maintenanceOn = { access: { contestantApp: true, underMaintenance: true } } as unknown as DynamicSettings;
  const maintenanceOff = { access: { contestantApp: true, underMaintenance: false } } as unknown as DynamicSettings;

  it('resolves ON when the build-time settings declare maintenance and the stored column is malformed', () => {
    // A malformed `access` member is dropped whole by partial-preserve, so the column reaches the layout as `{}`.
    const malformedColumn = {} as unknown as DynamicSettings;

    const merged = mergeInitialAppSettings(staticPart, maintenanceOn, malformedColumn);

    // The fail-safe direction: the build-time value survives a column that carries nothing usable.
    expect(merged.access?.underMaintenance).toBe(true);
    // And the mechanism of the defect, pinned: reading the RAW payload with an inline default yields the UN-safe answer from the very same inputs. A derivation written as `validity.appSettingsData.access?.underMaintenance ?? false` yields exactly this value.
    const asTheRawPayloadReadWouldResolveIt =
      (malformedColumn as { access?: { underMaintenance?: boolean } }).access?.underMaintenance ?? false;
    expect(asTheRawPayloadReadWouldResolveIt).toBe(false);
  });

  it('resolves ON when the build-time settings declare maintenance and the column is absent entirely', () => {
    const merged = mergeInitialAppSettings(staticPart, maintenanceOn, undefined);

    expect(merged.access?.underMaintenance).toBe(true);
  });

  it('lets an explicit column value override the build-time one (the override layer still overrides)', () => {
    const merged = mergeInitialAppSettings(staticPart, maintenanceOn, maintenanceOff);

    expect(merged.access?.underMaintenance).toBe(false);
  });

  it('resolves OFF when the build-time settings declare no maintenance and there is no column', () => {
    const merged = mergeInitialAppSettings(staticPart, maintenanceOff, undefined);

    expect(merged.access?.underMaintenance).toBe(false);
  });
});

/**
 * The source-level half of the same assertion: that the root layout actually READS the merged value.
 *
 * Stable anchor, deliberately NOT a line citation: the derivation is the `const underMaintenance = $derived(...)` declaration in `apps/frontend/src/routes/+layout.svelte`. Line ranges move on every edit; the identifier does not.
 *
 * It lives in this file rather than beside the component because the merge is the thing under test — `+layout.svelte` is a route component with no unit harness, and the merge-behaviour cases above are green whatever the layout reads. This case is what makes them mean something: it is the assertion that flips when the derivation's SOURCE changes.
 */
describe('the root layout reads the merged settings for the maintenance gate', () => {
  it('derives underMaintenance from the merged appSettings alias, not from the raw loader payload', async () => {
    const { existsSync, readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    // Resolved from the working directory rather than from `import.meta.url`: vitest serves modules over an http origin, so `import.meta.url` is not a `file:` URL here. Both candidates are tried and the miss is asserted, so a cwd change fails this case loudly instead of silently skipping it.
    const candidates = ['src/routes/+layout.svelte', 'apps/frontend/src/routes/+layout.svelte'].map((rel) =>
      resolve(process.cwd(), rel)
    );
    const layoutPath = candidates.find((candidate) => existsSync(candidate));
    expect(layoutPath, `+layout.svelte not found from cwd ${process.cwd()}`).toBeDefined();
    const layout = readFileSync(layoutPath as string, 'utf8');

    // Sliced from the declaration to its closing `);` rather than taken as one line, so a derivation that is reformatted across several lines is still read whole — a line-wise `find` would silently truncate it and turn the two negative assertions below into no-ops.
    const start = layout.indexOf('const underMaintenance = $derived(');
    expect(start, 'the underMaintenance derivation is no longer declared in +layout.svelte').toBeGreaterThan(-1);
    const derivation = layout.slice(start, layout.indexOf(');', start) + 2);

    // Reads the merged static ∪ dynamic ∪ column value…
    expect(derivation).toContain('appSettings.access');
    // …and NOT the DB column alone, which is what a malformed column degrades to `{}`.
    expect(derivation).not.toContain('validity.appSettingsData');
    // …with no inline duplicate of the shipped default, which is the mechanism by which the gate would reset itself.
    expect(derivation).not.toContain('?? false');
  });
});
