<!--@component

# Contestant app privacy page

Shows the Contestant App's registry statement and other terms of use (`TermsOfUse`), then how the Contestant App handles usage data, and lets the contestant change the Contestant App's consent choice.

### Settings

- `analytics.trackEvents`: Whether the notice describes collected usage events or says that only page loads are counted, and whether the consent control is shown.

### Analytics

Read from `contestantCtx.analyticsPolicy.current` and stated by the notice built from the live configuration (`buildPrivacySections` for the Contestant App):

- `projection.active` and `projection.notice`: Without an active provider or its notice facts the notice says that nothing is collected and page loads are not counted.
- Otherwise the notice describes the server's pageview count, the usage data in the deployment's consent mode, the controller, the retention period, the processor and the hosting.
- The `DataConsent` control is shown after the usage-data section only when the contestant has a choice to make, the same condition under which the terms-of-use view offers the opt-in: `shouldShowConsentChoice` holds (a provider is configured, no Global Privacy Control, `analytics.trackEvents` is on and the consent mode is `gated`) and the notice facts are present. It changes the Contestant App's own choice (`contestantConsent`), which neither the voter app nor the Admin App reads; declining after a grant withdraws the consent in one click.
-->

<script lang="ts">
  import { TermsOfUse } from '$contestant/components/termsOfUse';
  import { MainContent } from '$layouts/main';
  import { buildConsentPrompt, buildPrivacySections } from '$lib/analytics/notice';
  import { Button } from '$lib/components/button';
  import { HeroEmoji } from '$lib/components/heroEmoji';
  import { shouldShowConsentChoice } from '$lib/contexts/app/tracking/sendPolicy';
  import { getContestantContext } from '$lib/contexts/contestant';
  import { ConsentNotice, DataConsent, noticeConfigFor } from '$lib/dynamic-components/dataConsent';

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const contestantCtx = getContestantContext();
  const { getRoute, t } = contestantCtx;

  // analyticsPolicy and appSettings are reactive accessors — read via contestantCtx.X, never destructure.
  const config = $derived(
    noticeConfigFor('contestant', contestantCtx.analyticsPolicy.current, contestantCtx.appSettings.survey)
  );
  const sections = $derived(buildPrivacySections(config));
  // The control goes right after the usage-data section, which describes the choice it makes; without that section, after all of them.
  const splitAt = $derived.by(() => {
    const events = sections.findIndex((section) => section.id === 'events');
    return events === -1 ? sections.length : events + 1;
  });
  const showConsentControl = $derived(
    shouldShowConsentChoice(contestantCtx.analyticsPolicy.current) && buildConsentPrompt(config) !== undefined
  );
</script>

<MainContent title={t('contestantApp.privacy.title')}>
  {#snippet hero()}
    <figure role="presentation">
      <HeroEmoji emoji={t('dynamic.contestantAppPrivacy.heroEmoji')} />
    </figure>
  {/snippet}

  <div class="my-lg gap-xl flex flex-col">
    <TermsOfUse />
    <div class="grid">
      <ConsentNotice sections={sections.slice(0, splitAt)} data-testid="contestant-privacy-notice" />
      {#if showConsentControl}
        <DataConsent description="inline" class="bg-base-300 p-lg mt-md rounded-lg" />
      {/if}
      {#if splitAt < sections.length}
        <ConsentNotice sections={sections.slice(splitAt)} />
      {/if}
    </div>
  </div>

  {#snippet primaryActions()}
    <Button
      icon="next"
      variant="main"
      text={t('common.home')}
      href={getRoute.current(contestantCtx.isAuthenticated ? 'ContestantAppHome' : 'ContestantAppLogin')}
      data-testid="contestant-privacy-home" />
  {/snippet}
</MainContent>
