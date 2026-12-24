<!--
@component Show buttons opting in or out of data collection and possibly information about data collection.

### Dynamic component

Accesses `AppContext` to read and set the consent. The choice shown and changed is the one that applies on the current route (`analyticsPolicy.current.consent`): the Contestant App's own choice on its routes, the voter app's elsewhere. A voter grant that does not cover the research tracking id the tab holds is shown as no choice, so that it can be given again. The description is `common.privacy.dataCollection.content`, or `common.privacy.dataCollection.contentTracked` while the tab holds a research tracking id (`research.holdsTrackingId`), with `privacy.dataCollection.info` as its note. It names no analytics provider. Whether the component is offered at all is decided by the page that renders it.

### Properties

- `description`: Whether and how to show the data consent description. Default: `'modal'`
  - `'none'`: Don't show the description.
  - `'inline'`: Show the consent description and the current consent status above the buttons.
  - `'modal'`: Show a button that opens the description in a modal.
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
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { consentPreferenceKey } from '#lib/contexts/app/tracking/sendPolicy.ts';
  import { assertTranslationKey } from '#lib/i18n/utils/assertTranslationKey.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { sanitizeHtml } from '#lib/utils/sanitize.ts';
  import { page } from '$app/state';
  import { DataConsentInfoButton } from './';
  import type { ConsentStatus } from '#lib/contexts/app/userPreferences.type.ts';
  import type { DataConsentProps } from './DataConsent.type';

  let { description = 'modal', onChange, ...restProps }: DataConsentProps = $props();

  const ctx = getAppContext();
  const { userPreferences, setDataConsent, t } = ctx;
  // The consent that applies, which a stored choice may not do; the date is told only of a choice that applies.
  const currentConsent = $derived(ctx.analyticsPolicy.current.consent);
  const consentDate = $derived(
    currentConsent ? userPreferences.current[consentPreferenceKey(page.route.id)]?.date : undefined
  );
  function handleChange(consent: ConsentStatus) {
    if (consent !== currentConsent) setDataConsent(consent);
    onChange?.(consent);
  }
</script>

<div {...concatClass(restProps, 'grid justify-items-center')}>
  {#if description === 'inline'}
    <div>
      <p>
        {@html sanitizeHtml(
          ctx.research.holdsTrackingId
            ? t('common.privacy.dataCollection.contentTracked')
            : t('common.privacy.dataCollection.content')
        )}
      </p>
      <p>{t('privacy.dataCollection.info')}</p>
    </div>
    <p class="mt-md text-center font-bold">
      {t(assertTranslationKey(`privacy.dataConsentIntro.${currentConsent ?? 'indetermined'}`), {
        consentDate: new Date(consentDate ?? '')
      })}
    </p>
  {/if}
  <Button
    onclick={() => handleChange('granted')}
    variant="main"
    iconPos="left"
    disabled={currentConsent === 'granted'}
    icon={currentConsent === 'granted' ? 'check' : undefined}
    text={t('privacy.dataConsentLabel.granted')} />
  <Button
    onclick={() => handleChange('denied')}
    color="warning"
    iconPos="left"
    disabled={currentConsent === 'denied'}
    icon={currentConsent === 'denied' ? 'check' : undefined}
    text={t('privacy.dataConsentLabel.denied')} />
  {#if description === 'modal'}
    <DataConsentInfoButton color="neutral" variant="normal" />
  {/if}
</div>
