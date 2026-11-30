<!--@component

# Admin app privacy page

Shows how the Admin App handles usage data, and lets the administrator change the Admin App's consent choice. The page is open signed in and signed out alike, and loads nothing but the notice built from the live configuration and the choice stored in this browser.

### Analytics

Read from `adminCtx.analyticsPolicy.current` and stated by the notice built from the live configuration (`buildPrivacySections` for the Admin App):

- `projection.active` and `projection.notice`: Without an active provider or its notice facts the notice says that nothing is collected and page loads are not counted.
- Otherwise the notice describes the server's pageview count, the Admin App's usage data in the deployment's consent mode, the controller, the retention period, the processor and the hosting.
- The `DataConsent` control is shown after the usage-data section only when the administrator has a choice to make: `shouldShowConsentChoice` holds (a provider is configured, no Global Privacy Control, `analytics.trackEvents` is on and the consent mode is `gated`) and the notice facts are present. It changes the Admin App's own choice (`adminConsent`), which neither the voter app nor the Contestant App reads; declining after a grant withdraws the consent in one click.
-->

<script lang="ts">
  import { MainContent } from '$layouts/main';
  import { buildConsentPrompt, buildPrivacySections } from '$lib/analytics/notice';
  import { Button } from '$lib/components/button';
  import { getAdminContext } from '$lib/contexts/admin';
  import { shouldShowConsentChoice } from '$lib/contexts/app/tracking/sendPolicy';
  import { ConsentNotice, DataConsent, noticeConfigFor } from '$lib/dynamic-components/dataConsent';

  const adminCtx = getAdminContext();
  const { getRoute, t } = adminCtx;

  // analyticsPolicy and appSettings are reactive accessors — read via adminCtx.X, never destructure.
  const config = $derived(noticeConfigFor('admin', adminCtx.analyticsPolicy.current, adminCtx.appSettings.survey));
  const sections = $derived(buildPrivacySections(config));
  // The control goes right after the usage-data section, which describes the choice it makes; without that section, after all of them.
  const splitAt = $derived.by(() => {
    const events = sections.findIndex((section) => section.id === 'events');
    return events === -1 ? sections.length : events + 1;
  });
  const showConsentControl = $derived(
    shouldShowConsentChoice(adminCtx.analyticsPolicy.current) && buildConsentPrompt(config) !== undefined
  );
</script>

<MainContent title={t('privacy.notice.page.title')}>
  <div class="my-lg grid" data-testid="admin-privacy-content">
    <ConsentNotice sections={sections.slice(0, splitAt)} />
    {#if showConsentControl}
      <DataConsent description="inline" class="bg-base-300 p-lg mt-md rounded-lg" />
    {/if}
    {#if splitAt < sections.length}
      <ConsentNotice sections={sections.slice(splitAt)} />
    {/if}
  </div>

  {#snippet primaryActions()}
    <Button
      icon="next"
      variant="main"
      text={t('common.home')}
      href={getRoute.current(adminCtx.isAuthenticated ? 'AdminAppHome' : 'AdminAppLogin')}
      data-testid="admin-privacy-return" />
  {/snippet}
</MainContent>
