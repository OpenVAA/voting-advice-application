import { linkTemplateCarriesVisitId } from '$lib/contexts/app/survey.svelte';
import { PAGEVIEW_TIME_WINDOW_MS } from '../constants';
import type { TranslationKey } from '$lib/types/generated/translationKey';
import type { AnalyticsApp, AnalyticsNoticeFacts, AnalyticsProcessor, AnalyticsProjection } from '../modes';
import type { NoticeConfig, NoticePart, NoticeSection, NoticeSurvey } from './notice.type';

/**
 * Every translation key of the privacy notice. The prompt and the privacy sections are built only from these, and the components showing a choice take their labels from them, so the list is closed: a text the notice needs is added here and in every locale.
 */
export const NOTICE_KEYS = [
  'privacy.notice.page.title',
  'privacy.notice.page.link',
  'privacy.notice.prompt.voter.title',
  'privacy.notice.prompt.voter.collected',
  'privacy.notice.prompt.contestant.title',
  'privacy.notice.prompt.contestant.usageData',
  'privacy.notice.prompt.admin.title',
  'privacy.notice.prompt.admin.usageData',
  'privacy.notice.events.voter',
  'privacy.notice.events.contestant',
  'privacy.notice.events.admin',
  'privacy.notice.free.voter',
  'privacy.notice.free.contestant',
  'privacy.notice.free.admin',
  'privacy.notice.free.gpc',
  'privacy.notice.eventsOff',
  'privacy.notice.purpose.research',
  'privacy.notice.purpose.improvement',
  'privacy.notice.linking.withinVisit',
  'privacy.notice.linking.none',
  'privacy.notice.linking.freeAnswersUnlinked',
  'privacy.notice.linking.freeViewsUnlinked',
  'privacy.notice.survey.visitId',
  'privacy.notice.basis.explicitConsent',
  'privacy.notice.basis.consent',
  'privacy.notice.basis.legitimateInterest',
  'privacy.notice.controller',
  'privacy.notice.retention',
  'privacy.notice.processor.posthogEu',
  'privacy.notice.processor.posthogUs',
  'privacy.notice.processor.posthogOther',
  'privacy.notice.processor.log',
  'privacy.notice.hosting',
  'privacy.notice.pageview.counted',
  'privacy.notice.pageview.gpc',
  'privacy.notice.refusal',
  'privacy.notice.withdrawal',
  'privacy.notice.scope.perBrowser',
  'privacy.notice.inactive',
  'privacy.notice.voterClosed',
  'privacy.notice.choice.accept',
  'privacy.notice.choice.decline',
  'privacy.notice.choice.current.granted',
  'privacy.notice.choice.current.denied',
  'privacy.notice.choice.current.none',
  'privacy.notice.optIn.label',
  'privacy.notice.heading.analytics',
  'privacy.notice.heading.pageview',
  'privacy.notice.heading.events',
  'privacy.notice.heading.controller',
  'privacy.notice.heading.processors',
  'privacy.notice.heading.hosting'
] as const satisfies ReadonlyArray<TranslationKey>;

/** One of {@link NOTICE_KEYS}. */
export type NoticeKey = (typeof NOTICE_KEYS)[number];

const PROCESSOR_KEYS: Record<AnalyticsProcessor, NoticeKey> = {
  'posthog-eu': 'privacy.notice.processor.posthogEu',
  'posthog-us': 'privacy.notice.processor.posthogUs',
  'posthog-other': 'privacy.notice.processor.posthogOther',
  log: 'privacy.notice.processor.log'
};

const PAGEVIEW_WINDOW_HOURS = PAGEVIEW_TIME_WINDOW_MS / (60 * 60 * 1000);

function part(key: NoticeKey, params?: Record<string, string | number>): NoticePart {
  return params ? { key, params } : { key };
}

function controllerPart(facts: AnalyticsNoticeFacts): NoticePart {
  return part('privacy.notice.controller', { name: facts.controller.name, contact: facts.controller.contact });
}

function retentionPart(facts: AnalyticsNoticeFacts): NoticePart {
  return part('privacy.notice.retention', { days: facts.retentionDays });
}

function processorPart(facts: AnalyticsNoticeFacts): NoticePart {
  return part(PROCESSOR_KEYS[facts.processor]);
}

/** The facts of a configuration whose provider is active, or `undefined` when nothing is kept. */
function activeFacts(config: NoticeConfig): AnalyticsNoticeFacts | undefined {
  return config.active ? config.facts : undefined;
}

/** Whether the app of a configuration counts and collects at all: the voter app does not while it is closed. */
function appCollects(config: NoticeConfig): boolean {
  return config.app !== 'voter' || config.appOpen;
}

/** The sentences on how an app's events are joined: by the visit id or not at all, which events stay unlinked in `free` mode (the voter's answers and every app's `view`), and in the voter app whether the survey link carries the visit id. */
function linkingParts(config: NoticeConfig): Array<NoticePart> {
  const memory = config.visitIdMode === 'memory';
  const free = config.consentMode === 'free';
  const voter = config.app === 'voter';
  const parts = [part(memory ? 'privacy.notice.linking.withinVisit' : 'privacy.notice.linking.none')];
  if (voter && free) parts.push(part('privacy.notice.linking.freeAnswersUnlinked'));
  if (memory && free) parts.push(part('privacy.notice.linking.freeViewsUnlinked'));
  if (voter && memory && config.survey === 'onWithVisitId') parts.push(part('privacy.notice.survey.visitId'));
  return parts;
}

/**
 * The sentences of the consent prompt of an app, or `undefined` when no prompt may be shown: no active provider, no notice facts, `trackEvents` off, the consent-free mode, or a closed voter app.
 *
 * The voter prompt asks one explicit consent for one research purpose and names the political opinions the answers reveal. The Contestant and Admin prompts ask consent for usage data of their own app, to improve it. Every prompt says how the events are joined.
 * @param config - The live configuration.
 */
export function buildConsentPrompt(config: NoticeConfig): ReadonlyArray<NoticePart> | undefined {
  const facts = activeFacts(config);
  if (!facts || !config.trackEvents || config.consentMode === 'free' || !appCollects(config)) return undefined;
  const closing = [
    controllerPart(facts),
    processorPart(facts),
    retentionPart(facts),
    part('privacy.notice.refusal'),
    part('privacy.notice.withdrawal'),
    part('privacy.notice.scope.perBrowser')
  ];
  if (config.app === 'voter')
    return [
      part('privacy.notice.prompt.voter.title'),
      part('privacy.notice.prompt.voter.collected'),
      part('privacy.notice.purpose.research'),
      part('privacy.notice.basis.explicitConsent'),
      ...linkingParts(config),
      ...closing
    ];
  return [
    part(`privacy.notice.prompt.${config.app}.title`),
    part(`privacy.notice.prompt.${config.app}.usageData`),
    part('privacy.notice.purpose.improvement'),
    part('privacy.notice.basis.consent'),
    ...linkingParts(config),
    ...closing
  ];
}

/** The usage-data section's sentences for an active provider in an app that collects. */
function eventParts(config: NoticeConfig): Array<NoticePart> {
  if (!config.trackEvents) return [part('privacy.notice.eventsOff')];
  const voter = config.app === 'voter';
  const purpose = part(voter ? 'privacy.notice.purpose.research' : 'privacy.notice.purpose.improvement');
  const linking = linkingParts(config);
  if (config.consentMode === 'free')
    return [
      part(`privacy.notice.free.${config.app}`),
      purpose,
      ...linking,
      part('privacy.notice.basis.legitimateInterest'),
      part('privacy.notice.free.gpc')
    ];
  return [
    part(`privacy.notice.events.${config.app}`),
    purpose,
    part(voter ? 'privacy.notice.basis.explicitConsent' : 'privacy.notice.basis.consent'),
    ...linking,
    part('privacy.notice.refusal'),
    part('privacy.notice.withdrawal'),
    part('privacy.notice.scope.perBrowser')
  ];
}

/**
 * The sections of an app's privacy page for the live configuration. The hosting section is always there. Without an active provider or notice facts, and in a closed voter app, the page says that nothing is collected; otherwise it describes the server's pageview count, the usage data the app may collect, the controller, the retention period and the processor.
 * @param config - The live configuration.
 */
export function buildPrivacySections(config: NoticeConfig): ReadonlyArray<NoticeSection> {
  const hosting: NoticeSection = {
    id: 'hosting',
    heading: 'privacy.notice.heading.hosting',
    parts: [part('privacy.notice.hosting')]
  };
  const facts = activeFacts(config);
  if (!facts)
    return [
      { id: 'analytics', heading: 'privacy.notice.heading.analytics', parts: [part('privacy.notice.inactive')] },
      hosting
    ];
  if (!appCollects(config))
    return [
      { id: 'analytics', heading: 'privacy.notice.heading.analytics', parts: [part('privacy.notice.voterClosed')] },
      hosting
    ];
  return [
    {
      id: 'pageview',
      heading: 'privacy.notice.heading.pageview',
      parts: [
        part('privacy.notice.pageview.counted', { hours: PAGEVIEW_WINDOW_HOURS }),
        part('privacy.notice.basis.legitimateInterest'),
        part('privacy.notice.pageview.gpc')
      ]
    },
    { id: 'events', heading: 'privacy.notice.heading.events', parts: eventParts(config) },
    {
      id: 'controller',
      heading: 'privacy.notice.heading.controller',
      parts: [controllerPart(facts), retentionPart(facts)]
    },
    { id: 'processors', heading: 'privacy.notice.heading.processors', parts: [processorPart(facts)] },
    hosting
  ];
}

/**
 * The notice configuration of an app from the live settings.
 * @param input.app - The app the notice is shown in.
 * @param input.projection - The analytics projection the server sent.
 * @param input.trackEvents - The `trackEvents` setting.
 * @param input.appOpen - Whether the project's voter app is open.
 * @param input.surveyLinkShown - Whether the survey link is shown anywhere in the app.
 * @param input.surveyLinkTemplate - The `survey.linkTemplate` setting, if any.
 */
export function noticeConfigOf({
  app,
  projection,
  trackEvents,
  appOpen,
  surveyLinkShown,
  surveyLinkTemplate
}: {
  app: AnalyticsApp;
  projection: AnalyticsProjection;
  trackEvents: boolean;
  appOpen: boolean;
  surveyLinkShown: boolean;
  surveyLinkTemplate?: string;
}): NoticeConfig {
  let survey: NoticeSurvey = 'off';
  if (surveyLinkShown && surveyLinkTemplate)
    survey = linkTemplateCarriesVisitId(surveyLinkTemplate) ? 'onWithVisitId' : 'on';
  const config: NoticeConfig = {
    app,
    active: projection.active,
    consentMode: projection.consentMode,
    visitIdMode: projection.visitIdMode,
    trackEvents,
    appOpen,
    survey
  };
  if (projection.notice) config.facts = projection.notice;
  return config;
}
