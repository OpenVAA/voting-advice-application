<script lang="ts">
  import { untrack } from 'svelte';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { data } from './data.svelte';
  import { Form } from './guard.svelte';
  import Page from './Page.svelte';
  import PictureField from './PictureField.svelte';
  import { sampleLogo } from './picture';
  import SaveBar from './SaveBar.svelte';
  import Toggle from './Toggle.svelte';
  import type { Go } from './guard.svelte';

  let { id, go }: { id: string; go: Go } = $props();
  const p = untrack(() => data.parties.find((x) => x.id === id) ?? data.parties[0]);
  p.picture ??= sampleLogo(p.color, p.short);
  const form = new Form({ name: p.name, short: p.short, picture: p.picture, confirmed: p.confirmed }, (d) => Object.assign(p, d));
</script>

<Page back={{ label: 'Candidates and parties', run: () => go('contestants', 'parties') }} title={p.name}>
  <PictureField id="party-logo" label="Logo" hint="Try it with a logo of your own: the file stays in your browser." tools={['rotate', 'crop', 'background']} bind:value={form.draft.picture} />
  <FormField type="text" id="party-name" label="Name" required bind:value={form.draft.name} />
  <FormField type="text" id="party-short" label="Abbreviation" bind:value={form.draft.short} />
  <Toggle id="party-confirmed" label="Details confirmed" bind:checked={form.draft.confirmed} confirmOff={{ title: 'Remove the confirmation?', body: `When this is saved, voters no longer see ${p.name}.`, action: 'Remove the confirmation' }} />
  {#snippet bar()}<SaveBar {form} />{/snippet}
</Page>
