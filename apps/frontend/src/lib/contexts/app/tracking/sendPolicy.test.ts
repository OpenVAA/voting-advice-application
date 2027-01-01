import { describe, expect, it } from 'vitest';
import {
  applicableConsent,
  isGlobalPrivacyControlSet,
  mayAttachTrackingId,
  mayAttachVisitId,
  mayFillVisitId,
  maySendEvents,
  maySendPageview,
  relayUsable,
  shouldShowContestantOptOut,
  shouldShowVoterPrompt
} from './sendPolicy';
import type { AnalyticsProjection, ConsentMode, VisitIdMode } from '#lib/analytics/modes.ts';
import type { ConsentChoice, ConsentStatus } from '../userPreferences.type';
import type { SendPolicyInput } from './sendPolicy';

const ACTIVE = [true, false] as const;
const CONSENT_MODES: ReadonlyArray<ConsentMode> = ['gated', 'free'];
const VISIT_ID_MODES: ReadonlyArray<VisitIdMode> = ['memory', 'none'];
const SIGNALS = [false, true] as const;
const TRACK_EVENTS = [true, false] as const;
const CONSENTS: ReadonlyArray<ConsentStatus | undefined> = ['granted', 'denied', 'indetermined', undefined];
const VOTER_APP_ACCESSIBLE = [true, false] as const;

type Row = SendPolicyInput & { voterAppAccessible: boolean };

/** Every combination of the send-policy inputs: 2 × 2 × 2 × 2 × 2 × 4 × 2 = 256 rows. */
const ALL_ROWS: ReadonlyArray<Row> = ACTIVE.flatMap((active) =>
  CONSENT_MODES.flatMap((consentMode) =>
    VISIT_ID_MODES.flatMap((visitIdMode) =>
      SIGNALS.flatMap((globalPrivacyControl) =>
        TRACK_EVENTS.flatMap((trackEvents) =>
          CONSENTS.flatMap((consent) =>
            VOTER_APP_ACCESSIBLE.map((voterAppAccessible) => ({
              projection: { active, consentMode, visitIdMode, researchPriorConsent: false },
              globalPrivacyControl,
              trackEvents,
              consent,
              voterAppAccessible
            }))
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
    row.voterAppAccessible ? 'voter-open' : 'voter-closed'
  ].join(' ');
}

function projection(overrides: Partial<AnalyticsProjection> = {}): AnalyticsProjection {
  return { active: true, consentMode: 'gated', visitIdMode: 'memory', researchPriorConsent: false, ...overrides };
}

function input(overrides: Partial<Row> = {}): Row {
  return {
    projection: projection(),
    globalPrivacyControl: false,
    trackEvents: true,
    consent: 'granted',
    voterAppAccessible: true,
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
        pageview: boolean;
        events: boolean;
        voterPrompt: boolean;
        optOut: boolean;
        visitId: boolean;
      }
    ]
  > = [
    [
      'gated, granted',
      input(),
      { relay: true, pageview: true, events: true, voterPrompt: false, optOut: true, visitId: true }
    ],
    [
      'gated, undecided',
      input({ consent: 'indetermined' }),
      { relay: true, pageview: true, events: false, voterPrompt: true, optOut: true, visitId: false }
    ],
    [
      'gated, no stored choice',
      input({ consent: undefined }),
      { relay: true, pageview: true, events: false, voterPrompt: true, optOut: true, visitId: false }
    ],
    [
      'gated, denied',
      input({ consent: 'denied' }),
      { relay: true, pageview: true, events: false, voterPrompt: false, optOut: true, visitId: false }
    ],
    [
      'gated, undecided, voter app closed',
      input({ consent: undefined, voterAppAccessible: false }),
      { relay: true, pageview: true, events: false, voterPrompt: false, optOut: true, visitId: false }
    ],
    [
      'gated, trackEvents off',
      input({ trackEvents: false, consent: undefined }),
      { relay: true, pageview: true, events: false, voterPrompt: false, optOut: false, visitId: false }
    ],
    [
      'free, denied',
      input({ projection: projection({ consentMode: 'free' }), consent: 'denied' }),
      { relay: true, pageview: true, events: true, voterPrompt: false, optOut: false, visitId: true }
    ],
    [
      'free, denied while a research tracking id is held',
      input({ projection: projection({ consentMode: 'free' }), consent: 'denied', holdsTrackingId: true }),
      { relay: true, pageview: true, events: false, voterPrompt: false, optOut: false, visitId: false }
    ],
    [
      'free, no stored choice while a research tracking id is held',
      input({ projection: projection({ consentMode: 'free' }), consent: undefined, holdsTrackingId: true }),
      { relay: true, pageview: true, events: true, voterPrompt: true, optOut: false, visitId: true }
    ],
    [
      'free, no stored choice, visit id none',
      input({ projection: projection({ consentMode: 'free', visitIdMode: 'none' }), consent: undefined }),
      { relay: true, pageview: true, events: true, voterPrompt: false, optOut: false, visitId: false }
    ],
    [
      'free, trackEvents off',
      input({ projection: projection({ consentMode: 'free' }), trackEvents: false }),
      { relay: true, pageview: true, events: false, voterPrompt: false, optOut: false, visitId: false }
    ],
    [
      'gated, granted, visit id none',
      input({ projection: projection({ visitIdMode: 'none' }) }),
      { relay: true, pageview: true, events: true, voterPrompt: false, optOut: true, visitId: false }
    ],
    [
      'Global Privacy Control set',
      input({ globalPrivacyControl: true }),
      { relay: false, pageview: false, events: false, voterPrompt: false, optOut: false, visitId: false }
    ],
    [
      'Global Privacy Control set, free mode, undecided',
      input({ globalPrivacyControl: true, projection: projection({ consentMode: 'free' }), consent: undefined }),
      { relay: false, pageview: false, events: false, voterPrompt: false, optOut: false, visitId: false }
    ],
    [
      'no provider',
      input({ projection: projection({ active: false }), consent: undefined }),
      { relay: false, pageview: false, events: false, voterPrompt: false, optOut: false, visitId: false }
    ],
    [
      'no provider, granted',
      input({ projection: projection({ active: false }) }),
      { relay: false, pageview: false, events: false, voterPrompt: false, optOut: false, visitId: false }
    ]
  ];

  it.each(TABLE)('%s', (_name, row, expected) => {
    expect({
      relay: relayUsable(row),
      pageview: maySendPageview(row),
      events: maySendEvents(row),
      voterPrompt: shouldShowVoterPrompt(row),
      optOut: shouldShowContestantOptOut(row),
      visitId: mayFillVisitId(row)
    }).toEqual(expected);
  });
});

describe('the send-policy truth table, over every combination of inputs', () => {
  it('covers 256 combinations', () => {
    expect(ALL_ROWS).toHaveLength(256);
  });

  it.each(ALL_ROWS.map((row) => [label(row), row] as const))('%s', (_label, row) => {
    const { active, consentMode, visitIdMode } = row.projection;
    const usable = active && !row.globalPrivacyControl;
    const undecided = row.consent === undefined || row.consent === 'indetermined';

    expect(relayUsable(row)).toBe(usable);
    // The pageview depends on nothing but a usable relay.
    expect(maySendPageview(row)).toBe(relayUsable(row));

    const events = maySendEvents(row);
    expect(events).toBe(usable && row.trackEvents && (consentMode === 'free' || row.consent === 'granted'));
    if (consentMode === 'gated' && row.consent !== 'granted') expect(events).toBe(false);

    expect(shouldShowVoterPrompt(row)).toBe(
      usable && row.trackEvents && consentMode === 'gated' && row.voterAppAccessible && undecided
    );
    expect(shouldShowContestantOptOut(row)).toBe(usable && row.trackEvents && consentMode === 'gated');
    expect(mayFillVisitId(row)).toBe(visitIdMode === 'memory' && events);
  });
});

describe('the research tracking id', () => {
  const FREE: SendPolicyInput = {
    projection: { active: true, consentMode: 'free', visitIdMode: 'memory', researchPriorConsent: false },
    globalPrivacyControl: false,
    trackEvents: true,
    consent: undefined
  };

  it('needs a granted consent in consent-free mode too', () => {
    expect(maySendEvents(FREE)).toBe(true);
    expect(mayAttachTrackingId(FREE)).toBe(false);
    expect(mayAttachTrackingId({ ...FREE, consent: 'denied' })).toBe(false);
    expect(mayAttachTrackingId({ ...FREE, consent: 'granted' })).toBe(true);
    expect(mayAttachTrackingId({ ...FREE, consent: 'granted', globalPrivacyControl: true })).toBe(false);
  });

  it('brings the consent prompt to consent-free mode while one is held and no choice is made', () => {
    const open = { ...FREE, voterAppAccessible: true };
    expect(shouldShowVoterPrompt(open)).toBe(false);
    expect(shouldShowVoterPrompt({ ...open, holdsTrackingId: true })).toBe(true);
    expect(shouldShowVoterPrompt({ ...open, holdsTrackingId: true, consent: 'granted' })).toBe(false);
    expect(shouldShowVoterPrompt({ ...open, holdsTrackingId: true, consent: 'denied' })).toBe(false);
  });

  it('stops every event but the pageview when its holder refuses, in consent-free mode too', () => {
    const held = { ...FREE, holdsTrackingId: true };
    expect(maySendEvents(held)).toBe(true);
    expect(maySendEvents({ ...held, consent: 'granted' })).toBe(true);
    expect(maySendEvents({ ...held, consent: 'denied' })).toBe(false);
    expect(mayFillVisitId({ ...held, consent: 'denied' })).toBe(false);
    expect(maySendPageview({ ...held, consent: 'denied' })).toBe(true);
    expect(maySendEvents({ ...FREE, consent: 'denied' })).toBe(true);
  });
});

describe('applicableConsent', () => {
  const DATE = '2026-10-19';
  const GRANTED: ConsentChoice = { consent: 'granted', date: DATE };
  const GRANTED_TRACKED: ConsentChoice = { ...GRANTED, coversTrackingId: true };
  const DENIED: ConsentChoice = { consent: 'denied', date: DATE };

  it('reads a voter grant that does not cover a tracking id as not made while the tab holds one', () => {
    expect(
      applicableConsent({ key: 'dataCollection', choice: GRANTED, holdsTrackingId: true, priorConsent: false })
    ).toBeUndefined();
    expect(
      applicableConsent({
        key: 'dataCollection',
        choice: { ...GRANTED, coversTrackingId: false },
        holdsTrackingId: true,
        priorConsent: false
      })
    ).toBeUndefined();
  });

  it('lets a voter grant that covers a tracking id stand, with and without one held', () => {
    for (const holdsTrackingId of [true, false])
      expect(
        applicableConsent({ key: 'dataCollection', choice: GRANTED_TRACKED, holdsTrackingId, priorConsent: false })
      ).toBe('granted');
  });

  it('lets every voter choice stand while the tab holds no tracking id', () => {
    expect(
      applicableConsent({ key: 'dataCollection', choice: GRANTED, holdsTrackingId: false, priorConsent: false })
    ).toBe('granted');
    expect(
      applicableConsent({ key: 'dataCollection', choice: DENIED, holdsTrackingId: false, priorConsent: false })
    ).toBe('denied');
    expect(
      applicableConsent({ key: 'dataCollection', choice: undefined, holdsTrackingId: false, priorConsent: false })
    ).toBeUndefined();
  });

  it('lets a refusal stand whether or not it was made while a tracking id was held', () => {
    expect(
      applicableConsent({ key: 'dataCollection', choice: DENIED, holdsTrackingId: true, priorConsent: false })
    ).toBe('denied');
  });

  it('reads a held tracking id as a grant under a declared prior consent, unless the voter refused', () => {
    const prior = { key: 'dataCollection', holdsTrackingId: true, priorConsent: true } as const;
    expect(applicableConsent({ ...prior, choice: undefined })).toBe('granted');
    expect(applicableConsent({ ...prior, choice: GRANTED })).toBe('granted');
    expect(applicableConsent({ ...prior, choice: DENIED })).toBe('denied');
    expect(applicableConsent({ ...prior, holdsTrackingId: false, choice: undefined })).toBeUndefined();
    expect(applicableConsent({ ...prior, key: 'contestantDataConsent', choice: undefined })).toBeUndefined();
  });

  it("leaves the Contestant App's own choice as it is stored", () => {
    expect(
      applicableConsent({ key: 'contestantDataConsent', choice: GRANTED, holdsTrackingId: true, priorConsent: false })
    ).toBe('granted');
    expect(
      applicableConsent({ key: 'contestantDataConsent', choice: DENIED, holdsTrackingId: true, priorConsent: false })
    ).toBe('denied');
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
    'consent mode %s, visit-id mode %s, sensitive %s gives %s',
    (consentMode, visitIdMode, sensitive, expected) => {
      expect(mayAttachVisitId({ projection: projection({ consentMode, visitIdMode }), sensitive })).toBe(expected);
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
