<script lang="ts">
  import { untrack } from 'svelte';
  import { Input } from '#lib/components/input/index.ts';
  import { bed } from './bed.svelte';
  import { choicesOf } from './choices';
  import { data, DISTRICTS, ENTITIES, NO_LIMIT } from './data.svelte';
  import { Form } from './guard.svelte';
  import MultilingualField from './MultilingualField.svelte';
  import Page from './Page.svelte';
  import SaveBar from './SaveBar.svelte';
  import ScopePicker from './ScopePicker.svelte';
  import SectionTabs from './SectionTabs.svelte';
  import Toggle from './Toggle.svelte';
  import type { Limits } from './data.svelte';
  import type { Go } from './guard.svelte';

  let { id, go }: { id: string; go: Go } = $props();
  type Draft = Limits & { name: Record<string, string>; type: string; published: boolean };
  const existing = untrack(() => data.categories.find((c) => c.id === id));
  const { elections, districts, entities } = $state.snapshot(existing) ?? NO_LIMIT;
  const form = new Form<Draft>(
    { name: existing ? { en: existing.name, fi: `(fi) ${existing.name}`, sv: `(sv) ${existing.name}` } : {}, type: existing?.type ?? 'Opinion', published: !existing?.draft, elections, districts, entities },
    (d) => existing && Object.assign(existing, { name: d.name.en, type: d.type, draft: !d.published, elections: d.elections, districts: d.districts, entities: d.entities })
  );
  let tab = $state('texts');
  const count = $derived(data.questions.filter((q) => q.category === id).length);
</script>

{#snippet texts()}
  {#key `${form.version}${bed.knobs.languages}`}<MultilingualField id="category-name" label="Name" expected bind:value={form.draft.name} />{/key}
  <Input type="select" id="category-type" label="Type" options={choicesOf(['Opinion', 'Information'])} bind:value={form.draft.type} />
  <Toggle id="category-published" label="Published" hint="The questions of a draft category are hidden from voters." bind:checked={form.draft.published} />
{/snippet}
{#snippet scope()}
  <p>The filters hold for all {count} questions of the category. A question can narrow them, never widen them.</p>
  {#key `${form.version}${bed.knobs.elections}`}
    <ScopePicker id="scope-elections" label="Elections" options={bed.elections} bind:value={form.draft.elections} />
    <ScopePicker id="scope-districts" label="Constituencies" options={DISTRICTS} bind:value={form.draft.districts} />
    <ScopePicker id="scope-entities" label="Who answers" options={ENTITIES} bind:value={form.draft.entities} />
  {/key}
{/snippet}

<Page back={{ label: 'Questions', run: () => go('questions') }} title="Edit category">
  <SectionTabs
    tabs={[
      { id: 'texts', label: 'Category', content: texts, mark: form.changed('name', 'type', 'published') ? 'changed' : undefined },
      { id: 'scope', label: 'Filters', content: scope, mark: form.changed('elections', 'districts', 'entities') ? 'changed' : undefined }
    ]}
    bind:active={tab}
    label="Parts of the category" />
  {#snippet bar()}<SaveBar {form} />{/snippet}
</Page>
