<!--@component The boolean `Input`, with one addition: `confirmOff` asks before it is switched off, `confirmOn` before it is switched on. Until the answer it stays as it was. -->
<script lang="ts" module>
  export type Ask = { title: string; body: string; action: string };
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { Input } from '#lib/components/input/index.ts';

  let { label, hint, checked = $bindable(), confirmOff, confirmOn, id, onShadedBg }: { label: string; hint?: string; checked: boolean; confirmOff?: Ask; confirmOn?: Ask; id: string; onShadedBg?: boolean } = $props();
  let dialog: ConfirmDialog | undefined = $state();
  /** The question last asked, which stays while its dialog closes. */
  let ask = $state.raw<Ask>();

  function change(on: boolean | null | undefined) {
    ask = checked ? confirmOff : confirmOn;
    if (!ask) {
      checked = !!on;
      return;
    }
    // The switch has turned already: it is put back until the answer.
    void tick().then(() => {
      (document.getElementById(id) as HTMLInputElement).checked = checked;
      dialog?.openModal();
    });
  }
</script>

<div class="toggle-field">
  <Input type="boolean" role="switch" {id} {label} info={hint} {onShadedBg} bind:value={() => checked, change} />
</div>
{#if ask}
  <ConfirmDialog bind:this={dialog} destructive={checked} title={ask.title} confirmLabel={ask.action} onConfirm={() => { checked = !checked; }}><p>{ask.body}</p></ConfirmDialog>
{/if}
