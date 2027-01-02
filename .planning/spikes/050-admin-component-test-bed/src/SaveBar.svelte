<!--@component Save, Cancel and what they lead to, in one bar. Save is never disabled: pressed with something left to fix, it says what, and each item leads to its field. -->
<script lang="ts" module>
  export type Outcome = { kind: 'saved' | 'conflict' | 'fail' };
  export type Problem = { fieldId: string; message: string };
</script>

<script lang="ts">
  import { FormActions } from '#lib/admin/components/formActions/index.ts';
  import { ErrorSummary } from '#lib/admin/components/errorSummary/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { bed } from './bed.svelte';

  let { dirty, saving, problems, outcome, onSave, onCancel, onTheirs }: { dirty: boolean; saving: boolean; problems: Array<Problem>; outcome?: Outcome; onSave: (force?: boolean) => void; onCancel: () => void; onTheirs: () => void } = $props();

  const place = $derived(bed.knobs.save);
  const shown = $derived(bed.knobs.saveShown === 'always' || dirty || saving || problems.length > 0 || !!outcome);
  let open = $state(false);
  const listed = $derived(problems.length > 0 && (open || bed.knobs.errors === 'list'));
  const things = $derived(problems.length === 1 ? '1 thing to fix' : `${problems.length} things to fix`);
  const MESSAGES = { saved: 'Saved', conflict: 'Somebody else saved this question while you were editing it.', fail: 'Not saved: no connection. Your changes are still here.' };

  function go(e: MouseEvent, id: string) {
    e.preventDefault();
    const field = document.getElementById(id);
    (field?.matches('input, textarea, select') ? field : (field?.querySelector<HTMLElement>('[lang]:is(input, textarea)') ?? field?.querySelector<HTMLElement>('input, button.line')))?.focus();
  }
</script>

{#if place === 'today'}
  <FormActions
    submitLabel="Save"
    submitType="button"
    pending={saving}
    submitDisabled={!dirty}
    submitDisabledReason="Nothing has changed"
    onSubmit={() => onSave()}
    {onCancel}
    status={outcome && { message: MESSAGES[outcome.kind], tone: outcome.kind === 'saved' ? 'success' : 'error', key: outcome }}>
    {#snippet messages()}{#if problems.length}<ErrorSummary errors={problems} focusOnMount={false} />{/if}{/snippet}
  </FormActions>
{:else}
  <div class="save-bar at-{place}" class:shown role="group" aria-label="Save the changes">
    {#if listed}
      <ul class="problems">{#each problems as p (p.fieldId)}<li><a href="#{p.fieldId}" onclick={(e) => go(e, p.fieldId)}>{p.message}</a></li>{/each}</ul>
    {/if}
    <div class="save-row">
      <div class="save-state" role="status">
        {#if saving}Saving…
        {:else if problems.length}<span class="problem"><Icon name="warning" size="sm" />{things}</span>
        {:else if outcome}<span class={outcome.kind === 'saved' ? 'good' : 'problem'}><Icon name={outcome.kind === 'saved' ? 'check' : 'warning'} size="sm" />{MESSAGES[outcome.kind]}</span>
        {:else if dirty}Unsaved changes
        {:else}No changes{/if}
      </div>
      {#if problems.length && bed.knobs.errors === 'count'}<button type="button" class="text-button" aria-expanded={open} onclick={() => (open = !open)}>{open ? 'Hide' : 'Show'}</button>{/if}
      <div class="save-buttons">
        {#if outcome?.kind === 'conflict'}
          <button type="button" class="text-button" onclick={onTheirs}>See their version</button>
          <Button variant="main" class="w-auto" text="Save mine instead" onclick={() => onSave(true)} />
        {:else}
          {#if dirty}<button type="button" class="text-button" disabled={saving} onclick={onCancel}>Cancel</button>{/if}
          <Button variant="main" class="w-auto" text={outcome?.kind === 'fail' ? 'Try again' : 'Save'} loading={saving} onclick={() => onSave()} />
        {/if}
      </div>
    </div>
  </div>
{/if}
