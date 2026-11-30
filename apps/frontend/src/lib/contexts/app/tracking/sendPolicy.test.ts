import { describe, expect, it } from 'vitest';
import * as sendPolicy from './sendPolicy';
import {
  consentPreferenceKey,
  isGlobalPrivacyControlSet,
  mayAttachVisitId,
  mayFillVisitId,
  maySendEvents,
  relayUsable,
  shouldShowAdminPrompt,
  shouldShowConsentChoice,
  shouldShowVoterPrompt
} from './sendPolicy';
import type { AnalyticsApp, AnalyticsProjection, ConsentMode, VisitIdMode } from '$lib/analytics/modes';
import type { ConsentStatus } from '../userPreferences.type';
import type { SendPolicyInput } from './sendPolicy';

const ACTIVE = [true, false] as const;
const CONSENT_MODES: ReadonlyArray<ConsentMode> = ['gated', 'free'];
const VISIT_ID_MODES: ReadonlyArray<VisitIdMode> = ['memory', 'none'];
const SIGNALS = [false, true] as const;
const TRACK_EVENTS = [true, false] as const;
const CONSENTS: ReadonlyArray<ConsentStatus | undefined> = ['granted', 'denied', 'indetermined', undefined];
const APPS: ReadonlyArray<AnalyticsApp | undefined> = ['voter', 'contestant', 'admin', undefined];
const APP_OPEN = [true, false] as const;

type Row = SendPolicyInput;

/** Every combination of the send-policy inputs: 2 × 2 × 2 × 2 × 2 × 4 × 4 × 2 = 1024 rows. */
const ALL_ROWS: ReadonlyArray<Row> = ACTIVE.flatMap((active) =>
  CONSENT_MODES.flatMap((consentMode) =>
    VISIT_ID_MODES.flatMap((visitIdMode) =>
      SIGNALS.flatMap((globalPrivacyControl) =>
        TRACK_EVENTS.flatMap((trackEvents) =>
          CONSENTS.flatMap((consent) =>
            APPS.flatMap((app) =>
              APP_OPEN.map((appOpen) => ({
                projection: { active, consentMode, visitIdMode },
                globalPrivacyControl,
                trackEvents,
                consent,
                app,
                appOpen
              }))
            )
          )
        )
      )
    )
  )
);

function label(row: Row): string {
  const { projection: p } = row;
  return [
    p.active ? 'active' : 'inactive',
    p.consentMode,
    p.visitIdMode,
    row.globalPrivacyControl ? 'gpc' : 'no-gpc',
    row.trackEvents ? 'track' : 'no-track',
    `consent=${row.consent ?? 'none'}`,
    `app=${row.app ?? 'none'}`,
    row.appOpen ? 'open' : 'closed'
  ].join(' ');
}

function projection(overrides: Partial<AnalyticsProjection> = {}): AnalyticsProjection {
  return { active: true, consentMode: 'gated', visitIdMode: 'memory', ...overrides };
}

function input(overrides: Partial<Row> = {}): Row {
  return {
    projection: projection(),
    globalPrivacyControl: false,
    trackEvents: true,
    consent: 'granted',
    app: 'voter',
    appOpen: true,
    ...overrides
  };
}

describe('the send-policy truth table, written out', () => {
  // Each row states the expected value of every rule for one input, by hand.
  const TABLE: ReadonlyArray<
    [
      name: string,
      row: Row,
      expected: {
        relay: boolean;
        events: boolean;
        voterPrompt: boolean;
        adminPrompt: boolean;
        choice: boolean;
        visitId: boolean;
      }
    ]
  > = [
    [
      'gated, granted',
      input(),
      { relay: true, events: true, voterPrompt: false, adminPrompt: false, choice: true, visitId: true }
    ],
    [
      'gated, undecided',
      input({ consent: 'indetermined' }),
      { relay: true, events: false, voterPrompt: true, adminPrompt: false, choice: true, visitId: false }
    ],
    [
      'gated, no stored choice',
      input({ consent: undefined }),
      { relay: true, events: false, voterPrompt: true, adminPrompt: false, choice: true, visitId: false }
    ],
    [
      'gated, denied',
      input({ consent: 'denied' }),
      { relay: true, events: false, voterPrompt: false, adminPrompt: false, choice: true, visitId: false }
    ],
    [
      'gated, undecided, voter app closed',
      input({ consent: undefined, appOpen: false }),
      { relay: true, events: false, voterPrompt: false, adminPrompt: false, choice: true, visitId: false }
    ],
    [
      'gated, granted, voter app closed',
      input({ appOpen: false }),
      { relay: true, events: false, voterPrompt: false, adminPrompt: false, choice: true, visitId: false }
    ],
    [
      'free, voter app closed',
      input({ projection: projection({ consentMode: 'free' }), appOpen: false }),
      { relay: true, events: false, voterPrompt: false, adminPrompt: false, choice: false, visitId: false }
    ],
    [
      'gated, granted, outside the three apps',
      input({ app: undefined }),
      { relay: true, events: false, voterPrompt: false, adminPrompt: false, choice: true, visitId: false }
    ],
    [
      'free, outside the three apps',
      input({ projection: projection({ consentMode: 'free' }), app: undefined }),
      { relay: true, events: false, voterPrompt: false, adminPrompt: false, choice: false, visitId: false }
    ],
    [
      'gated, undecided, Admin App',
      input({ consent: undefined, app: 'admin' }),
      { relay: true, events: false, voterPrompt: false, adminPrompt: true, choice: true, visitId: false }
    ],
    [
      'gated, granted, Admin App',
      input({ app: 'admin' }),
      { relay: true, events: true, voterPrompt: false, adminPrompt: false, choice: true, visitId: true }
    ],
    [
      'free, undecided, Admin App',
      input({ projection: projection({ consentMode: 'free' }), consent: undefined, app: 'admin' }),
      { relay: true, events: true, voterPrompt: false, adminPrompt: false, choice: false, visitId: true }
    ],
    [
      'gated, undecided, Contestant App',
      input({ consent: undefined, app: 'contestant' }),
      { relay: true, events: false, voterPrompt: false, adminPrompt: false, choice: true, visitId: false }
    ],
    [
      'gated, trackEvents off',
      input({ trackEvents: false, consent: undefined }),
      { relay: true, events: false, voterPrompt: false, adminPrompt: false, choice: false, visitId: false }
    ],
    [
      'free, denied',
      input({ projection: projection({ consentMode: 'free' }), consent: 'denied' }),
      { relay: true, events: true, voterPrompt: false, adminPrompt: false, choice: false, visitId: true }
    ],
    [
      'free, no stored choice, visit id none',
      input({ projection: projection({ consentMode: 'free', visitIdMode: 'none' }), consent: undefined }),
      { relay: true, events: true, voterPrompt: false, adminPrompt: false, choice: false, visitId: false }
    ],
    [
      'free, trackEvents off',
      input({ projection: projection({ consentMode: 'free' }), trackEvents: false }),
      { relay: true, events: false, voterPrompt: false, adminPrompt: false, choice: false, visitId: false }
    ],
    [
      'gated, granted, visit id none',
      input({ projection: projection({ visitIdMode: 'none' }) }),
      { relay: true, events: true, voterPrompt: false, adminPrompt: false, choice: true, visitId: false }
    ],
    [
      'Global Privacy Control set',
      input({ globalPrivacyControl: true }),
      { relay: false, events: false, voterPrompt: false, adminPrompt: false, choice: false, visitId: false }
    ],
    [
      'Global Privacy Control set, free mode, undecided',
      input({ globalPrivacyControl: true, projection: projection({ consentMode: 'free' }), consent: undefined }),
      { relay: false, events: false, voterPrompt: false, adminPrompt: false, choice: false, visitId: false }
    ],
    [
      'no provider',
      input({ projection: projection({ active: false }), consent: undefined }),
      { relay: false, events: false, voterPrompt: false, adminPrompt: false, choice: false, visitId: false }
    ],
    [
      'no provider, granted',
      input({ projection: projection({ active: false }) }),
      { relay: false, events: false, voterPrompt: false, adminPrompt: false, choice: false, visitId: false }
    ]
  ];

  it.each(TABLE)('%s', (_name, row, expected) => {
    expect({
      relay: relayUsable(row),
      events: maySendEvents(row),
      voterPrompt: shouldShowVoterPrompt(row),
      adminPrompt: shouldShowAdminPrompt(row),
      choice: shouldShowConsentChoice(row),
      visitId: mayFillVisitId(row)
    }).toEqual(expected);
  });
});

describe('the send-policy truth table, over every combination of inputs', () => {
  it('covers 1024 combinations', () => {
    expect(ALL_ROWS).toHaveLength(1024);
  });

  it.each(ALL_ROWS.map((row) => [label(row), row] as const))('%s', (_label, row) => {
    const { active, consentMode, visitIdMode } = row.projection;
    const usable = active && !row.globalPrivacyControl;
    const undecided = row.consent === undefined || row.consent === 'indetermined';

    expect(relayUsable(row)).toBe(usable);

    const events = maySendEvents(row);
    expect(events).toBe(
      usable &&
        row.trackEvents &&
        row.app !== undefined &&
        row.appOpen &&
        (consentMode === 'free' || row.consent === 'granted')
    );
    if (consentMode === 'gated' && row.consent !== 'granted') expect(events).toBe(false);
    if (row.app === undefined || !row.appOpen) expect(events).toBe(false);

    expect(shouldShowVoterPrompt(row)).toBe(
      usable && row.trackEvents && consentMode === 'gated' && row.app === 'voter' && row.appOpen && undecided
    );
    expect(shouldShowAdminPrompt(row)).toBe(
      usable && row.trackEvents && consentMode === 'gated' && row.app === 'admin' && undecided
    );
    expect(shouldShowConsentChoice(row)).toBe(usable && row.trackEvents && consentMode === 'gated');
    expect(mayFillVisitId(row)).toBe(visitIdMode === 'memory' && events);
  });
});

describe("consentPreferenceKey: each app reads its own choice and never another app's", () => {
  it.each([
    ['/(voters)', 'dataCollection'],
    ['/(voters)/privacy', 'dataCollection'],
    ['/(voters)/(located)/questions', 'dataCollection'],
    ['/contestant', 'contestantConsent'],
    ['/contestant/(protected)/questions', 'contestantConsent'],
    ['/contestant/privacy', 'contestantConsent'],
    ['/admin/(protected)', 'adminConsent'],
    ['/admin/login', 'adminConsent'],
    ['/contestants', undefined],
    ['/auth/confirm', undefined],
    ['/api/usage', undefined],
    [null, undefined],
    [undefined, undefined]
  ] as const)('%s reads %s', (routeId, expected) => {
    expect(consentPreferenceKey(routeId)).toBe(expected);
  });

  it('has no choice outside the three apps', () => {
    expect(consentPreferenceKey(null)).toBeUndefined();
    expect(consentPreferenceKey('/admin/(protected)')).toBe('adminConsent');
  });
});

describe('mayAttachVisitId', () => {
  const CASES: ReadonlyArray<[ConsentMode, VisitIdMode, boolean, boolean]> = [
    ['gated', 'memory', true, true],
    ['gated', 'memory', false, true],
    ['free', 'memory', true, false],
    ['free', 'memory', false, true],
    ['gated', 'none', true, false],
    ['gated', 'none', false, false],
    ['free', 'none', true, false],
    ['free', 'none', false, false]
  ];

  it.each(CASES)(
    'consent mode %s, visit-id mode %s, unlinked in free mode %s gives %s',
    (consentMode, visitIdMode, unlinkedInFreeMode, expected) => {
      expect(mayAttachVisitId({ projection: projection({ consentMode, visitIdMode }), unlinkedInFreeMode })).toBe(
        expected
      );
    }
  );
});

describe('isGlobalPrivacyControlSet', () => {
  it('is true only for the boolean true', () => {
    expect(isGlobalPrivacyControlSet({ globalPrivacyControl: true })).toBe(true);
    expect(isGlobalPrivacyControlSet({ globalPrivacyControl: false })).toBe(false);
    expect(isGlobalPrivacyControlSet({ globalPrivacyControl: undefined })).toBe(false);
    expect(isGlobalPrivacyControlSet({ globalPrivacyControl: '1' })).toBe(false);
    expect(isGlobalPrivacyControlSet({})).toBe(false);
    expect(isGlobalPrivacyControlSet()).toBe(false);
  });
});

describe('the browser never sends a pageview', () => {
  it('exports no pageview rule, so every send goes through maySendEvents', () => {
    expect(Object.keys(sendPolicy)).not.toContain('maySendPageview');
    // @ts-expect-error -- the module has no pageview rule; this line fails the typecheck when one is exported again.
    expect(sendPolicy.maySendPageview).toBeUndefined();
  });
});

describe('the Contestant App offers a consent choice, never an opt-out', () => {
  it('exports shouldShowConsentChoice and no shouldShowContestantOptOut', () => {
    expect(typeof sendPolicy.shouldShowConsentChoice).toBe('function');
    expect(Object.keys(sendPolicy)).not.toContain('shouldShowContestantOptOut');
  });
});
