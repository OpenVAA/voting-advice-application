import type { TranslationKey } from '$lib/types/generated/translationKey';
import type { AnalyticsApp, AnalyticsNoticeFacts, ConsentMode, VisitIdMode } from '../modes';

/** Whether the survey link is shown, and whether it carries the visit id. */
export type NoticeSurvey = 'off' | 'on' | 'onWithVisitId';

/** The live configuration a privacy notice describes. */
export type NoticeConfig = {
  /** The app the notice is shown in. */
  app: AnalyticsApp;
  /** Whether a provider is configured, so that anything sent is kept. */
  active: boolean;
  /** The consent mode of the deployment. */
  consentMode: ConsentMode;
  /** The visit-id mode of the deployment. */
  visitIdMode: VisitIdMode;
  /** The `trackEvents` setting: whether any event other than the server's pageview count is collected. */
  trackEvents: boolean;
  /** Whether the project's voter app is open. Read only for the voter app. */
  appOpen: boolean;
  /** The survey link's state. */
  survey: NoticeSurvey;
  /** The deployment's notice facts. Absent facts make the notice describe an inactive provider. */
  facts?: AnalyticsNoticeFacts;
};

/** One sentence of a notice: a translation key and the parameters it is rendered with. */
export type NoticePart = {
  /** The key of the sentence. */
  key: TranslationKey;
  /** The values of the sentence's placeholders. */
  params?: Record<string, string | number>;
};

/** One section of a privacy page: a heading and its sentences. */
export type NoticeSection = {
  /** A stable identifier of the section, unique within one page. */
  id: string;
  /** The key of the section's heading. */
  heading: TranslationKey;
  /** The sentences of the section, in order. */
  parts: ReadonlyArray<NoticePart>;
};
