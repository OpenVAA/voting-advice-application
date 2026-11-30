<!--
@component Show the two choices of data collection consent, agree and decline, as two buttons of equal prominence, and possibly a description.

### Dynamic component

Accesses `AppContext` to set and read `userPreferences`. The choice shown and changed is the one of `app` when it is given, otherwise of the app the current route belongs to (`consentPreferenceKey`): each of the three apps keeps its own, `dataCollection` in the voter app, `contestantConsent` in the Contestant App and `adminConsent` in the Admin App, and none reads another's. With no `app` on a route outside the three apps there is no choice, and the component renders nothing. Whether the component is offered at all is decided by the page that renders it.

Agree and decline are the same kind of button, side by side or stacked in one grid, agree first: neither choice is drawn with more weight. The button of the current choice is disabled and marked with a check, so a grant is withdrawn with one click on decline.

### Properties

- `app`: The app whose choice is shown and changed. Default: the app of the current route.
- `description`: Whether and how to show the data consent description. Default: `'modal'`
  - `'none'`: Don't show the description.
  - `'inline'`: State the current choice (`privacy.notice.choice.current.*`) above the buttons.
  - `'modal'`: Show a button that opens the notice of the current app in a modal.
- Any valid attributes of a `<div>` element.

### Callback Props

- `onChange`: Called when the user changes their data collection consent. Receives the new `consent` value.

### Usage

```tsx
<DataConsent/>
<DataConsent description="none"/>
```
-->

<script lang="ts">
  import { page } from '$app/state';
  import { Button } from '$lib/components/button';
  import { getAppContext } from '$lib/contexts/app';
  import { consentKeyOfApp, consentPreferenceKey } from '$lib/contexts/app/tracking/sendPolicy';
  import { concatClass } from '$lib/utils/components';
  import { DataConsentInfoButton } from './';
  import type { ConsentStatus } from '$lib/contexts/app/userPreferences.type';
  import type { DataConsentProps } from './DataConsent.type';

  let { app, description = 'modal', onChange, ...restProps }: DataConsentProps = $props();

  const ctx = getAppContext();
  const { setDataConsent, t } = ctx;
  const key = $derived(app ? consentKeyOfApp(app) : consentPreferenceKey(page.route.id));
  // userPreferences is a reactive handle — read via ctx.userPreferences.current, never destructure.
  const consent = $derived(key ? ctx.userPreferences.current[key]?.consent : undefined);
  const currentKey = $derived(
    consent === 'granted'
      ? 'privacy.notice.choice.current.granted'
      : consent === 'denied'
        ? 'privacy.notice.choice.current.denied'
        : 'privacy.notice.choice.current.none'
  );

  function handleChange(choice: ConsentStatus) {
    if (choice !== consent) setDataConsent(choice, app);
    onChange?.(choice);
  }
</script>

{#if key}
  <div {...concatClass(restProps, 'grid justify-items-stretch gap-md')}>
    {#if description === 'inline'}
      <p class="my-0 text-center font-bold">{t(currentKey)}</p>
    {/if}
    <div class="gap-md grid grid-cols-1 sm:grid-cols-2">
      <Button
        onclick={() => handleChange('granted')}
        variant="prominent"
        iconPos="left"
        disabled={consent === 'granted'}
        icon={consent === 'granted' ? 'check' : undefined}
        text={t('privacy.notice.choice.accept')} />
      <Button
        onclick={() => handleChange('denied')}
        variant="prominent"
        iconPos="left"
        disabled={consent === 'denied'}
        icon={consent === 'denied' ? 'check' : undefined}
        text={t('privacy.notice.choice.decline')} />
    </div>
    {#if description === 'modal'}
      <DataConsentInfoButton class="justify-self-center" color="neutral" variant="normal" />
    {/if}
  </div>
{/if}
