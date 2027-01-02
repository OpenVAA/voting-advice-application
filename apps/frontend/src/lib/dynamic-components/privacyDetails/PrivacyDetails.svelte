<!--@component

# Privacy details

The sections of a privacy page that the app generates from the project's settings: who is responsible for the data, who processes it for the publisher and the reader's rights.

### Properties

- `settings`: The project's effective settings, read as described below.
- `audience`: The app the page is in, `voter` or `contestant`. Mail, bank identification and AI processing are described to contestants only.
- `analyticsActive`: Whether an analytics provider receives usage data.
- `headingClass`: Classes of the section headings, for a page whose own layout does not space them. Default: none.

### Settings

- `privacy`: The publisher's own details. A member not stored leaves its sentence out, except the contact address, which falls back to `admin.email`.
- `contestantApp.servedEntityTypes`: A registration mode `identity_provider` adds the bank identification line.

### Usage

```tsx
<PrivacyDetails settings={ctx.appSettings} audience="voter" analyticsActive={policy.projection.active} />
```
-->

<script lang="ts">
  import { botCheckSiteKey } from '#lib/botCheck/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { privacyFacts } from '#lib/privacy/index.ts';
  import type { PrivacyDetailsProps } from './PrivacyDetails.type';

  const { settings, audience, analyticsActive, headingClass = '' }: PrivacyDetailsProps = $props();

  const { t, translate, locale } = getComponentContext();

  const facts = $derived(
    privacyFacts({ settings, audience, analyticsActive, botCheckActive: botCheckSiteKey() !== undefined })
  );
  const processors = $derived(translate(facts.processors));
  const deletionDate = $derived(
    facts.deleteContestantDataOn &&
      new Date(`${facts.deleteContestantDataOn}T00:00:00Z`).toLocaleDateString(locale, {
        dateStyle: 'long',
        timeZone: 'UTC'
      })
  );
</script>

{#if facts.controllerName || facts.contactEmail || facts.dataProtectionOfficer}
  <section data-testid="privacy-details-controller">
    <h2 class={headingClass}>{t('privacy.details.controllerTitle')}</h2>
    {#if facts.controllerName}
      <p>{t('privacy.details.controller', { name: facts.controllerName })}</p>
    {/if}
    {#if facts.contactEmail}
      <p>{t('privacy.details.contact', { email: facts.contactEmail })}</p>
    {/if}
    {#if facts.dataProtectionOfficer}
      <p>{t('privacy.details.officer', { officer: facts.dataProtectionOfficer })}</p>
    {/if}
  </section>
{/if}
<section data-testid="privacy-details-processors">
  <h2 class={headingClass}>{t('privacy.details.processorsTitle')}</h2>
  <ul class="ps-lg list-disc">
    {#each facts.generatedProcessors as processor (processor)}
      <li data-testid="privacy-details-processor-{processor}">{t(`privacy.details.${processor}`)}</li>
    {/each}
  </ul>
  {#if processors}
    <p class="mt-md whitespace-pre-line">{processors}</p>
  {/if}
</section>
{#if deletionDate}
  <section data-testid="privacy-details-deletion">
    <h2 class={headingClass}>{t('privacy.details.deletionTitle')}</h2>
    <p>{t('privacy.details.deletion', { date: deletionDate })}</p>
  </section>
{/if}
<section data-testid="privacy-details-rights">
  <h2 class={headingClass}>{t('privacy.details.rightsTitle')}</h2>
  <p>{t('privacy.details.rights')}</p>
  <p>
    {facts.supervisoryAuthority
      ? t('privacy.details.authority', { authority: facts.supervisoryAuthority })
      : t('privacy.details.authorityGeneric')}
    {#if facts.supervisoryAuthorityUrl}
      <a href={facts.supervisoryAuthorityUrl} rel="noopener noreferrer">{facts.supervisoryAuthorityUrl}</a>
    {/if}
  </p>
</section>
