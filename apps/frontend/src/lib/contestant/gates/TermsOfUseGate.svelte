<!--
@component Show the terms of use to a signed-in user who has not accepted them for this project, with a button for accepting and continuing and another for logging out. Accepting records the acceptance and reruns the page's loads, so the page the user asked for replaces this view. A failed acceptance is reported and the form stays.

Accepting the terms never writes a consent. When a consent can be asked (`shouldShowConsentChoice`, with the notice facts present), the Contestant App's usage-data notice and an unticked opt-in box (`UsageDataOptIn`) are shown under the terms, independent of the acceptance: the box itself writes the Contestant App's own choice (`contestantConsent`) when it is changed, and the terms can be accepted with it unticked. When no choice is offered but a provider is configured, one line points to the Contestant privacy page instead.

Its Log out is the shared `LogoutButton`.

### Dynamic component

Accesses `ContestantContext`: `acceptTermsOfUse`, `logout`, `getRoute`, `analyticsPolicy` and `appSettings`.

### Properties

None.

### Usage

```tsx
<TermsOfUseGate />
```
-->

<script lang="ts">
  import { log } from '@openvaa/app-shared';
  import { tick } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import { TermsOfUseForm, UsageDataOptIn } from '$contestant/components/termsOfUse';
  import { MainContent } from '$layouts/main';
  import { buildConsentPrompt } from '$lib/analytics/notice';
  import { Button } from '$lib/components/button';
  import { ErrorMessage } from '$lib/components/errorMessage';
  import { HeroEmoji } from '$lib/components/heroEmoji';
  import { shouldShowConsentChoice } from '$lib/contexts/app/tracking/sendPolicy';
  import { getContestantContext } from '$lib/contexts/contestant/contestantContext.svelte';
  import { noticeConfigFor } from '$lib/dynamic-components/dataConsent';
  import { LogoutButton } from '$lib/dynamic-components/logoutButton';

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const ctx = getContestantContext();
  const { t, getRoute, logout, acceptTermsOfUse } = ctx;

  ////////////////////////////////////////////////////////////////////
  // Accept the terms of use or log out
  ////////////////////////////////////////////////////////////////////

  let status = $state<ActionStatus>('idle');
  let termsAccepted = $state(false);
  // analyticsPolicy and appSettings are reactive accessors: read via ctx.X, never destructure.
  const showConsentChoice = $derived(
    shouldShowConsentChoice(ctx.analyticsPolicy.current) &&
      buildConsentPrompt(noticeConfigFor('contestant', ctx.analyticsPolicy.current, ctx.appSettings.survey)) !==
        undefined
  );

  async function handleSubmit() {
    if (!termsAccepted) return;
    // Continue is natively disabled while the acceptance runs, and a browser may drop the focus of a button that becomes disabled.
    const focused = document.activeElement;
    status = 'loading';
    try {
      const result = await acceptTermsOfUse();
      if (result?.type !== 'success') throw new Error('The terms-of-use acceptance was not recorded.');
    } catch (error) {
      log.error('Failed to record the terms-of-use acceptance', { err: error });
      status = 'error';
      await tick();
      if (focused instanceof HTMLElement && document.activeElement === document.body) focused.focus();
      return;
    }
    // Awaited so that Continue keeps its loading state until the page has its new data. Only the rerun load, reading the stored acceptance, removes this view. The acceptance is stored by now, so a failed rerun is not a failed save: it is logged, and Continue reruns the load again, since accepting again is harmless.
    try {
      await invalidateAll();
    } catch (error) {
      log.error('Failed to rerun the loads after the terms-of-use acceptance was recorded', { err: error });
    }
    status = 'idle';
  }
</script>

<MainContent title={t('dynamic.contestantAppPrivacy.consent.title')}>
  {#snippet hero()}
    <figure role="presentation">
      <HeroEmoji emoji={t('dynamic.contestantAppPrivacy.consent.heroEmoji')} />
    </figure>
  {/snippet}
  <TermsOfUseForm bind:termsAccepted />
  {#if showConsentChoice}
    <UsageDataOptIn class="mb-md bg-base-300 p-lg w-full rounded-lg" />
  {:else if ctx.analyticsPolicy.current.projection.active}
    <p class="mb-md text-center">
      <a href={getRoute.current('ContestantAppPrivacy')} class="link">{t('privacy.notice.page.link')}</a>
    </p>
  {/if}
  {#if status === 'error'}
    <ErrorMessage
      inline
      role="alert"
      class="my-md"
      message={t('contestantApp.error.saveFailed')}
      data-testid="tou-save-error" />
  {/if}
  {#snippet primaryActions()}
    <Button
      text={t('common.continue')}
      variant="main"
      disabled={!termsAccepted}
      loading={status === 'loading'}
      onclick={handleSubmit}
      data-testid="terms-of-use-submit" />
    <LogoutButton {logout} icon={undefined} />
  {/snippet}
</MainContent>
