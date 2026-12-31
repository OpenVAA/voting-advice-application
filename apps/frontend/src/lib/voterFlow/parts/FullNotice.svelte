<!--@component
Says that the project has had all the visits it may have, with a way to contact support.
-->

<script lang="ts">
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { ContactSupport } from '#lib/dynamic-components/contactSupport/index.ts';
  import { overrideLang } from '#lib/i18n/overrides.ts';

  const { t } = getVoterContext();
</script>

<p class="text-center" lang={overrideLang('dynamic.voterAppFull.content')} data-testid="voter-app-full">
  {t('dynamic.voterAppFull.content')}
</p>
<ContactSupport action="form" variant="normal" class="mt-lg" />
