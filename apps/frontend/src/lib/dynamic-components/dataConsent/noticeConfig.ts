import { noticeConfigOf } from '$lib/analytics/notice';
import type { AnalyticsApp } from '$lib/analytics/modes';
import type { NoticeConfig } from '$lib/analytics/notice';
import type { SendPolicyInput } from '$lib/contexts/app/tracking/sendPolicy';

/**
 * The notice configuration of an app from the analytics policy and the survey settings. The survey link is shown only in the voter app, and only when `survey.showIn` names a place for it.
 * @param app - The app the notice is shown in.
 * @param policy - The analytics policy, `ctx.analyticsPolicy.current`.
 * @param survey - The `survey` application setting.
 */
export function noticeConfigFor(
  app: AnalyticsApp,
  policy: Pick<SendPolicyInput, 'projection' | 'trackEvents' | 'appOpen'>,
  survey: AppSettings['survey']
): NoticeConfig {
  return noticeConfigOf({
    app,
    projection: policy.projection,
    trackEvents: policy.trackEvents,
    appOpen: policy.appOpen,
    surveyLinkShown: app === 'voter' && (survey?.showIn?.length ?? 0) > 0,
    surveyLinkTemplate: survey?.linkTemplate
  });
}
