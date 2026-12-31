<!--@component What a category or a question is limited to, in one searchable list whose first option is no filter. With one option there is nothing to choose, so the field is closed and shows it. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Picker } from '#lib/admin/components/picker/index.ts';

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
  let picked = $state<Array<string>>(untrack(() => (single ? options : value.length ? [...value] : [NONE])));

  /** No filter and the others rule each other out: the last one chosen stays. */
  function choose(next: Array<string>) {
    const cleared = !next.length || (next.includes(NONE) && !picked.includes(NONE));
    value = cleared ? [] : next.filter((v) => v !== NONE);
    picked = value.length ? [...value] : [NONE];
  }
</script>

<div class="scope-field" class:quiet={single || !value.length}>
  <Picker type="multiple" {id} {label} disabled={single} placeholder={single ? options[0] : value.length ? undefined : none} options={[...(single ? [] : [{ value: NONE, label: none }]), ...options.map((o) => ({ value: o, label: o }))]} bind:value={() => picked, (v) => choose(v as Array<string>)} hint={[single && 'The only option.', note].filter(Boolean).join(' ') || undefined} />
</div>
