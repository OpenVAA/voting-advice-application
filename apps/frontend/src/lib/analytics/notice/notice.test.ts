import { describe, expect, it } from 'vitest';
import { buildConsentPrompt, buildPrivacySections, NOTICE_KEYS, noticeConfigOf } from './buildNotice';
import {
  allNoticeConfigs,
  describeConfig,
  FIXTURE_CONTROLLER,
  FIXTURE_RETENTION_DAYS,
  fixtureFacts
} from './notice.fixtures';
import { ANALYTICS_PROCESSORS, INACTIVE_PROJECTION } from '../modes';
import type { AnalyticsProcessor, AnalyticsProjection } from '../modes';
import type { NoticeConfig, NoticePart, NoticeSection } from './notice.type';

const PROCESSOR_KEYS: Record<AnalyticsProcessor, string> = {
  'posthog-eu': 'privacy.notice.processor.posthogEu',
  'posthog-us': 'privacy.notice.processor.posthogUs',
  'posthog-other': 'privacy.notice.processor.posthogOther',
  log: 'privacy.notice.processor.log'
};

const PROMPT_TITLES = {
  voter: 'privacy.notice.prompt.voter.title',
  contestant: 'privacy.notice.prompt.contestant.title',
  admin: 'privacy.notice.prompt.admin.title'
} as const;

/** The sentence on how events are joined, which every app's prompt and events section opens its linking with, by visit-id mode. */
const LINKING_KEYS = {
  memory: 'privacy.notice.linking.withinVisit',
  none: 'privacy.notice.linking.none'
} as const;

const RETIRED_KEYS = ['dynamic.privacy.dataConsentIntro.popup', 'common.privacy.dataCollection.content'];

const configs = allNoticeConfigs();
const cases = configs.map((config) => [describeConfig(config), config] as const);

function keysOf(parts: ReadonlyArray<NoticePart> | undefined): Array<string> {
  return (parts ?? []).map((part) => part.key);
}

function sectionParts(sections: ReadonlyArray<NoticeSection>): Array<NoticePart> {
  return sections.flatMap((section) => section.parts);
}

function sectionKeys(sections: ReadonlyArray<NoticeSection>): Array<string> {
  return sections.flatMap((section) => [section.heading, ...section.parts.map((part) => part.key)]);
}

function findPart(parts: ReadonlyArray<NoticePart>, key: string): NoticePart | undefined {
  return parts.find((part) => part.key === key);
}

function promptExpected(config: NoticeConfig): boolean {
  return (
    config.active &&
    config.trackEvents &&
    config.consentMode === 'gated' &&
    config.facts !== undefined &&
    (config.app !== 'voter' || config.appOpen)
  );
}

function collecting(config: NoticeConfig): boolean {
  return config.active && config.facts !== undefined && (config.app !== 'voter' || config.appOpen);
}

function withPrefix(keys: ReadonlyArray<string>, prefix: string): Array<string> {
  return keys.filter((key) => key.startsWith(prefix));
}

describe('the notice enumeration', () => {
  it('holds 576 configurations, half of them with notice facts', () => {
    expect(configs).toHaveLength(576);
    expect(configs.filter((config) => config.facts)).toHaveLength(288);
  });

  it('rotates the processor through every class', () => {
    const processors = new Set(configs.flatMap((config) => (config.facts ? [config.facts.processor] : [])));
    expect([...processors].sort()).toEqual([...ANALYTICS_PROCESSORS].sort());
  });
});

describe('buildConsentPrompt', () => {
  it.each(cases)('%s', (_, config) => {
    const prompt = buildConsentPrompt(config);
    if (!promptExpected(config)) {
      expect(prompt).toBeUndefined();
      return;
    }
    expect(prompt).toBeDefined();
    const parts = prompt!;
    const keys = keysOf(parts);
    const facts = config.facts!;

    expect(keys[0]).toBe(PROMPT_TITLES[config.app]);
    expect(findPart(parts, 'privacy.notice.controller')?.params).toEqual({
      name: FIXTURE_CONTROLLER.name,
      contact: FIXTURE_CONTROLLER.contact
    });
    expect(keys).toContain(PROCESSOR_KEYS[facts.processor]);
    expect(withPrefix(keys, 'privacy.notice.processor.')).toEqual([PROCESSOR_KEYS[facts.processor]]);
    expect(findPart(parts, 'privacy.notice.retention')?.params).toEqual({ days: FIXTURE_RETENTION_DAYS });
    expect(keys).toContain('privacy.notice.withdrawal');
    expect(keys).toContain('privacy.notice.scope.perBrowser');
    expect(keys).toContain('privacy.notice.refusal');
    expect(new Set(keys).size).toBe(keys.length);

    if (config.app === 'voter') {
      expect(keys).toContain('privacy.notice.prompt.voter.collected');
      expect(keys).toContain('privacy.notice.purpose.research');
      expect(keys).toContain('privacy.notice.basis.explicitConsent');
      expect(withPrefix(keys, 'privacy.notice.purpose.improvement')).toEqual([]);
      if (config.survey === 'onWithVisitId' && config.visitIdMode === 'memory')
        expect(keys).toContain('privacy.notice.survey.visitId');
      else expect(withPrefix(keys, 'privacy.notice.survey.')).toEqual([]);
    } else {
      expect(keys).toContain(`privacy.notice.prompt.${config.app}.usageData`);
      expect(keys).toContain('privacy.notice.purpose.improvement');
      expect(keys).not.toContain('privacy.notice.prompt.voter.collected');
      expect(keys).not.toContain('privacy.notice.basis.explicitConsent');
      expect(withPrefix(keys, 'privacy.notice.purpose.research')).toEqual([]);
      expect(withPrefix(keys, 'privacy.notice.survey.')).toEqual([]);
    }
    expect(withPrefix(keys, 'privacy.notice.linking.').slice(0, 1)).toEqual([LINKING_KEYS[config.visitIdMode]]);
  });

  it.each(ANALYTICS_PROCESSORS)('names the processor %s by its own key', (processor) => {
    for (const app of ['voter', 'contestant', 'admin'] as const) {
      const keys = keysOf(
        buildConsentPrompt({
          app,
          active: true,
          consentMode: 'gated',
          visitIdMode: 'memory',
          trackEvents: true,
          appOpen: true,
          survey: 'off',
          facts: fixtureFacts(processor)
        })
      );
      expect(withPrefix(keys, 'privacy.notice.processor.')).toEqual([PROCESSOR_KEYS[processor]]);
    }
  });

  it.each(['contestant', 'admin'] as const)(
    'gives the %s prompt its usage data, controller, processor, retention, withdrawal and scope, and no political opinions',
    (app) => {
      const parts = buildConsentPrompt({
        app,
        active: true,
        consentMode: 'gated',
        visitIdMode: 'memory',
        trackEvents: true,
        appOpen: false,
        survey: 'onWithVisitId',
        facts: fixtureFacts('posthog-eu')
      })!;
      expect(keysOf(parts)).toEqual([
        `privacy.notice.prompt.${app}.title`,
        `privacy.notice.prompt.${app}.usageData`,
        'privacy.notice.purpose.improvement',
        'privacy.notice.basis.consent',
        'privacy.notice.linking.withinVisit',
        'privacy.notice.controller',
        'privacy.notice.processor.posthogEu',
        'privacy.notice.retention',
        'privacy.notice.refusal',
        'privacy.notice.withdrawal',
        'privacy.notice.scope.perBrowser'
      ]);
    }
  );
});

describe('buildPrivacySections', () => {
  it.each(cases)('%s', (_, config) => {
    const sections = buildPrivacySections(config);
    const parts = sectionParts(sections);
    const keys = sectionKeys(sections);
    const ids = sections.map((section) => section.id);
    const promptDefined = buildConsentPrompt(config) !== undefined;

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('hosting');
    expect(keys).toContain('privacy.notice.hosting');

    for (const key of keys) {
      expect(key.startsWith('privacy.notice.')).toBe(true);
      expect(RETIRED_KEYS).not.toContain(key);
    }

    if (!config.active || !config.facts) {
      expect(keys).toContain('privacy.notice.inactive');
      for (const prefix of [
        'privacy.notice.pageview.',
        'privacy.notice.processor.',
        'privacy.notice.retention',
        'privacy.notice.controller',
        'privacy.notice.purpose.',
        'privacy.notice.linking.',
        'privacy.notice.survey.',
        'privacy.notice.withdrawal',
        'privacy.notice.scope.'
      ])
        expect(withPrefix(keys, prefix)).toEqual([]);
      return;
    }
    expect(keys).not.toContain('privacy.notice.inactive');

    if (config.app === 'voter' && !config.appOpen) {
      expect(keys).toContain('privacy.notice.voterClosed');
      for (const prefix of [
        'privacy.notice.pageview.',
        'privacy.notice.purpose.',
        'privacy.notice.linking.',
        'privacy.notice.survey.',
        'privacy.notice.basis.explicitConsent',
        'privacy.notice.withdrawal',
        'privacy.notice.scope.'
      ])
        expect(withPrefix(keys, prefix)).toEqual([]);
      return;
    }
    expect(keys).not.toContain('privacy.notice.voterClosed');
    expect(collecting(config)).toBe(true);

    const facts = config.facts;
    expect(findPart(parts, 'privacy.notice.pageview.counted')?.params).toEqual({ hours: 1 });
    expect(keys).toContain('privacy.notice.pageview.gpc');
    expect(withPrefix(keys, 'privacy.notice.processor.')).toEqual([PROCESSOR_KEYS[facts.processor]]);
    expect(findPart(parts, 'privacy.notice.retention')?.params).toEqual({ days: FIXTURE_RETENTION_DAYS });
    expect(findPart(parts, 'privacy.notice.controller')?.params).toEqual({
      name: FIXTURE_CONTROLLER.name,
      contact: FIXTURE_CONTROLLER.contact
    });

    if (!config.trackEvents) {
      for (const prefix of [
        'privacy.notice.purpose.',
        'privacy.notice.linking.',
        'privacy.notice.survey.',
        'privacy.notice.basis.explicitConsent',
        'privacy.notice.withdrawal',
        'privacy.notice.scope.',
        'privacy.notice.prompt.'
      ])
        expect(withPrefix(keys, prefix)).toEqual([]);
    }

    if (promptDefined) {
      expect(keys).toContain('privacy.notice.withdrawal');
      expect(keys).toContain('privacy.notice.scope.perBrowser');
    }

    if (config.trackEvents && config.consentMode === 'free') {
      expect(keys).toContain(`privacy.notice.free.${config.app}`);
      expect(keys).not.toContain('privacy.notice.basis.explicitConsent');
      if (config.app === 'voter') expect(keys).toContain('privacy.notice.linking.freeAnswersUnlinked');
      if (config.visitIdMode === 'memory') expect(keys).toContain('privacy.notice.linking.freeViewsUnlinked');
      else expect(keys).not.toContain('privacy.notice.linking.freeViewsUnlinked');
    } else {
      expect(keys).not.toContain('privacy.notice.linking.freeAnswersUnlinked');
      expect(keys).not.toContain('privacy.notice.linking.freeViewsUnlinked');
    }

    if (config.app === 'voter') {
      expect(withPrefix(keys, 'privacy.notice.purpose.improvement')).toEqual([]);
      if (config.trackEvents && config.survey === 'onWithVisitId' && config.visitIdMode === 'memory')
        expect(keys).toContain('privacy.notice.survey.visitId');
      else expect(withPrefix(keys, 'privacy.notice.survey.')).toEqual([]);
    } else {
      expect(withPrefix(keys, 'privacy.notice.survey.')).toEqual([]);
      expect(keys).not.toContain('privacy.notice.basis.explicitConsent');
    }

    if (config.trackEvents)
      expect(withPrefix(keys, 'privacy.notice.linking.').slice(0, 1)).toEqual([LINKING_KEYS[config.visitIdMode]]);
  });

  it.each(cases)('states the per-browser scope only where a choice is asked: %s', (_, config) => {
    const scopeKeys = withPrefix(sectionKeys(buildPrivacySections(config)), 'privacy.notice.scope.');
    if (buildConsentPrompt(config)) expect(scopeKeys).toEqual(['privacy.notice.scope.perBrowser']);
    else expect(scopeKeys).toEqual([]);
  });

  it('with trackEvents off, describes only the pageview count, its objection, the controller, processor, retention and hosting', () => {
    const sections = buildPrivacySections({
      app: 'voter',
      active: true,
      consentMode: 'gated',
      visitIdMode: 'memory',
      trackEvents: false,
      appOpen: true,
      survey: 'onWithVisitId',
      facts: fixtureFacts('posthog-eu')
    });
    expect(sectionParts(sections).map((part) => part.key)).toEqual([
      'privacy.notice.pageview.counted',
      'privacy.notice.basis.legitimateInterest',
      'privacy.notice.pageview.gpc',
      'privacy.notice.eventsOff',
      'privacy.notice.controller',
      'privacy.notice.retention',
      'privacy.notice.processor.posthogEu',
      'privacy.notice.hosting'
    ]);
  });

  it('while the voter app is closed, says nothing is collected there and keeps the hosting section', () => {
    const sections = buildPrivacySections({
      app: 'voter',
      active: true,
      consentMode: 'gated',
      visitIdMode: 'memory',
      trackEvents: true,
      appOpen: false,
      survey: 'onWithVisitId',
      facts: fixtureFacts('posthog-eu')
    });
    expect(sectionParts(sections).map((part) => part.key)).toEqual([
      'privacy.notice.voterClosed',
      'privacy.notice.hosting'
    ]);
  });

  it('treats a configuration without notice facts exactly as an inactive one', () => {
    for (const config of configs.filter((config) => !config.facts)) {
      expect(buildPrivacySections(config)).toEqual(buildPrivacySections({ ...config, active: false }));
      expect(buildConsentPrompt(config)).toBeUndefined();
    }
  });
});

describe('the whole output', () => {
  it('never uses a superseded or retired key', () => {
    for (const config of configs) {
      const keys = [...keysOf(buildConsentPrompt(config)), ...sectionKeys(buildPrivacySections(config))];
      for (const key of keys) {
        expect(key.startsWith('privacy.analytics.')).toBe(false);
        expect(key.startsWith('privacy.usageData.')).toBe(false);
        expect(RETIRED_KEYS).not.toContain(key);
      }
    }
  });

  it('uses only keys NOTICE_KEYS lists', () => {
    const listed = new Set<string>(NOTICE_KEYS);
    for (const config of configs) {
      const keys = [...keysOf(buildConsentPrompt(config)), ...sectionKeys(buildPrivacySections(config))];
      for (const key of keys) expect(listed.has(key), key).toBe(true);
    }
  });

  it('lists every key once in NOTICE_KEYS, all under privacy.notice', () => {
    expect(new Set(NOTICE_KEYS).size).toBe(NOTICE_KEYS.length);
    for (const key of NOTICE_KEYS) expect(key.startsWith('privacy.notice.')).toBe(true);
    for (const key of [
      'privacy.notice.prompt.voter.title',
      'privacy.notice.prompt.contestant.title',
      'privacy.notice.prompt.admin.title',
      'privacy.notice.prompt.contestant.usageData',
      'privacy.notice.prompt.admin.usageData',
      'privacy.notice.page.title',
      'privacy.notice.page.link',
      'privacy.notice.optIn.label'
    ])
      expect(NOTICE_KEYS).toContain(key);
  });
});

describe('noticeConfigOf', () => {
  const projection: AnalyticsProjection = {
    active: true,
    consentMode: 'gated',
    visitIdMode: 'memory',
    notice: fixtureFacts('posthog-eu')
  };

  it('takes the modes and facts from the projection', () => {
    expect(
      noticeConfigOf({
        app: 'contestant',
        projection,
        trackEvents: true,
        appOpen: false,
        surveyLinkShown: false
      })
    ).toEqual({
      app: 'contestant',
      active: true,
      consentMode: 'gated',
      visitIdMode: 'memory',
      trackEvents: true,
      appOpen: false,
      survey: 'off',
      facts: fixtureFacts('posthog-eu')
    });
  });

  it('reads the survey as off, on, or on with the visit id from the link template', () => {
    const base = { app: 'voter' as const, projection, trackEvents: true, appOpen: true };
    expect(
      noticeConfigOf({ ...base, surveyLinkShown: false, surveyLinkTemplate: 'https://s.example/{sessionId}' }).survey
    ).toBe('off');
    expect(noticeConfigOf({ ...base, surveyLinkShown: true }).survey).toBe('off');
    expect(noticeConfigOf({ ...base, surveyLinkShown: true, surveyLinkTemplate: 'https://s.example/' }).survey).toBe(
      'on'
    );
    expect(
      noticeConfigOf({ ...base, surveyLinkShown: true, surveyLinkTemplate: 'https://s.example/?v={ sessionId }' })
        .survey
    ).toBe('onWithVisitId');
  });

  it('carries no facts for an inactive projection', () => {
    const config = noticeConfigOf({
      app: 'voter',
      projection: INACTIVE_PROJECTION,
      trackEvents: true,
      appOpen: true,
      surveyLinkShown: false
    });
    expect(config.active).toBe(false);
    expect(config.facts).toBeUndefined();
  });
});
