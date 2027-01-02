<script lang="ts">
  import { untrack } from 'svelte';
  import { Input } from '#lib/components/input/index.ts';
  import { bed } from './bed.svelte';
  import { choicesOf } from './choices';
  import ChoiceList from './ChoiceList.svelte';
  import { data, DISTRICTS, ENTITIES, NO_LIMIT } from './data.svelte';
  import { Form } from './guard.svelte';
  import More from './More.svelte';
  import MultilingualField from './MultilingualField.svelte';
  import Page from './Page.svelte';
  import SaveBar from './SaveBar.svelte';
  import ScopePicker from './ScopePicker.svelte';
  import SectionTabs from './SectionTabs.svelte';
  import { isMonotonic, SETS } from './sets';
  import Toggle from './Toggle.svelte';
  import type { Choice } from './ChoiceList.svelte';
  import type { Limits } from './data.svelte';
  import type { Go, Problem } from './guard.svelte';
  import type { SectionTab } from './SectionTabs.svelte';

  let { id, go }: { id: string; go: Go } = $props();

  type Texts = Record<string, string>;
  type Draft = Limits & { text: Texts; short: Texts; info: Texts; category: string; type: string; choices: Array<Choice>; required: boolean; comment: boolean; filter: boolean };
  const FIRST: Texts = { en: 'Taxes on earned income should be cut, even if public services shrink.', fi: 'Ansiotuloverotusta pitää keventää, vaikka julkiset palvelut supistuisivat.', sv: 'Skatten på arbetsinkomster ska sänkas, även om den offentliga servicen minskar.', da: 'Skatten på arbejdsindkomst skal sænkes, selv om den offentlige service skrumper.', et: 'Töötulu makse tuleb langetada, isegi kui avalikud teenused vähenevad.' };
  const OPTIONS = ['Capital income', 'Consumption', 'Inheritance', 'Emissions'];
  const TYPES = ['Scale', 'One choice', 'Several choices', 'Preference order', 'Number', 'Text'];
  const hasChoices = (type: string) => TYPES.indexOf(type) < 4;

  const existing = untrack(() => data.questions.find((q) => q.id === id));

  /** The question as stored. Its translations are invented, and those the list calls missing are left out. */
  function load(): Draft {
    const type = existing?.type ?? 'Scale';
    const name = existing?.name ?? '';
    const text: Texts = name === FIRST.en ? { ...FIRST } : name ? Object.fromEntries(['en', 'fi', 'sv', 'da', 'et'].map((l) => [l, l === 'en' ? name : `(${l}) ${name}`])) : {};
    if (existing?.missing?.includes('Finnish')) delete text.fi;
    if (existing?.missing?.includes('Swedish')) delete text.sv;
    const choices = type === 'Scale' ? (existing?.scale ?? SETS[0].choices) : OPTIONS.map((o, i) => ({ label: { en: o, fi: `(fi) ${o}` } as Texts, value: i + 1 }));
    const { elections, districts, entities } = $state.snapshot(existing) ?? NO_LIMIT;
    return { text, short: name === FIRST.en ? { en: 'Income tax', fi: 'Ansiotulovero' } : {}, info: {}, category: existing?.category ?? 'economy', type, elections, districts, entities, choices: choices.map((c, i) => ({ key: `c${i}`, label: { ...c.label }, value: c.value })), required: true, comment: true, filter: false };
  }
  function check(d: Draft): Array<Problem> {
    const found: Array<Problem> = [];
    if (!d.text.en?.trim()) found.push({ fieldId: 'question-text-en', message: 'Write the question in English', tab: 'texts' });
    if (hasChoices(d.type)) d.choices.forEach((c, i) => { if (!c.label.en?.trim()) found.push({ fieldId: `choice-${i}`, message: `Write choice ${i + 1} in English`, tab: 'choices' }); });
    if (d.type === 'Scale' && !isMonotonic(d.choices.map((c) => c.value))) found.push({ fieldId: 'choices', message: 'Put the values of the choices in rising or falling order', tab: 'choices' });
    return found;
  }
  function write(d: Draft) {
    const scale = d.type === 'Scale' ? d.choices.map((c) => ({ label: c.label, value: c.value })) : undefined;
    if (sharing === 'all' && scale) for (const q of peers) q.scale = scale;
    sharing = undefined;
    const { elections, districts, entities } = d;
    if (existing) Object.assign(existing, { name: d.text.en, category: d.category, type: d.type, scale, elections, districts, entities });
  }

  const form = new Form<Draft>(load(), write, check);
  let sharing = $state<'all' | 'this'>();
  let list: ChoiceList | undefined = $state();
  let tab = $state('texts');
  let parts: SectionTabs | undefined = $state();
  const scaled = $derived(form.draft.type === 'Scale');
  const peers = $derived(form.stored.type === 'Scale' && existing ? data.peers(existing.id, form.stored.choices) : []);
  $effect(() => {
    form.version;
    sharing = undefined;
  });

  /** What the category leaves to choose from, and why. */
  const category = $derived(data.categories.find((c) => c.id === form.draft.category));
  const and = (names: Array<string>) => new Intl.ListFormat('en').format(names);
  function within(key: keyof Limits, all: Array<string>) {
    const limit = category?.[key].filter((o) => all.includes(o)) ?? [];
    const left = limit.length ? all.filter((o) => limit.includes(o)) : all;
    return {
      options: left,
      none: limit.length ? `No filter: all of the category’s` : 'No filter',
      note: left.length < all.length ? `The category “${category?.name}” is limited to ${and(limit)}, so nothing else can be chosen here.` : undefined
    };
  }
  /** A question can only narrow its category's limits, so those outside a new category's are dropped. */
  function recategorize() {
    for (const [key, all] of [['elections', bed.elections], ['districts', DISTRICTS], ['entities', ENTITIES]] as const)
      form.draft[key] = form.draft[key].filter((o) => within(key, all).options.includes(o));
  }

  const PARTS: Record<string, Array<keyof Draft>> = { texts: ['text', 'short', 'info', 'category', 'type'], choices: ['choices'], scope: ['elections', 'districts', 'entities'], settings: ['required', 'comment', 'filter'] };
  const mark = (part: string) => (form.problems.some((p) => p.tab === part) ? 'problem' : form.changed(...PARTS[part]) ? 'changed' : undefined);
  const tabs = $derived<Array<SectionTab>>([
    { id: 'texts', label: 'Question', content: texts, mark: mark('texts') },
    ...(hasChoices(form.draft.type) ? [{ id: 'choices', label: 'Choices', content: choices, mark: mark('choices') }] : []),
    { id: 'scope', label: 'Filters', content: scope, mark: mark('scope') },
    { id: 'settings', label: 'Answering', content: settings, mark: mark('settings') }
  ] as Array<SectionTab>);
</script>

{#snippet texts()}
  {#key `${form.version}${bed.knobs.languages}`}
    <MultilingualField id="question-text" label="Question" expected multiline bind:value={form.draft.text} error={form.problems.find((p) => p.fieldId.startsWith('question'))?.message} />
    <MultilingualField id="question-short" label="Short name" hint="Shown where the question does not fit, such as in tables and filters." bind:value={form.draft.short} />
    <MultilingualField id="question-info" label="Background information" multiline hint="Opens from the information button beside the question." bind:value={form.draft.info} />
  {/key}
  <div class="pair">
    <Input type="select" id="question-category" label="Category" options={data.categories.map((c) => ({ id: c.id, label: c.name }))} bind:value={() => form.draft.category, (v) => { form.draft.category = v ?? form.stored.category; recategorize(); }} />
    <Input type="select" id="question-type" label="Type" options={choicesOf(TYPES)} bind:value={form.draft.type} />
  </div>
{/snippet}
{#snippet choices()}
  {#key form.version}<ChoiceList bind:this={list} bind:choices={form.draft.choices} bind:sharing {peers} questionId={id} scale={scaled} />{/key}
{/snippet}
{#snippet scope()}
  <p>The question is shown and answered only where every filter fits.</p>
  {#key `${form.version}${form.draft.category}${bed.knobs.elections}`}
    <ScopePicker id="scope-elections" label="Elections" bind:value={form.draft.elections} {...within('elections', bed.elections)} />
    <ScopePicker id="scope-districts" label="Constituencies" bind:value={form.draft.districts} {...within('districts', DISTRICTS)} />
    <ScopePicker id="scope-entities" label="Who answers" bind:value={form.draft.entities} {...within('entities', ENTITIES)} />
  {/key}
{/snippet}
{#snippet settings()}
  <Toggle id="set-required" label="An answer is required" hint="A candidate can’t finish without answering." bind:checked={form.draft.required} />
  <Toggle id="set-comment" label="Candidates can explain their answer" bind:checked={form.draft.comment} />
  <Toggle id="set-filter" label="Voters can filter the results by the answers" bind:checked={form.draft.filter} />
{/snippet}
{#snippet note()}
  {sharing === 'all' ? `Your changes to the choices go to all ${peers.length + 1} questions with these choices.` : 'Your changes to the choices go to this question only.'}
  <button type="button" class="text-button" onclick={() => list?.askSharing()}>Change</button>
{/snippet}

<Page back={{ label: 'Questions', run: () => go('questions') }} title={existing ? 'Edit question' : 'New question'}>
  {#snippet actions()}<More label="More actions" items={[{ label: 'Preview', icon: 'show', run: () => {} }, { label: 'Delete…', icon: 'trash', danger: true, line: true, run: () => {} }]} />{/snippet}
  <SectionTabs bind:this={parts} {tabs} bind:active={tab} label="Parts of the question" />
  {#snippet bar()}<SaveBar {form} note={sharing && peers.length && form.changed('choices') ? note : undefined} onProblem={(p) => parts?.show(p.tab!)} />{/snippet}
</Page>
