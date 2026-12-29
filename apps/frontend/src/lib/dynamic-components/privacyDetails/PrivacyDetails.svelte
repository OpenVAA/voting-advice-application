<!--@component

# Privacy details

The sections of a privacy page that the app generates from the project's settings: who is responsible for the data, who processes it for the publisher and the reader's rights.

### Properties

- `settings`: The project's effective settings, read as described below.
- `audience`: The app the page is in, `voter` or `contestant`. Mail, bank identification and AI processing are described to contestants only.
- `analyticsActive`: Whether an analytics provider receives usage data.

### Settings

- `privacy`: The publisher's own details. A member not stored leaves its sentence out, except the contact address, which falls back to `admin.email`.
- `contestantApp.servedEntityTypes`: A registration mode `identity_provider` adds the bank identification line.

### Usage

```tsx
<PrivacyDetails settings={ctx.appSettings} audience="voter" analyticsActive={policy.projection.active} />
```
-->

<script lang="ts">
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { privacyDetails } from './privacyDetails';
  import type { PrivacyDetailsProps } from './PrivacyDetails.type';

  const { settings, audience, analyticsActive }: PrivacyDetailsProps = $props();

  const { t, translate, locale } = getComponentContext();

  const details = $derived(privacyDetails({ settings, audience, analyticsActive }));
  const ownProcessors = $derived(translate(details.ownProcessors));
  const deletionDate = $derived(
    details.deletionDate &&
      new Date(`${details.deletionDate}T00:00:00Z`).toLocaleDateString(locale, { dateStyle: 'long', timeZone: 'UTC' })
  );
</script>

{#if details.controllerName || details.contactEmail || details.dataProtectionOfficer}
  <section data-testid="privacy-details-controller">
    <h2 class="mt-lg mb-md">{t('privacy.details.controllerTitle')}</h2>
    {#if details.controllerName}
      <p>{t('privacy.details.controller', { name: details.controllerName })}</p>
    {/if}
    {#if details.contactEmail}
      <p>{t('privacy.details.contact', { email: details.contactEmail })}</p>
    {/if}
    {#if details.dataProtectionOfficer}
      <p>{t('privacy.details.officer', { officer: details.dataProtectionOfficer })}</p>
    {/if}
  </section>
{/if}
<section data-testid="privacy-details-processors">
  <h2 class="mt-lg mb-md">{t('privacy.details.processorsTitle')}</h2>
  <ul class="ps-lg list-disc">
    {#each details.processors as processor (processor)}
      <li data-testid="privacy-details-processor-{processor}">{t(`privacy.details.${processor}`)}</li>
    {/each}
  </ul>
  {#if ownProcessors}
    <p class="mt-md whitespace-pre-line">{ownProcessors}</p>
  {/if}
</section>
{#if deletionDate}
  <section data-testid="privacy-details-deletion">
    <h2 class="mt-lg mb-md">{t('privacy.details.deletionTitle')}</h2>
    <p>{t('privacy.details.deletion', { date: deletionDate })}</p>
  </section>
{/if}
<section data-testid="privacy-details-rights">
  <h2 class="mt-lg mb-md">{t('privacy.details.rightsTitle')}</h2>
  <p>{t('privacy.details.rights')}</p>
  <p>
    {details.supervisoryAuthority
      ? t('privacy.details.authority', { authority: details.supervisoryAuthority })
      : t('privacy.details.authorityGeneric')}
    {#if details.supervisoryAuthorityUrl}
      <a href={details.supervisoryAuthorityUrl} rel="noopener noreferrer">{details.supervisoryAuthorityUrl}</a>
    {/if}
  </p>
</section>
