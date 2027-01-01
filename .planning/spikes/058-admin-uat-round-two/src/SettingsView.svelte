<!--@component The person's own page. The same content in either app. -->
<script lang="ts">
  import { Form } from './guard.svelte';
  import { bed } from './bed.svelte';
  import Page from './Page.svelte';
  import { service } from './projects.svelte';
  import SaveBar from './SaveBar.svelte';
  import { t } from './stubs/t';
  import UserSettings from './UserSettings.svelte';
  import type { Go } from './guard.svelte';

  let { go }: { go: Go } = $props();
  const app = $derived(bed.knobs.app as 'admin' | 'candidate');
  const form = new Form({ name: 'Robin Alder' }, () => {}, (d) => (d.name.trim() ? [] : [{ fieldId: 'own-name', message: 'Write your name' }]));
  const back = $derived(
    service.inside || service.one || app === 'candidate' ? { label: 'Home', run: () => go('home') }
    : service.operates ? { label: 'Service', run: () => go('service') }
    : { label: 'Your projects', run: () => go('projects') }
  );
</script>

<Page view="settings" {back} title="Your settings" intro={app === 'admin' ? 'Your own account. What you change here holds in every project.' : t('contestantApp.settings.ingress')}>
  <div class="own">{#key app}<UserSettings {app} bind:name={form.draft.name} nameError={form.problems[0]?.message} />{/key}</div>
  {#snippet bar()}<SaveBar {form} />{/snippet}
</Page>
