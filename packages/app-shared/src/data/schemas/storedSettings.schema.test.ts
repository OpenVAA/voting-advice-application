/**
 * `StoredSettingsSchema` — the stored shape of the `app_settings.settings` JSONB column.
 *
 * Covers the `{}` case the column's `'{}'::jsonb` default and the provider's `PGRST116` branch both produce, a representative real payload (the package's own shipped `dynamicSettings`), the locale-object notification fields, the downstream member `ext` (any JSON object, nothing else), one unknown-key rejection per nesting level (top level, `notifications`, `notifications.contestantApp`, `analytics`, `mail`, `admin`, `contestantApp`, `contestantApp.servedEntityTypes` and `contestantApp.servedEntityTypes.candidate`), the four members of `analytics` and the stored provider member it rejects, `mail.senderName` and the project contact `admin.email`, `contestantApp.servedEntityTypes` — what parses, what it parses to, and the path each rejection names — the key `access.contestantEditing` with the values it accepts and refuses, the key `entities.hideIfMissingAnswers.organization`, the members with a closed set of values (`matching.organizationMatching`, `results.sections`, `survey.showIn`) and the required `survey.linkTemplate`, and the retired keys `access.voterApp` and `access.adminApp`.
 */

import { describe, expect, it } from 'vitest';
import { discardedSettingsPaths, StoredSettingsSchema } from './storedSettings.schema';
import { dynamicSettings } from '../../settings/dynamicSettings';
import {
  ORGANIZATION_MATCHING_METHODS,
  RESULTS_SECTIONS,
  SURVEY_PLACEMENTS
} from '../../settings/dynamicSettings.type';

describe('StoredSettingsSchema', () => {
  it("accepts `{}` — the column defaults to `'{}'::jsonb` and the provider returns `{}` on PGRST116", () => {
    const result = StoredSettingsSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it("accepts the package's own shipped `dynamicSettings` as a representative full payload", () => {
    const result = StoredSettingsSchema.safeParse(dynamicSettings);
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
  });

  it('accepts `notifications.contestantApp.title` as a LOCALE OBJECT, which is the stored form', () => {
    const result = StoredSettingsSchema.safeParse({
      notifications: {
        contestantApp: {
          show: true,
          title: { en: 'Heads up', fi: 'Huomio' },
          content: { en: 'Something happened.', fi: 'Jotain tapahtui.' },
          icon: 'important'
        }
      }
    });
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
  });

  it('accepts a `null` notification, which is what the shipped defaults carry', () => {
    expect(StoredSettingsSchema.safeParse({ notifications: { contestantApp: null, voterApp: null } }).success).toBe(
      true
    );
  });

  // REGRESSION. A switched-off notification is stored as `{ show: false }` and carries NO copy — the shape `MINIMAL_BASE_APP_SETTINGS` writes for 23 dev-seed perm templates, and the shape an operator produces by disabling a notification without authoring text. With `title`/`content` REQUIRED, this ordinary value fails the parse; and because `SupabaseDataProvider._getAppSettings` degrades a failed parse to `{}` rather than throwing, those two absent fields silently discard EVERY OTHER SETTING in the column. Asserted on the WHOLE-OBJECT outcome, not on `notifications` alone, because the damage is never local to the notification: the sibling `questions.questionsIntro.show` is what actually changes the app's behaviour, and a test that only parsed a bare notification would pass while the real payload still failed.
  it('accepts a switched-off notification carrying only `show`, and keeps its SIBLING settings', () => {
    const result = StoredSettingsSchema.safeParse({
      questions: { questionsIntro: { show: false, allowCategorySelection: false } },
      matching: { minimumAnswers: 1 },
      notifications: { contestantApp: { show: false }, voterApp: { show: false } }
    });
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    // The sibling survives the parse rather than being discarded with it — the actual regression.
    expect(result.success && result.data.questions?.questionsIntro?.show).toBe(false);
    expect(result.success && result.data.matching?.minimumAnswers).toBe(1);
  });

  // `analytics` must be part of this strict schema: without it every stored blob carrying it is rejected wholesale and, via the provider's degrade-to-`{}`, stripped of every unrelated setting. The stored shape is pinned: the `trackEvents`-only overlay 23 perm templates write through `MINIMAL_BASE_APP_SETTINGS` and `perm-analytics-tracking` writes with `true`.
  it('accepts a `trackEvents`-only `analytics` overlay, and keeps its SIBLING settings', () => {
    const result = StoredSettingsSchema.safeParse({
      questions: { questionsIntro: { show: false, allowCategorySelection: false } },
      analytics: { trackEvents: false }
    });
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    expect(result.success && result.data.questions?.questionsIntro?.show).toBe(false);
  });

  it('accepts `analytics.trackEvents` true, the overlay that turns usage events on', () => {
    const result = StoredSettingsSchema.safeParse({ analytics: { trackEvents: true } });
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    expect(result.success && result.data.analytics).toEqual({ trackEvents: true });
  });

  it('rejects an `analytics.trackEvents` that is not a boolean, at its path', () => {
    const result = StoredSettingsSchema.safeParse({ analytics: { trackEvents: 'yes' } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['analytics', 'trackEvents']);
  });

  // The analytics provider is server configuration, so a row that still stores a provider object under `analytics` fails at `analytics` alone. The provider's partial-preserve parse removes the top-level members the issues name and parses the rest again; this case does the same, so the SIBLING is asserted to survive and `trackEvents` falls to its shipped default.
  it('fails a stored provider object under `analytics` at `analytics` alone, so partial preserve keeps its SIBLING settings', () => {
    const stored: Record<string, unknown> = {
      matching: { minimumAnswers: 1 },
      analytics: { platform: { name: 'x', code: 'y' }, trackEvents: true }
    };
    const result = StoredSettingsSchema.safeParse(stored);
    expect(result.success).toBe(false);
    const flagged = new Set(result.success === false ? result.error.issues.map((issue) => issue.path[0]) : []);
    expect([...flagged]).toEqual(['analytics']);
    expect(result.success === false && result.error.issues[0]).toMatchObject({ keys: ['platform'] });
    const remainder = Object.fromEntries(Object.entries(stored).filter(([key]) => !flagged.has(key)));
    const retry = StoredSettingsSchema.safeParse(remainder);
    expect(retry.success === false ? retry.error.issues : retry.success).toBe(true);
    expect(retry.success && retry.data.matching?.minimumAnswers).toBe(1);
    expect(retry.success && retry.data.analytics).toBeUndefined();
  });

  it('accepts a `survey` with a link and no placements', () => {
    const result = StoredSettingsSchema.safeParse({ survey: { linkTemplate: 'https://example.com/{sessionId}' } });
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
  });

  it.each([
    ['no link', { showIn: ['frontpage'] }],
    ['an empty link', { linkTemplate: '', showIn: ['frontpage'] }]
  ])('fails a `survey` with %s at `survey` alone, so partial preserve keeps its SIBLING settings', (_, survey) => {
    const result = StoredSettingsSchema.safeParse({ matching: { minimumAnswers: 1 }, survey });
    expect(result.success).toBe(false);
    const flagged = new Set(result.success === false ? result.error.issues.map((issue) => issue.path[0]) : []);
    expect([...flagged]).toEqual(['survey']);
    const retry = StoredSettingsSchema.safeParse({ matching: { minimumAnswers: 1 } });
    expect(retry.success && retry.data.matching?.minimumAnswers).toBe(1);
  });

  it('LEVEL 1: rejects an unknown key at the top level', () => {
    const result = StoredSettingsSchema.safeParse({ bogusTopLevel: 1 });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.message).toMatch(/Unrecognized key/);
    expect(result.success === false && JSON.stringify(result.error.issues)).toMatch(/bogusTopLevel/);
  });

  it('rejects a row that carries a top-level `preRegistration` key, naming that key at the root', () => {
    // The issue has an empty path and names the key, which is what lets a reader drop that one key and keep the row's other settings.
    const result = StoredSettingsSchema.safeParse({
      preRegistration: { enabled: true },
      matching: { minimumAnswers: 1 }
    });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues).toHaveLength(1);
    expect(result.success === false && result.error.issues[0]?.code).toBe('unrecognized_keys');
    expect(result.success === false && result.error.issues[0]?.path).toEqual([]);
    expect(result.success === false && result.error.issues[0]).toMatchObject({ keys: ['preRegistration'] });
  });

  it('LEVEL 2: rejects an unknown key inside `notifications`', () => {
    // Top-level strictness alone does NOT reach here: measured at zod 4.3.6, a top-level-only strict schema parses this input with SUCCESS and silently strips `bogusNotifications`.
    const result = StoredSettingsSchema.safeParse({ notifications: { bogusNotifications: 1 } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.message).toMatch(/Unrecognized key/);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['notifications']);
  });

  it('LEVEL 3: rejects an unknown key inside `notifications.contestantApp`', () => {
    // The third level is the deepest this column reaches, and it is the level a two-level-strict schema would silently strip.
    const result = StoredSettingsSchema.safeParse({
      notifications: { contestantApp: { title: { en: 'T' }, content: { en: 'C' }, bogusNotification: 1 } }
    });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.message).toMatch(/Unrecognized key/);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['notifications', 'contestantApp']);
  });

  it('LEVEL 2: rejects an unknown key inside `contestantApp`', () => {
    const result = StoredSettingsSchema.safeParse({ contestantApp: { bogusMember: 1 } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.message).toMatch(/Unrecognized key/);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['contestantApp']);
  });

  it('LEVEL 3: rejects an unknown key inside `contestantApp.servedEntityTypes`', () => {
    const result = StoredSettingsSchema.safeParse({
      contestantApp: {
        servedEntityTypes: { candidate: { registrationModes: ['email'] }, faction: { registrationModes: [] } }
      }
    });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.code).toBe('unrecognized_keys');
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['contestantApp', 'servedEntityTypes']);
    expect(result.success === false && result.error.issues[0]).toMatchObject({ keys: ['faction'] });
  });

  it('LEVEL 4: rejects an unknown key inside `contestantApp.servedEntityTypes.candidate`', () => {
    const result = StoredSettingsSchema.safeParse({
      contestantApp: { servedEntityTypes: { candidate: { registrationModes: ['email'], bogusMember: 1 } } }
    });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.message).toMatch(/Unrecognized key/);
    expect(result.success === false && result.error.issues[0]?.path).toEqual([
      'contestantApp',
      'servedEntityTypes',
      'candidate'
    ]);
  });

  it('LEVEL 2: rejects an unknown key inside `video`', () => {
    const result = StoredSettingsSchema.safeParse({ video: { autoplay: true } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.code).toBe('unrecognized_keys');
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['video']);
    expect(result.success === false && result.error.issues[0]).toMatchObject({ keys: ['autoplay'] });
  });

  it('LEVEL 2: rejects an unknown key inside `frontPage`', () => {
    const result = StoredSettingsSchema.safeParse({ frontPage: { showSteps: true, bogus: 1 } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.code).toBe('unrecognized_keys');
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['frontPage']);
  });

  it('rejects a wrong-typed leaf — `matching.minimumAnswers` as a string', () => {
    const result = StoredSettingsSchema.safeParse({ matching: { minimumAnswers: 'five' } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['matching', 'minimumAnswers']);
  });
});

describe('StoredSettingsSchema — the members with a closed set of values', () => {
  it.each(ORGANIZATION_MATCHING_METHODS)('accepts `matching.organizationMatching` %s', (organizationMatching) => {
    expect(StoredSettingsSchema.safeParse({ matching: { organizationMatching } }).success).toBe(true);
  });

  it.each(['', 'imputed', 'party', null])('rejects `matching.organizationMatching` %s at its path', (value) => {
    const result = StoredSettingsSchema.safeParse({ matching: { organizationMatching: value } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['matching', 'organizationMatching']);
  });

  it('accepts every results section', () => {
    expect(StoredSettingsSchema.safeParse({ results: { sections: [...RESULTS_SECTIONS] } }).success).toBe(true);
  });

  it('rejects an empty `results.sections`, at its path', () => {
    const result = StoredSettingsSchema.safeParse({ results: { sections: [] } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['results', 'sections']);
  });

  it.each(['candidates', 'faction', 'party'])('rejects the results section %s, at its index', (section) => {
    const result = StoredSettingsSchema.safeParse({ results: { sections: ['candidate', section] } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['results', 'sections', 1]);
  });

  it('accepts every survey placement', () => {
    const result = StoredSettingsSchema.safeParse({
      survey: { linkTemplate: 'https://example.com', showIn: [...SURVEY_PLACEMENTS] }
    });
    expect(result.success).toBe(true);
  });

  it.each(['frontPage', 'results', 'popup'])('rejects the survey placement %s, at its index', (placement) => {
    const result = StoredSettingsSchema.safeParse({
      survey: { linkTemplate: 'https://example.com', showIn: ['navigation', placement] }
    });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['survey', 'showIn', 1]);
  });
});

describe('StoredSettingsSchema — the retired access keys', () => {
  it.each(['voterApp', 'adminApp'])('rejects `access.%s` at `access`, naming the key', (key) => {
    const result = StoredSettingsSchema.safeParse({ access: { contestantApp: true, [key]: false } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['access']);
    expect(result.success === false && result.error.issues[0]).toMatchObject({ keys: [key] });
  });

  it('rejects a derived `projectClosed` at the root', () => {
    const result = StoredSettingsSchema.safeParse({ projectClosed: true });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]).toMatchObject({ keys: ['projectClosed'] });
  });
});

describe('StoredSettingsSchema — contestant editing and the organization key of hideIfMissingAnswers', () => {
  it.each(['open', 'nominationsLocked', 'locked'])('reads `access.contestantEditing` %s back unchanged', (value) => {
    const stored = { access: { contestantEditing: value } };
    const result = StoredSettingsSchema.safeParse(stored);
    expect(result.success === false ? result.error.issues : result.data).toEqual(stored);
  });

  it.each([true, 'true', 'unlocked', null])('rejects `access.contestantEditing` %s at its path', (value) => {
    const result = StoredSettingsSchema.safeParse({ access: { contestantEditing: value } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['access', 'contestantEditing']);
  });

  it('rejects the lock booleans `access.answersLocked` and `access.nominationsLocked`', () => {
    for (const key of ['answersLocked', 'nominationsLocked']) {
      const result = StoredSettingsSchema.safeParse({ access: { [key]: true } });
      expect(result.success).toBe(false);
      expect(result.success === false && result.error.issues[0]?.path).toEqual(['access']);
    }
  });

  it('reads `access.contestantEditing` and both keys of `entities.hideIfMissingAnswers` back unchanged', () => {
    const stored = {
      access: { contestantEditing: 'nominationsLocked' },
      entities: { hideIfMissingAnswers: { candidate: false, organization: true } }
    };
    const result = StoredSettingsSchema.safeParse(stored);
    expect(result.success === false ? result.error.issues : result.data).toEqual(stored);
  });

  it('still rejects an unknown key inside `entities.hideIfMissingAnswers`', () => {
    const result = StoredSettingsSchema.safeParse({
      entities: { hideIfMissingAnswers: { organization: true, alliance: true } }
    });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['entities', 'hideIfMissingAnswers']);
    expect(result.success === false && result.error.issues[0]).toMatchObject({ keys: ['alliance'] });
  });
});

describe('StoredSettingsSchema — the served entity types', () => {
  it('puts each registration list in canonical order with no repeats', () => {
    const result = StoredSettingsSchema.safeParse({
      contestantApp: {
        servedEntityTypes: {
          candidate: { registrationModes: ['code', 'identity_provider', 'email', 'code'] },
          organization: { registrationModes: [] }
        }
      }
    });
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    expect(result.success && result.data.contestantApp).toEqual({
      servedEntityTypes: {
        candidate: { registrationModes: ['identity_provider', 'email', 'code'] },
        organization: { registrationModes: [] }
      }
    });
  });

  it('accepts a single served type with no modes and reads it back as declared', () => {
    const result = StoredSettingsSchema.safeParse({
      contestantApp: { servedEntityTypes: { organization: { registrationModes: [] } } }
    });
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    expect(result.success && result.data.contestantApp).toEqual({
      servedEntityTypes: { organization: { registrationModes: [] } }
    });
  });

  it('keeps a stored `questions` member beside the served entity types', () => {
    const result = StoredSettingsSchema.safeParse({
      contestantApp: { questions: { hideHero: true }, servedEntityTypes: { organization: { registrationModes: [] } } }
    });
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    expect(result.success && result.data.contestantApp).toEqual({
      questions: { hideHero: true },
      servedEntityTypes: { organization: { registrationModes: [] } }
    });
  });

  it('reads an invalid `questions` member as absent and keeps the served entity types beside it', () => {
    const result = StoredSettingsSchema.safeParse({
      contestantApp: {
        questions: { hideHero: 'yes' },
        servedEntityTypes: { organization: { registrationModes: ['email'] } }
      }
    });
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    expect(result.success && result.data.contestantApp?.questions).toBeUndefined();
    expect(result.success && result.data.contestantApp?.servedEntityTypes).toEqual({
      organization: { registrationModes: ['email'] }
    });
  });

  it('rejects a member that serves no type, at the member', () => {
    const result = StoredSettingsSchema.safeParse({ contestantApp: { servedEntityTypes: {} } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['contestantApp', 'servedEntityTypes']);
  });

  it('rejects a registration mode outside the vocabulary, at the mode, and never filters it out', () => {
    const result = StoredSettingsSchema.safeParse({
      contestantApp: { servedEntityTypes: { candidate: { registrationModes: ['email', 'sms'] } } }
    });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.code).toBe('invalid_value');
    expect(result.success === false && result.error.issues[0]?.path).toEqual([
      'contestantApp',
      'servedEntityTypes',
      'candidate',
      'registrationModes',
      1
    ]);
  });

  it('rejects an entry without `registrationModes`, at the entry', () => {
    const result = StoredSettingsSchema.safeParse({ contestantApp: { servedEntityTypes: { candidate: {} } } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual([
      'contestantApp',
      'servedEntityTypes',
      'candidate',
      'registrationModes'
    ]);
  });

  it.each([
    ['servedEntityTypes', { servedEntityTypes: null }, ['contestantApp', 'servedEntityTypes']],
    ['an entry', { servedEntityTypes: { candidate: null } }, ['contestantApp', 'servedEntityTypes', 'candidate']],
    [
      'a registration list',
      { servedEntityTypes: { candidate: { registrationModes: null } } },
      ['contestantApp', 'servedEntityTypes', 'candidate', 'registrationModes']
    ]
  ])('rejects `null` for %s as an invalid type, at the member', (_, contestantApp, path) => {
    const result = StoredSettingsSchema.safeParse({ contestantApp });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.code).toBe('invalid_type');
    expect(result.success === false && result.error.issues[0]?.path).toEqual(path);
  });
});

/** Drops the top-level members a failed parse names and parses the rest again, as the data provider's partial-preserve parse does. */
function partialPreserve(stored: Record<string, unknown>): {
  flagged: Array<PropertyKey | undefined>;
  retry: ReturnType<typeof StoredSettingsSchema.safeParse>;
} {
  const result = StoredSettingsSchema.safeParse(stored);
  const flagged = new Set(result.success === false ? result.error.issues.map((issue) => issue.path[0]) : []);
  const remainder = Object.fromEntries(Object.entries(stored).filter(([key]) => !flagged.has(key)));
  return { flagged: [...flagged], retry: StoredSettingsSchema.safeParse(remainder) };
}

describe('StoredSettingsSchema — the analytics switch and modes', () => {
  const sibling = { questions: { questionsIntro: { show: false } } };

  it.each([
    [{ enabled: false }],
    [{ consentMode: 'free' }],
    [{ visitIdMode: 'none' }],
    [{ trackEvents: true, enabled: true, consentMode: 'gated', visitIdMode: 'memory' }]
  ])('reads `analytics` %j back unchanged beside a SIBLING setting', (analytics) => {
    const stored = { ...sibling, analytics };
    const result = StoredSettingsSchema.safeParse(stored);
    expect(result.success === false ? result.error.issues : result.data).toEqual(stored);
  });

  it.each([
    ['a consent mode outside the vocabulary', { consentMode: 'open' }],
    ['a visit-id mode outside the vocabulary', { visitIdMode: 'cookie' }],
    ['a switch that is not a boolean', { enabled: 'no' }],
    ['an unknown provider member', { provider: 'posthog' }]
  ])('fails %s under `analytics`, and partial preserve drops `analytics` alone', (_, analytics) => {
    const result = StoredSettingsSchema.safeParse({ ...sibling, analytics });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path[0]).toBe('analytics');
    const { flagged, retry } = partialPreserve({ ...sibling, analytics });
    expect(flagged).toEqual(['analytics']);
    expect(retry.success === false ? retry.error.issues : retry.data).toEqual(sibling);
  });
});

describe('StoredSettingsSchema — the mail sender name and the project contact', () => {
  it('reads `mail.senderName` back unchanged', () => {
    const stored = { mail: { senderName: 'Vaalikone 2027' } };
    const result = StoredSettingsSchema.safeParse(stored);
    expect(result.success === false ? result.error.issues : result.data).toEqual(stored);
  });

  it.each([
    ['a header injection', { senderName: 'a\r\nBcc: x@y' }],
    ['an empty name', { senderName: '' }],
    ['an unknown sender address member', { from: 'x@y' }]
  ])('fails %s under `mail`, at the path `mail`', (_, mail) => {
    const result = StoredSettingsSchema.safeParse({ mail });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path[0]).toBe('mail');
  });

  it('reads `admin.email` back unchanged', () => {
    const stored = { admin: { email: 'contact@example.org' } };
    const result = StoredSettingsSchema.safeParse(stored);
    expect(result.success === false ? result.error.issues : result.data).toEqual(stored);
  });

  it.each([
    ['a value that is not an address', { email: 'not an address' }],
    ['a list of copied recipients', { copyTo: ['a@b.fi'] }],
    ['an unknown name member', { name: 'x' }]
  ])('fails %s under `admin`, at the path `admin`', (_, admin) => {
    const result = StoredSettingsSchema.safeParse({ admin });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path[0]).toBe('admin');
  });

  it('LEVEL 2: rejects an unknown key inside `mail`', () => {
    const result = StoredSettingsSchema.safeParse({ mail: { bogusMember: 1 } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.code).toBe('unrecognized_keys');
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['mail']);
  });

  it('LEVEL 2: rejects an unknown key inside `admin`', () => {
    const result = StoredSettingsSchema.safeParse({ admin: { bogusMember: 1 } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.code).toBe('unrecognized_keys');
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['admin']);
  });

  it('parses the shipped `dynamicSettings` with the analytics switch on and an empty `mail`', () => {
    const result = StoredSettingsSchema.safeParse(dynamicSettings);
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    expect(result.success && result.data.analytics).toEqual({ trackEvents: false, enabled: true });
    expect(result.success && result.data.mail).toEqual({});
  });
});

describe('StoredSettingsSchema — the downstream member ext', () => {
  const EXT = {
    plan: 'pro',
    limits: { seats: 3, nested: { deep: [1, 'two', { three: false }] } },
    tags: ['a'],
    on: true,
    n: null
  };

  it('accepts any JSON object and parses it unchanged', () => {
    const result = StoredSettingsSchema.safeParse({ ext: EXT });
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    expect(result.success && result.data.ext).toEqual(EXT);
  });

  it('accepts an empty object, and adds no ext when none is stored', () => {
    expect(StoredSettingsSchema.safeParse({ ext: {} }).success).toBe(true);
    const absent = StoredSettingsSchema.safeParse({});
    expect(absent.success && Object.hasOwn(absent.data, 'ext')).toBe(false);
  });

  it.each([
    ['a string', 'x'],
    ['a number', 5],
    ['an array', ['a']],
    ['null', null]
  ])('rejects %s at the path ext, and partial preserve keeps the siblings', (_name, value) => {
    const { flagged, retry } = partialPreserve({ ext: value, matching: { minimumAnswers: 1 } });
    expect(flagged).toEqual(['ext']);
    expect(retry.success && retry.data).toEqual({ matching: { minimumAnswers: 1 } });
  });

  it('still rejects an unknown top-level key beside ext', () => {
    const result = StoredSettingsSchema.safeParse({ ext: {}, unknownKey: 1 });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.code).toBe('unrecognized_keys');
    expect(result.success === false && result.error.issues[0]?.path).toEqual([]);
    expect(
      result.success === false && result.error.issues.flatMap((issue) => ('keys' in issue ? issue.keys : []))
    ).toEqual(['unknownKey']);
  });
});
