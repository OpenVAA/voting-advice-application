<!--@component The choices of a question. As a table each language is a column, so a whole scale is seen at once; pasting lines from a spreadsheet fills the rows, and Enter goes to the next one. -->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { ChoiceEditor } from '#lib/admin/questions/components/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { createPointerDrag } from '#lib/utils/pointerSortable.svelte.ts';
  import { bed } from './bed.svelte';
  import MultilingualField from './MultilingualField.svelte';
  import More from './More.svelte';
  import { SETS } from './sets';
  import type { Item } from './types';

  export type Choice = { key: string; label: Record<string, string>; value: number };
  let { choices = $bindable(), scale, onEdit }: { choices: Array<Choice>; scale: boolean; onEdit: () => void } = $props();

  const look = $derived(bed.knobs.choices);
  const values = $derived(scale && bed.knobs.values === 'shown');
  let opened = $state<string>();
  let n = 0;
  let root: HTMLElement | undefined = $state();

  const fresh = (label: Record<string, string> = {}): Choice => ({ key: `new${n++}`, label, value: Math.max(0, ...choices.map((c) => c.value)) + 1 });
  /** Order the choices anew; hidden values follow the order. */
  function put(next: Array<Choice>) {
    choices = bed.knobs.values === 'auto' ? next.map((c, i) => ({ ...c, value: i + 1 })) : next;
    onEdit();
  }
  async function add(at = choices.length) {
    const c = fresh();
    put(choices.toSpliced(at, 0, c));
    opened = c.key;
    await tick();
    focusCell(at, 'en');
  }
  function focusCell(row: number, code: string) {
    root?.querySelector<HTMLElement>(`[data-choice="${row}"] :is(input, textarea)[lang="${code}"]`)?.focus();
  }
  function shift(at: number, to: number) {
    put(choices.toSpliced(at, 1).toSpliced(to, 0, choices[at]));
  }
  function write(at: number, code: string, text: string) {
    choices[at].label = { ...choices[at].label, [code]: text };
    onEdit();
  }
  function enter(e: KeyboardEvent, at: number, code: string) {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    if (at === choices.length - 1) void add().then(() => focusCell(at + 1, code));
    else focusCell(at + 1, code);
  }
  /** Lines and tabs of a spreadsheet fill the rows and languages from the field on. */
  function paste(e: ClipboardEvent, at: number, column: number) {
    const text = e.clipboardData?.getData('text/plain') ?? '';
    if (!/[\n\t]/.test(text.trim())) return;
    e.preventDefault();
    const next = [...choices];
    text.replace(/\r/g, '').split('\n').filter((l) => l.trim()).forEach((line, i) => {
      next[at + i] ??= { ...fresh(), value: at + i + 1 };
      const label = { ...next[at + i].label };
      line.split('\t').forEach((cell, j) => { const locale = bed.locales[column + j]; if (locale) label[locale.code] = cell.trim(); });
      next[at + i] = { ...next[at + i], label };
    });
    put(next);
  }
  const items = (at: number): Array<Item> => [
    { label: 'Add a choice above', icon: 'addToList', run: () => void add(at) },
    { label: 'Move up', icon: 'moveUp', disabled: at === 0, run: () => shift(at, at - 1) },
    { label: 'Move down', icon: 'moveDown', disabled: at === choices.length - 1, run: () => shift(at, at + 1) },
    { label: choices.length > 2 ? 'Remove' : 'Remove (two are needed)', icon: 'trash', danger: true, disabled: choices.length <= 2, line: true, run: () => put(choices.toSpliced(at, 1)) }
  ];
  const drag = createPointerDrag({
    ids: () => choices.map((c) => c.key),
    idOf: (h) => h.dataset.dragId,
    items: (zone) => [...zone.querySelectorAll<HTMLElement>('[data-choice]')],
    sourceSelector: '[data-choice]',
    ghostStripped: ['data-choice', 'data-drag-id'],
    onDrop: (id, gap) => {
      const from = choices.findIndex((c) => c.key === id);
      shift(from, gap > from ? gap - 1 : gap);
    }
  });
  const sets: Array<Item> = SETS.map((set) => ({ label: set.name, run: () => put(set.labels.map((label, i) => ({ key: `set${n++}`, label, value: i + 1 }))) }));
  const cue = (i: number) => `${drag.gap === i ? 'cue-top' : ''} ${drag.gap === choices.length && i === choices.length - 1 ? 'cue-bottom' : ''} ${drag.draggingId === choices[i].key ? 'dragged' : ''}`;
  const missingIn = (c: Choice) => bed.locales.filter((l) => !c.label[l.code]?.trim()).map((l) => l.name);
</script>

{#snippet grip(c: Choice, i: number)}<span class="grip" data-drag-id={c.key} title="Drag to move" {@attach drag.handle}><Icon name="dragHandle" size="sm" /></span><span class="position">{i + 1}</span>{/snippet}
{#snippet number(c: Choice, i: number)}<input class="value vaa-control-edge" type="number" aria-label="Value of choice {i + 1}" value={c.value} oninput={(e) => { choices[i].value = e.currentTarget.valueAsNumber; onEdit(); }} />{/snippet}

<div id="choices" class="choices-block" class:wide={look === 'grid'} bind:this={root}>
  {#if look !== 'today'}
  <div class="field-head">
    <span class="font-bold">Choices</span>
    <More worded label="Use a ready-made set" items={sets} />
  </div>
  {/if}
  {#if look === 'today'}
    {#key choices.length}
      <ChoiceEditor type={scale ? 'singleChoiceOrdinal' : 'singleChoiceCategorical'} choices={untrack(() => choices.map((c) => ({ key: c.key, id: c.key, label: { ...c.label }, value: String(c.value) })))} locales={bed.locales.map((l) => l.code)} localeNames={Object.fromEntries(bed.locales.map((l) => [l.code, l.name]))} onstructurechange={onEdit} oninput={onEdit} />
    {/key}
  {:else}
    <div class="choices {look} adapts" style:--langs={bed.locales.length} class:valued={values} {@attach drag.zone}>
      {#if look === 'grid'}
        <div class="choice-head" aria-hidden="true"><span></span>{#if values}<span>Value</span>{/if}{#each bed.locales as l (l.code)}<span>{l.name}</span>{/each}<span></span></div>
      {/if}
      {#each choices as c, i (c.key)}
        <div class="choice {cue(i)}" id="choice-{i}" data-choice={i} role="group" aria-label="Choice {i + 1}">
          {#if look === 'grid'}
            <span class="lead">{@render grip(c, i)}</span>
            {#if values}{@render number(c, i)}{/if}
            {#each bed.locales as l, column (l.code)}
              <label class:empty={!c.label[l.code]?.trim()}><span class="lang small-label">{l.name}</span><input class="vaa-control-edge" lang={l.code} aria-label="Choice {i + 1}, {l.name}" placeholder="Missing" value={c.label[l.code] ?? ''} oninput={(e) => write(i, l.code, e.currentTarget.value)} onkeydown={(e) => enter(e, i, l.code)} onpaste={(e) => paste(e, i, column)} /></label>
            {/each}
          {:else if look === 'fold' && opened !== c.key}
            <span class="lead">{@render grip(c, i)}</span>
            <button class="line" onclick={async () => { opened = c.key; await tick(); focusCell(i, 'en'); }}><span>{c.label.en || 'No text yet'}</span>{#if values}<small>Value {c.value}</small>{/if}{#if missingIn(c).length}<small class="problem"><Icon name="warning" size="sm" />{missingIn(c).join(', ')}</small>{/if}</button>
          {:else}
            <span class="lead">{@render grip(c, i)}</span>
            <div class="choice-body">
              <MultilingualField id="choice-{i}-label" label="Choice {i + 1}" expected bind:value={choices[i].label} {onEdit} />
              {#if values}<label class="value-label">Value {@render number(c, i)}</label>{/if}
              {#if look === 'fold'}<button class="text-button" onclick={() => (opened = undefined)}>Done</button>{/if}
            </div>
          {/if}
          <More label="Actions of choice {i + 1}" items={items(i)} />
        </div>
      {/each}
    </div>
    <button class="text-button add" onclick={() => add()}><Icon name="addToList" size="sm" />Add a choice</button>
    {#if look === 'grid'}<p class="small-info">Enter goes to the next row. Rows copied from a spreadsheet can be pasted into any field.</p>{/if}
  {/if}
</div>
