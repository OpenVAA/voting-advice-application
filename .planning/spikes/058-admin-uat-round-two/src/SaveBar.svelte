<!--@component The save panel of a page's one form. With changes it has Cancel and Save; once they are saved, only a button that closes it, until something changes again. `note`: what else the user should know before saving, such as where the changes go. -->
<script lang="ts">
  import { tick } from 'svelte';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import type { Snippet } from 'svelte';
  import type { Form, Problem } from './guard.svelte';

  let { form, note, onProblem }: { form: Form<any>; note?: Snippet; onProblem?: (p: Problem) => void | Promise<void> } = $props();

  const shown = $derived(form.dirty || form.saving || form.problems.length > 0 || !!form.outcome);
  const finished = $derived(form.outcome === 'saved' && !form.dirty);
  let open = $state(false);
  let discard: ConfirmDialog | undefined = $state();
  let bar: HTMLElement | undefined = $state();
  const things = $derived(form.problems.length === 1 ? '1 thing to fix' : `${form.problems.length} things to fix`);
  const MESSAGES = { saved: 'Saved', conflict: 'Somebody else saved this while you were editing it.', fail: 'Not saved: no connection. Your changes are still here.' };

  async function save(force = false) {
    await form.save(force);
    await tick();
    if (finished && (!document.activeElement || document.activeElement === document.body)) bar?.querySelector<HTMLElement>('.more')?.focus();
  }
  async function go(e: MouseEvent, p: Problem) {
    e.preventDefault();
    await onProblem?.(p);
    await tick();
    const field = document.getElementById(p.fieldId);
    (field?.matches('input, textarea, select') ? field : field?.querySelector<HTMLElement>('input, textarea'))?.focus();
  }
</script>

<div class="save-bar" class:shown role="group" aria-label="Save the changes" bind:this={bar}>
  {#if open && form.problems.length}
    <ul class="problems">{#each form.problems as p (p.fieldId)}<li><a href="#{p.fieldId}" onclick={(e) => go(e, p)}>{p.message}</a></li>{/each}</ul>
  {/if}
  <div class="save-row">
    <div class="save-text">
      <div class="save-state" role="status">
        {#if form.saving}Saving…
        {:else if form.problems.length}<span class="problem"><Icon name="warning" size="sm" />{things}</span>
        {:else if form.outcome}<span class={finished ? 'good' : 'problem'}><Icon name={finished ? 'check' : 'warning'} size="sm" />{MESSAGES[form.outcome]}</span>
        {:else if form.dirty}Unsaved changes{/if}
      </div>
      {#if note && !finished}<div class="save-note">{@render note()}</div>{/if}
    </div>
    {#if form.problems.length}<button type="button" class="text-button" aria-expanded={open} onclick={() => (open = !open)}>{open ? 'Hide' : 'Show'}</button>{/if}
    <div class="save-buttons">
      {#if finished}
        <button type="button" class="more" aria-label="Close" title="Close" onclick={() => (form.outcome = undefined)}><Icon name="close" /></button>
      {:else if form.outcome === 'conflict'}
        <button type="button" class="text-button" onclick={() => form.revert()}>See their version</button>
        <Button variant="main" class="w-auto" text="Save mine instead" onclick={() => save(true)} />
      {:else}
        <button type="button" class="text-button" disabled={form.saving} onclick={() => discard?.openModal()}>Cancel</button>
        <Button variant="main" class="w-auto" text={form.outcome === 'fail' ? 'Try again' : 'Save'} loading={form.saving} onclick={() => save()} />
      {/if}
    </div>
  </div>
</div>

<ConfirmDialog bind:this={discard} destructive title="Discard your changes?" confirmLabel="Discard" onConfirm={() => form.revert()}><p>Everything on this page goes back to how it was last saved.</p></ConfirmDialog>
