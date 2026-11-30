<!--@component

# Privacy page

Describes how the voter app handles the visitor's data, and lets the visitor change the voter app's consent choice.

The page shows the publisher's own privacy text (`dynamic.privacy.content`), then the notice built from the live configuration (`buildPrivacySections`), then how the browser stores the visitor's answers (`privacy.cookies.*`).

### Settings

- `analytics.trackEvents`: Whether the notice describes collected usage events or says that only page loads are counted, and whether the consent control is shown.
- `survey.linkTemplate` and `survey.showIn`: Whether the notice says that the visit's identifier is added to the survey link.

### Analytics

Read from `ctx.analyticsPolicy.current` and stated by the notice:

- `projection.active` and `projection.notice`: Without an active provider or its notice facts the notice says that nothing is collected and page loads are not counted.
- `appOpen`: While the voter app is closed the notice says that nothing is counted or collected.
- Otherwise the notice describes the server's pageview count and its time window, the usage data in the deployment's consent mode (`projection.consentMode`) and visit-id mode (`projection.visitIdMode`), the controller, the retention period, the processor and its region, and the hosting.
- The `DataConsent` control is shown after the usage-data section only when the visitor has a choice to make: the relay is usable (`relayUsable`, so not under Global Privacy Control), `trackEvents` is on, the consent mode is `gated`, the voter app is open and the notice facts are present. Declining there after a grant withdraws the consent in one step.
-->

<script lang="ts">
  import { MainContent } from '$layouts/main';
  import { buildConsentPrompt, buildPrivacySections } from '$lib/analytics/notice';
  import { Button } from '$lib/components/button';
  import { HeadingGroup, PreHeading } from '$lib/components/headingGroup';
  import { HeroEmoji } from '$lib/components/heroEmoji';
  import { getAppContext } from '$lib/contexts/app';
  import { relayUsable } from '$lib/contexts/app/tracking/sendPolicy';
  import { getLayoutContext } from '$lib/contexts/layout';
  import { ConsentNotice, DataConsent, noticeConfigFor } from '$lib/dynamic-components/dataConsent';
  import { sanitizeHtml } from '$lib/utils/sanitize';

  const ctx = getAppContext();
  const { getRoute, t } = ctx;
  // analyticsPolicy and appSettings are reactive accessors — read via ctx.X, never destructure.
  const config = $derived(noticeConfigFor('voter', ctx.analyticsPolicy.current, ctx.appSettings.survey));
  const sections = $derived(buildPrivacySections(config));
  // The control goes right after the usage-data section, which describes the choice it makes; without that section, after all of them.
  const splitAt = $derived.by(() => {
    const events = sections.findIndex((section) => section.id === 'events');
    return events === -1 ? sections.length : events + 1;
  });
  // A choice exists exactly when the configuration gives a prompt and Global Privacy Control does not answer it already.
  const showConsentControl = $derived(
    buildConsentPrompt(config) !== undefined && relayUsable(ctx.analyticsPolicy.current)
  );

  const { topBarSettings } = getLayoutContext();
  topBarSettings.use({
    actions: {
      return: 'show',
      returnButtonLabel: t('common.returnHome')
    }
  });
</script>

<MainContent title={t('privacy.title')}>
  {#snippet hero()}
    <figure role="presentation">
      <HeroEmoji emoji={t('dynamic.privacy.heroEmoji')} />
    </figure>
  {/snippet}

  {#snippet heading()}
    <HeadingGroup>
      <PreHeading class="text-primary">{t('dynamic.appName')}</PreHeading>
      <h1 tabindex="-1">{t('privacy.title')}</h1>
    </HeadingGroup>
  {/snippet}

  <div class="grid" data-testid="voter-privacy-content">
    <div>
      {@html sanitizeHtml(t('dynamic.privacy.content'))}
    </div>
    <ConsentNotice sections={sections.slice(0, splitAt)} data-testid="voter-privacy-notice" />
    {#if showConsentControl}
      <DataConsent description="inline" class="bg-base-300 p-lg mt-md rounded-lg" />
    {/if}
    {#if splitAt < sections.length}
      <ConsentNotice sections={sections.slice(splitAt)} />
    {/if}
    <h2 class="mt-lg mb-md">{t('privacy.cookies.title')}</h2>
    <div>
      {@html sanitizeHtml(t('privacy.cookies.content'))}
    </div>
  </div>

  {#snippet primaryActions()}
    <Button
      variant="main"
      href={getRoute.current('Home')}
      text={t('common.returnHome')}
      data-testid="voter-privacy-return" />
  {/snippet}
</MainContent>
