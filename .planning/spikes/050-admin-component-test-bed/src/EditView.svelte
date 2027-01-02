<script lang="ts">
  import { untrack } from 'svelte';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { bed } from './bed.svelte';
  import ChoiceList from './ChoiceList.svelte';
  import { data } from './data.svelte';
  import More from './More.svelte';
  import MultilingualField from './MultilingualField.svelte';
  import Page from './Page.svelte';
  import SaveBar from './SaveBar.svelte';
  import { isMonotonic, SETS } from './sets';
  import type { Choice } from './ChoiceList.svelte';
  import type { Outcome, Problem } from './SaveBar.svelte';

  let { id, onBack }: { id: string; onBack: () => void } = $props();

  type Texts = Record<string, string>;
  type Draft = { text: Texts; short: Texts; info: Texts; category: string; type: string; choices: Array<Choice> };
  const FIRST: Texts = { en: 'Taxes on earned income should be cut, even if public services shrink.', fi: 'Ansiotuloverotusta pitää keventää, vaikka julkiset palvelut supistuisivat.', sv: 'Skatten på arbetsinkomster ska sänkas, även om den offentliga servicen minskar.', da: 'Skatten på arbejdsindkomst skal sænkes, selv om den offentlige service skrumper.', et: 'Töötulu makse tuleb langetada, isegi kui avalikud teenused vähenevad.' };
  const OPTIONS = ['Capital income', 'Consumption', 'Inheritance', 'Emissions'];

  const existing = untrack(() => data.questions.find((q) => q.id === id));
  const scaled = (type: string) => type === 'Scale';
  const hasChoices = (type: string) => ['Scale', 'One choice', 'Several choices', 'Preference order'].includes(type);

  /** The question as stored. Its translations are invented, and those the list calls missing are left out. */
  function load(): Draft {
    const type = existing?.type ?? 'Scale';
    const name = existing?.name ?? '';
    const text: Texts = name === FIRST.en ? { ...FIRST } : name ? Object.fromEntries(['en', 'fi', 'sv', 'da', 'et'].map((l) => [l, l === 'en' ? name : `(${l}) ${name}`])) : {};
    if (existing?.missing?.includes('Finnish')) delete text.fi;
    if (existing?.missing?.includes('Swedish')) delete text.sv;
    const choices = scaled(type) ? (existing?.scale ?? SETS[0].choices) : OPTIONS.map((o, i) => ({ label: { en: o, fi: `(fi) ${o}` } as Texts, value: i + 1 }));
    return { text, short: name === FIRST.en ? { en: 'Income tax', fi: 'Ansiotulovero' } : {}, info: {}, category: existing?.category ?? 'economy', type, choices: choices.map((c, i) => ({ key: `c${i}`, label: { ...c.label }, value: c.value })) };
  }

  let stored = $state.raw(load());
  let draft = $state<Draft>(load());
  let sharing = $state<'all' | 'this'>();
  const peers = $derived(scaled(stored.type) && existing ? data.peers(existing.id, stored.choices) : []);
  let version = $state(0);
  let saving = $state(false);
  let tried = $state(false);
  let outcome = $state<Outcome>();
  let discard: ConfirmDialog | undefined = $state();

  const dirty = $derived(JSON.stringify(draft) !== JSON.stringify(stored));
  const problems = $derived.by((): Array<Problem> => {
    if (!tried) return [];
    const found: Array<Problem> = [];
    if (!draft.text.en?.trim()) found.push({ fieldId: 'question-text-en', message: 'Write the question in English' });
    if (hasChoices(draft.type)) draft.choices.forEach((c, i) => { if (!c.label.en?.trim()) found.push({ fieldId: `choice-${i}`, message: `Write choice ${i + 1} in English` }); });
    if (scaled(draft.type) && !isMonotonic(draft.choices.map((c) => c.value))) found.push({ fieldId: 'choices', message: 'Put the values of the choices in rising or falling order' });
    return found;
  });

  function edited() {
    outcome = undefined;
  }
  async function save(force = false) {
    tried = true;
    outcome = undefined;
    if (problems.length) return;
    saving = true;
    await new Promise((r) => setTimeout(r, 700));
    saving = false;
    if (bed.knobs.result !== 'ok' && !force) {
      outcome = { kind: bed.knobs.result === 'conflict' ? 'conflict' : 'fail' };
      return;
    }
    const scale = scaled(draft.type) ? draft.choices.map((c) => ({ label: $state.snapshot(c.label), value: c.value })) : undefined;
    if (sharing === 'all' && scale) for (const q of peers) q.scale = scale;
    stored = $state.snapshot(draft);
    tried = false;
    sharing = undefined;
    if (existing) Object.assign(existing, { name: draft.text.en, category: draft.category, type: draft.type, scale });
    outcome = { kind: 'saved' };
  }
  function revert() {
    draft = structuredClone(stored);
    tried = false;
    sharing = undefined;
    outcome = undefined;
    version++;
  }
</script>

{#snippet bar()}
  <SaveBar {dirty} {saving} {problems} {outcome} onSave={save} onCancel={() => (dirty ? discard?.openModal() : onBack())} onTheirs={() => { outcome = undefined; revert(); }} />
{/snippet}

<Page title={existing ? 'Edit question' : 'New question'}>
  {#snippet actions()}
    {#if bed.knobs.save === 'top'}{@render bar()}{/if}
    <More label="More actions" items={[{ label: 'Preview', icon: 'show', run: () => {} }, { label: 'All questions', icon: 'list', run: onBack }, { label: 'Delete…', icon: 'trash', danger: true, line: true, run: () => {} }]} />
  {/snippet}

  <form class="wide in-columns" onsubmit={(e) => e.preventDefault()} novalidate>
    {#key `${version}${bed.knobs.languages}${bed.knobs.translations}${bed.knobs.field}`}
      <MultilingualField id="question-text" label="Question" expected multiline bind:value={draft.text} onEdit={edited} error={problems.find((p) => p.fieldId.startsWith('question'))?.message} />
      <MultilingualField id="question-short" label="Short name" hint="Shown where the question does not fit, such as in tables and filters." bind:value={draft.short} onEdit={edited} />
      <MultilingualField id="question-info" label="Background information" multiline hint="Opens from the information button beside the question." bind:value={draft.info} onEdit={edited} />
    {/key}
    <div class="pair">
      <FormField type="select" label="Category" bind:value={draft.category} onchange={edited}>{#each data.categories as c (c.id)}<option value={c.id}>{c.name}</option>{/each}</FormField>
      <FormField type="select" label="Type" bind:value={draft.type} onchange={edited}>{#each ['Scale', 'One choice', 'Several choices', 'Preference order', 'Number', 'Text'] as type (type)}<option>{type}</option>{/each}</FormField>
    </div>
    {#if hasChoices(draft.type)}
      {#key version}<ChoiceList bind:choices={draft.choices} bind:sharing {peers} questionId={id} scale={scaled(draft.type)} onEdit={edited} />{/key}
    {/if}
    {#if bed.knobs.save !== 'top'}{@render bar()}{/if}
  </form>
</Page>

<ConfirmDialog bind:this={discard} destructive title="Discard your changes?" confirmLabel="Discard" onConfirm={revert}><p>The question goes back to how it was last saved.</p></ConfirmDialog>
