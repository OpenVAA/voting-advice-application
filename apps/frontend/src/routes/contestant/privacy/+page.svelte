<!--@component

# Contestant app privacy page

Shows a registry and privacy statement, the details generated from the `privacy` settings (`PrivacyDetails`: who is responsible, the processors with mail, bank identification and AI processing when they apply, and the reader's rights), and what a support message holds, who reads it and when its personal details are erased.

### Analytics

Read from `contestantCtx.analyticsPolicy.current`:

- The `DataConsent` control is shown when the contestant has a choice to make, the same condition under which the terms-of-use view offers the opt-out (`shouldShowContestantOptOut`): analytics is active, no Global Privacy Control, `analytics.trackEvents` is on and the consent mode is `gated`. It lets the contestant change the choice made when accepting the terms, the Contestant App's own choice (`contestantDataConsent`), which the voter app never reads.

Read from `contestantCtx.research`, whether or not a provider is configured:

- `testCondition` set shows that the tab is part of a study and that its group's name goes with the usage data (`contestantApp.privacy.testCondition`).
- `holdsTrackingId` shows that the tab holds a research identifier that goes with the usage events the contestant has allowed (`contestantApp.privacy.trackingId`). The sentence is shown only where the identifier can be sent from the Contestant App: when it is being sent (`mayAttachTrackingId`) or the contestant has the choice (`shouldShowContestantOptOut`). In consent-free mode neither holds.
-->

<script lang="ts">
  import { TermsOfUse } from '#contestant/components/termsOfUse/index.ts';
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { HeroEmoji } from '#lib/components/heroEmoji/index.ts';
  import { mayAttachTrackingId, shouldShowContestantOptOut } from '#lib/contexts/app/tracking/sendPolicy.ts';
  import { getContestantContext } from '#lib/contexts/contestant/index.ts';
  import { DataConsent } from '#lib/dynamic-components/dataConsent/index.ts';
  import { PrivacyDetails } from '#lib/dynamic-components/privacyDetails/index.ts';

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const contestantCtx = getContestantContext();
  const { getRoute, t } = contestantCtx;

  const tellsOfTrackingId = $derived(
    contestantCtx.research.holdsTrackingId &&
      (mayAttachTrackingId(contestantCtx.analyticsPolicy.current) ||
        shouldShowContestantOptOut(contestantCtx.analyticsPolicy.current))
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
    {#if contestantCtx.research.testCondition !== undefined}
      <p data-testid="contestant-privacy-test-condition">{t('contestantApp.privacy.testCondition')}</p>
    {/if}
    {#if tellsOfTrackingId}
      <p data-testid="contestant-privacy-tracking-id">{t('contestantApp.privacy.trackingId')}</p>
    {/if}
    <PrivacyDetails
      settings={contestantCtx.appSettings}
      audience="contestant"
      analyticsActive={contestantCtx.analyticsPolicy.current.projection.active} />
    <section>
      <h2>{t('support.title')}</h2>
      <p>{t('contestantApp.privacy.supportTickets')}</p>
    </section>
    {#if shouldShowContestantOptOut(contestantCtx.analyticsPolicy.current)}
      <DataConsent description="inline" class="bg-base-300 p-lg rounded-lg" />
    {/if}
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
