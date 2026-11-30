import { ANALYTICS_APPS, ANALYTICS_PROCESSORS, CONSENT_MODES, VISIT_ID_MODES } from '../modes';
import type { AnalyticsNoticeFacts, AnalyticsProcessor } from '../modes';
import type { NoticeConfig, NoticeSurvey } from './notice.type';

/** The survey states a notice distinguishes. */
export const NOTICE_SURVEYS: ReadonlyArray<NoticeSurvey> = ['off', 'on', 'onWithVisitId'];

/** The controller every enumerated configuration names. */
export const FIXTURE_CONTROLLER = { name: 'Example Research Foundation', contact: 'privacy@example.org' };

/** The retention period every enumerated configuration states, chosen so that it appears in no other text. */
export const FIXTURE_RETENTION_DAYS = 417;

/**
 * The notice facts of one enumerated configuration.
 * @param processor - The processor the facts name.
 */
export function fixtureFacts(processor: AnalyticsProcessor): AnalyticsNoticeFacts {
  return { retentionDays: FIXTURE_RETENTION_DAYS, controller: { ...FIXTURE_CONTROLLER }, processor };
}

/**
 * Every notice configuration: each app, provider state, consent mode, visit-id mode, `trackEvents` value, voter-app state and survey state, once with notice facts and once without. The facts' processor rotates through every processor class across the enumeration.
 */
export function allNoticeConfigs(): Array<NoticeConfig> {
  const configs: Array<NoticeConfig> = [];
  for (const withFacts of [true, false]) {
    let index = 0;
    for (const app of ANALYTICS_APPS)
      for (const active of [true, false])
        for (const consentMode of CONSENT_MODES)
          for (const visitIdMode of VISIT_ID_MODES)
            for (const trackEvents of [true, false])
              for (const appOpen of [true, false])
                for (const survey of NOTICE_SURVEYS) {
                  const config: NoticeConfig = { app, active, consentMode, visitIdMode, trackEvents, appOpen, survey };
                  if (withFacts) config.facts = fixtureFacts(ANALYTICS_PROCESSORS[index % ANALYTICS_PROCESSORS.length]);
                  configs.push(config);
                  index++;
                }
  }
  return configs;
}

/**
 * A short label of a configuration for a test title.
 * @param config - The configuration.
 */
export function describeConfig(config: NoticeConfig): string {
  const { app, active, consentMode, visitIdMode, trackEvents, appOpen, survey, facts } = config;
  return [
    app,
    active ? 'active' : 'inactive',
    consentMode,
    visitIdMode,
    trackEvents ? 'events' : 'noEvents',
    appOpen ? 'open' : 'closed',
    survey,
    facts ? facts.processor : 'noFacts'
  ].join(' ');
}
