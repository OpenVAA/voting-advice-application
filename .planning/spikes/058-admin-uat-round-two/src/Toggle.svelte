<!--@component The boolean `Input`, with one addition: `confirmOff` asks before it is switched off, `confirmOn` before it is switched on. Until the answer it stays as it was. -->
<script lang="ts" module>
  export type Ask = { title: string; body: string; action: string };
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';

  let { label, hint, checked = $bindable(), confirmOff, confirmOn, id }: { label: string; hint?: string; checked: boolean; confirmOff?: Ask; confirmOn?: Ask; id: string } = $props();
  let dialog: ConfirmDialog | undefined = $state();
  /** The question last asked, which stays while its dialog closes. */
  let ask = $state.raw<Ask>();

  function change(e: Event & { currentTarget: HTMLInputElement }) {
    ask = checked ? confirmOff : confirmOn;
    if (!ask) {
      checked = e.currentTarget.checked;
      return;
    }
    e.currentTarget.checked = checked;
    void tick().then(() => dialog?.openModal());
  }
</script>

<div class="toggle-field">
  <label for={id} class="text-secondary mx-md my-6 font-bold">{label}</label>
  <div class="min-h-touch ms-md gap-x-sm flex items-center">
    <input type="checkbox" role="switch" {id} class="toggle toggle-primary vaa-control-edge" {checked} onchange={change} aria-describedby={hint ? `${id}-hint` : undefined} />
    <span aria-hidden="true">{checked ? 'Yes' : 'No'}</span>
  </div>
  {#if hint}<p class="m-md small-info" id="{id}-hint">{hint}</p>{/if}
</div>
{#if ask}
  <ConfirmDialog bind:this={dialog} destructive={checked} title={ask.title} confirmLabel={ask.action} onConfirm={() => { checked = !checked; }}><p>{ask.body}</p></ConfirmDialog>
{/if}
