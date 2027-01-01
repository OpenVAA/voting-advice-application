<!--@component What a category or a question is limited to, in one searchable list whose first option is no filter. With one option there is nothing to choose, so the field is closed and shows it. -->
<script lang="ts">
  import { Input } from '#lib/components/input/index.ts';
  import { choicesOf } from './choices';

  const NONE = 'none';
  let { id, label, options, value = $bindable(), none = 'No filter', note }: {
    id: string;
    label: string;
    options: Array<string>;
    value: Array<string>;
    none?: string;
    /** Why some options are left out. */
    note?: string;
  } = $props();
  const single = $derived(options.length < 2);

  /** No filter takes all the others away. A closed field shows its only option without choosing it. */
  function choose(next: Array<string>) {
    if (!single) value = next.includes(NONE) ? [] : next;
  }
</script>

<div class="scope-field" class:quiet={!value.length}>
  <Input type="select-multiple" {id} {label} disabled={single} placeholder={value.length ? undefined : none} options={[...(value.length && !single ? [{ id: NONE, label: none }] : []), ...choicesOf(options)]} bind:value={() => $state.snapshot(single ? options : value), (next) => choose(next ?? [])} info={[single && 'The only option.', note].filter(Boolean).join(' ') || undefined} />
</div>
