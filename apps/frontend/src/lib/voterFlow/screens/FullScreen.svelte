<!--@component
Says that the project has had all the visits it may have, in place of a view that needs the selection.
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { HeroEmoji } from '#lib/components/heroEmoji/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { ContactSupport } from '#lib/dynamic-components/contactSupport/index.ts';
  import { overrideLang } from '#lib/i18n/overrides.ts';

  const { t } = getVoterContext();
</script>

<MainContent title={t('dynamic.voterAppFull.title')}>
  {#snippet hero()}
    <figure role="presentation">
      <HeroEmoji emoji={t('dynamic.maintenance.heroEmoji')} />
    </figure>
  {/snippet}

  <p class="text-center" lang={overrideLang('dynamic.voterAppFull.content')} data-testid="voter-app-full">
    {t('dynamic.voterAppFull.content')}
  </p>
  <ContactSupport action="form" variant="normal" class="mt-lg" />
</MainContent>
