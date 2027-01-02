<!--@component
Says that the Voter App is not open. Drawn without the app's frame.
-->

<script lang="ts">
  import { MaintenancePage } from '#layouts/main/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';

  const { t } = getVoterContext();
</script>

<MaintenancePage
  reason="closed"
  title={t('dynamic.voterAppNotAccessible.title')}
  content={t('dynamic.voterAppNotAccessible.content')} />
