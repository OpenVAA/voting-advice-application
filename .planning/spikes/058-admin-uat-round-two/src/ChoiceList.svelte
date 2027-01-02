<!--@component The choices of a question. A row is a tinted band with the languages as white fields, and every row has the same columns, no wider than their texts need. Pasting lines from a spreadsheet fills the rows, and Enter goes to the next one. The values of a scale follow the order until they are set by hand. A scale that other questions have too is locked until the user has said whether the edits go to them all. -->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { createPointerDrag } from '#lib/utils/pointerSortable.svelte.ts';
  import { bed } from './bed.svelte';
  import { data } from './data.svelte';
  import More from './More.svelte';
  import { isAutomatic, isEven, isMonotonic, roundValue, SETS } from './sets';
  import type { Question } from './data.svelte';
  import type { Item, Scale } from './types';

  export type Choice = { key: string; label: Record<string, string>; value: number };
  let { choices = $bindable(), sharing = $bindable(), scale, peers, questionId, onEdit }: {
    choices: Array<Choice>;
    /** Where the edits go; undefined until the user has said. */
    sharing?: 'all' | 'this';
    scale: boolean;
    /** The other questions that have the same scale as stored. */
    peers: Array<Question>;
    questionId: string;
    onEdit?: () => void;
  } = $props();

  const locked = $derived(scale && peers.length > 0 && !sharing);
  const values = $derived(scale);
  let byHand = $state(untrack(() => !isAutomatic(choices)));
  const editable = $derived(values && byHand && !locked);
  const numbers = $derived(choices.map((c) => c.value));
  let n = 0;
  let root: HTMLElement | undefined = $state();
  let shareDialog: AdminDialog | undefined = $state();
  let valuesDialog: AdminDialog | undefined = $state();
  let scalesDialog: AdminDialog | undefined = $state();
  let search = $state('');

  /** The width of a language's column: that of its longest text, within limits. */
  const widthOf = (code: string) => Math.min(34, Math.max(11, ...choices.map((c) => (c.label[code]?.length ?? 0) + 3)));
  const columns = $derived(['auto', ...(values ? ['auto'] : []), ...bed.locales.map((l) => `minmax(0, ${widthOf(l.code)}ch)`), ...(locked ? [] : ['auto'])].join(' '));

  /** Ask which questions the edits go to. */
  export function askSharing() {
    shareDialog?.openModal();
  }

  const fresh = (label: Record<string, string> = {}): Choice => ({ key: `new${n++}`, label, value: NaN });
  /** Order the choices anew. A value belongs to its place, not to the choice that stands there. */
  function put(next: Array<Choice>, places = numbers) {
    choices = next.map((c, i) => ({ ...c, value: byHand ? places[i] : i + 1 }));
    onEdit?.();
  }
  /** The places' values with one more at `at`: halfway between its neighbours, or one step past the end. */
  function widened(places: Array<number>, at: number): Array<number> {
    const [before, after] = [places[at - 1], places[at]];
    const value = before === undefined ? after - (places[1] - after || 1) : after === undefined ? before + (before - places[at - 2] || 1) : (before + after) / 2;
    return places.toSpliced(at, 0, roundValue(value));
  }
  async function add(at = choices.length) {
    const c = fresh();
    put(choices.toSpliced(at, 0, c), widened(numbers, at));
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
    onEdit?.();
  }
  function enter(e: KeyboardEvent, at: number, code: string) {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    if (locked) shareDialog?.openModal();
    else if (at === choices.length - 1) void add().then(() => focusCell(at + 1, code));
    else focusCell(at + 1, code);
  }
  /** Lines and tabs of a spreadsheet fill the rows and languages from the field on. */
  function paste(e: ClipboardEvent, at: number, column: number) {
    const text = e.clipboardData?.getData('text/plain') ?? '';
    if (locked || !/[\n\t]/.test(text.trim())) return;
    e.preventDefault();
    const next = [...choices];
    let places = numbers;
    text.replace(/\r/g, '').split('\n').filter((l) => l.trim()).forEach((line, i) => {
      if (!next[at + i]) {
        next[at + i] = fresh();
        places = widened(places, at + i);
      }
      const label = { ...next[at + i].label };
      line.split('\t').forEach((cell, j) => { const locale = bed.locales[column + j]; if (locale) label[locale.code] = cell.trim(); });
      next[at + i] = { ...next[at + i], label };
    });
    put(next, places);
  }
  function automatic() {
    byHand = false;
    put(choices);
  }
  function take(from: Scale) {
    byHand = !isAutomatic(from);
    put(from.map((c) => ({ ...fresh({ ...c.label }), value: c.value })), from.map((c) => c.value));
    scalesDialog?.closeModal();
  }
  async function share(with_: 'all' | 'this') {
    sharing = with_;
    shareDialog?.closeModal();
    await tick();
    focusCell(0, 'en');
  }

  const items = (at: number): Array<Item> => [
    { label: 'Add a choice above', icon: 'add', run: () => void add(at) },
    { label: 'Move up', icon: 'moveUp', disabled: at === 0, run: () => shift(at, at - 1) },
    { label: 'Move down', icon: 'moveDown', disabled: at === choices.length - 1, run: () => shift(at, at + 1) },
    { label: choices.length > 2 ? 'Remove' : 'Remove (two are needed)', icon: 'trash', danger: true, disabled: choices.length <= 2, line: true, run: () => put(choices.toSpliced(at, 1), numbers.toSpliced(at, 1)) }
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
  const sets = $derived<Array<Item>>([
    ...SETS.map((set) => ({ label: set.name, run: () => take(set.choices) })),
    ...(scale ? [{ label: 'From another question…', icon: 'search' as const, line: true, run: () => { search = ''; scalesDialog?.openModal(); } }] : [])
  ]);
  /** The scales of the other questions, each with those that have it. A search looks at the choices and the questions. */
  const scales = $derived.by(() => {
    const term = search.trim().toLowerCase();
    return data.scales(questionId).flatMap(({ choices: its, questions }) => {
      const text = its.map((c) => c.label.en).join(' · ');
      const found = questions.filter((q) => q.name.toLowerCase().includes(term));
      return text.toLowerCase().includes(term) || found.length ? [{ its, text, count: questions.length, named: (found[0] ?? questions[0]).name }] : [];
    });
  });
  const answered = $derived(peers.filter((q) => q.candidates > 0).length);
  const cue = (i: number) => `${drag.gap === i ? 'cue-top' : ''} ${drag.gap === choices.length && i === choices.length - 1 ? 'cue-bottom' : ''} ${drag.draggingId === choices[i].key ? 'dragged' : ''}`;
</script>

{#snippet number(c: Choice, i: number)}
  {#if editable}<input class="value vaa-control-edge" type="number" step="any" aria-label="Value of choice {i + 1}" value={Number.isNaN(c.value) ? '' : c.value} oninput={(e) => { choices[i].value = e.currentTarget.valueAsNumber; onEdit?.(); }} />
  {:else}<span class="value"><span class="sr-only">Value </span>{c.value}</span>{/if}
{/snippet}

<div id="choices" class="choices-block wide" bind:this={root}>
  <div class="field-head">
    <span class="font-bold">Choices</span>
    {#if locked}<button class="text-button" onclick={askSharing}><Icon name="create" size="sm" />Edit choices</button>
    {:else}<More worded label="Use a ready-made set" items={sets} />{/if}
  </div>
  {#if scale && peers.length}
    <p class="small-info shared-info">
      {#if locked}{peers.length} other {peers.length === 1 ? 'question has' : 'questions have'} the same choices.
      {:else}{sharing === 'all' ? `Your changes go to all ${peers.length + 1} questions with these choices.` : 'Your changes go to this question only.'}
        <button class="text-button" onclick={askSharing}>Change</button>{/if}
    </p>
  {/if}
  <div class="adapts">
    <div class="choices n{bed.locales.length}" class:valued={values} class:locked style:--columns={columns} {@attach drag.zone}>
      <div class="choice-head small-label" aria-hidden="true"><span></span>{#if values}<span>Value</span>{/if}{#each bed.locales as l (l.code)}<span>{l.name}</span>{/each}{#if !locked}<span></span>{/if}</div>
      {#each choices as c, i (c.key)}
        <div class="choice {cue(i)}" id="choice-{i}" data-choice={i} role="group" aria-label="Choice {i + 1}">
          <span class="lead">{#if !locked}<span class="grip" data-drag-id={c.key} title="Drag to move" {@attach drag.handle}><Icon name="dragHandle" size="sm" /></span>{/if}</span>
          {#if values}{@render number(c, i)}{/if}
          {#each bed.locales as l, column (l.code)}
            {@const empty = !c.label[l.code]?.trim()}
            <div class="choice-text" class:empty>
              <span class="small-label" aria-hidden="true">{l.name}</span>
              <input class="vaa-control-edge" id="choice-{i}-{l.code}" lang={l.code} readonly={locked} placeholder="Missing" value={c.label[l.code] ?? ''} aria-label="Choice {i + 1}, {l.name}" onclick={locked ? askSharing : undefined} oninput={(e) => write(i, l.code, e.currentTarget.value)} onkeydown={(e) => enter(e, i, l.code)} onpaste={(e) => paste(e, i, column)} />
            </div>
          {/each}
          {#if !locked}<More label="Actions of choice {i + 1}" items={items(i)} />{/if}
        </div>
      {/each}
    </div>
  </div>
  {#if scale && byHand && !isMonotonic(numbers)}<p class="problem"><Icon name="warning" size="sm" />Each value must be higher than the one before it, or each lower.</p>
  {:else if scale && byHand && !isEven(numbers)}<p class="problem caution"><Icon name="warning" size="sm" />The values are not evenly spaced, so in the matching some neighbouring choices are further apart than others.</p>{/if}
  {#if !locked}
    <div class="choices-foot">
      <button class="text-button add" onclick={() => add()}><Icon name="add" size="sm" />Add a choice</button>
      {#if values}
        {#if byHand}<button class="text-button" onclick={automatic}><Icon name="sync" size="sm" />Use automatic values</button>
        {:else}<button class="text-button quiet" onclick={() => valuesDialog?.openModal()}>Set the values by hand…</button>{/if}
      {/if}
    </div>
    <p class="small-info">Enter goes to the next row. Rows copied from a spreadsheet can be pasted into any field.</p>
  {/if}
</div>

<AdminDialog bind:this={shareDialog} title="Change the choices of every question that has them?">
  <p>{peers.length} other {peers.length === 1 ? 'question has' : 'questions have'} the same choices{answered ? `, and ${answered} of them already ${answered === 1 ? 'has' : 'have'} answers` : ''}.</p>
  <details><summary>Show the questions</summary><ul class="peers">{#each peers as q (q.id)}<li>{q.name}</li>{/each}</ul></details>
  {#snippet actions()}<div class="stacked">
    <Button variant="main" text="Change all {peers.length + 1} questions" onclick={() => share('all')} />
    <Button text="Only this question" onclick={() => share('this')} />
    <Button text="Cancel" color="secondary" onclick={() => shareDialog?.closeModal()} />
  </div>{/snippet}
</AdminDialog>

<AdminDialog bind:this={valuesDialog} title="Set the values by hand?">
  <p>The values say how far apart the choices are in the matching. Automatic ones are evenly spaced, which is right for nearly every scale.</p>
  {#snippet actions()}<div class="stacked">
    <Button variant="main" text="Keep them automatic" onclick={() => valuesDialog?.closeModal()} />
    <Button text="Set by hand" color="secondary" onclick={() => { byHand = true; valuesDialog?.closeModal(); }} />
  </div>{/snippet}
</AdminDialog>

<AdminDialog bind:this={scalesDialog} title="Use the choices of another question">
  <input class="scale-search vaa-control-edge" type="search" aria-label="Search questions and choices" placeholder="Search questions and choices" bind:value={search} />
  <div class="picks scales">
    {#each scales as s (s.text + s.its.map((c) => c.value))}
      <button onclick={() => take(s.its)}><b>{s.text}</b><small>{`“${s.named}”${s.count > 1 ? ` and ${s.count - 1} more` : ''}${isAutomatic(s.its) ? '' : `, values ${s.its.map((c) => c.value).join(', ')}`}`}</small></button>
    {:else}<p>No question or choice matches.</p>{/each}
  </div>
  {#snippet actions()}<Button text="Cancel" onclick={() => scalesDialog?.closeModal()} />{/snippet}
</AdminDialog>
