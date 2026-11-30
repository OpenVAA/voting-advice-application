<!--
@component A checkbox by which a contestant agrees that usage data about their use of the Contestant App is collected, with the Contestant App's notice above it. Ticked means consent.

The notice is the Contestant App's consent prompt built from the live configuration (`buildConsentPrompt`): the usage data, its purpose, the legal basis, the controller, the processor, the retention period, refusal, withdrawal and that the choice applies to this browser only. It describes the box through `aria-describedby`. Without the notice facts nothing is rendered, so consent is never asked without the notice.

The box is unticked unless this browser already holds a grant made in the Contestant App (`contestantConsent`). Ticking it writes `granted` and unticking it writes `denied` through `setDataConsent`, which on a Contestant App route writes the Contestant App's own choice; the voter app's and the Admin App's choices are never touched. Leaving it alone writes nothing. Whether the component is offered at all is decided by its caller.

### Dynamic component

Accesses `AppContext`: `userPreferences`, `analyticsPolicy`, `appSettings` and `setDataConsent`.

### Properties

- Any valid attributes of a `<div>` element

### Usage

```tsx
<UsageDataOptIn />
```
-->

<script lang="ts">
  import { buildConsentPrompt } from '$lib/analytics/notice';
  import { getAppContext } from '$lib/contexts/app';
  import { ConsentNotice, noticeConfigFor } from '$lib/dynamic-components/dataConsent';
  import { concatClass } from '$lib/utils/components';
  import type { UsageDataOptInProps } from './UsageDataOptIn.type';

  const restProps: UsageDataOptInProps = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // analyticsPolicy, appSettings and userPreferences are reactive accessors — read via ctx.X, never destructure.
  const ctx = getAppContext();
  const { setDataConsent, t } = ctx;

  ////////////////////////////////////////////////////////////////////
  // Build content
  ////////////////////////////////////////////////////////////////////

  const descriptionId = $props.id();
  const prompt = $derived(
    buildConsentPrompt(noticeConfigFor('contestant', ctx.analyticsPolicy.current, ctx.appSettings.survey))
  );
  const granted = $derived(ctx.userPreferences.current.contestantConsent?.consent === 'granted');

  function handleChange(event: Event & { currentTarget: HTMLInputElement }) {
    setDataConsent(event.currentTarget.checked ? 'granted' : 'denied');
  }
</script>

{#if prompt}
  <div {...concatClass(restProps, 'grid gap-md')}>
    <h2 class="my-0">{t(prompt[0].key, prompt[0].params)}</h2>
    <ConsentNotice id={descriptionId} parts={prompt.slice(1)} />
    <label class="gap-sm flex cursor-pointer items-start">
      <input
        type="checkbox"
        class="checkbox"
        name="usageDataOptIn"
        checked={granted}
        onchange={handleChange}
        aria-describedby={descriptionId}
        data-testid="terms-usage-data-opt-in" />
      <span>{t('privacy.notice.optIn.label')}</span>
    </label>
  </div>
{/if}
