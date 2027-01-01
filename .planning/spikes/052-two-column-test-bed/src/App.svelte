<script lang="ts">
  import { drawerHost } from '#lib/components/modal/drawerHost/index.ts';
  import { bed } from './bed.svelte';
  import { column } from './column.svelte';
  import Compare from './Compare.svelte';
  import { KNOBS } from './knobs';
  import { page } from './page.svelte';
  import Question from './Question.svelte';
  import Results from './Results.svelte';
  import Shell from './Shell.svelte';
  import type { View } from './knobs';

  const VIEWS: Array<[View, string]> = [['results', 'Results'], ['question', 'Question'], ['compare', 'Compare']];
  let knobs = $state(false);
  let copied = $state('');

  function show(view: View) {
    drawerHost.close(undefined, { instant: true });
    page.view = view;
    scrollTo(0, 0);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(bed.summary);
      copied = 'Copied';
    } catch {
      copied = 'Select the text below and copy it';
    }
  }
</script>

<div class="app" class:knobs>
  <Shell>
    {#snippet header()}
      <header>
        <b>Westport votes</b>
        <nav aria-label="Pages">
          {#each VIEWS as [id, label] (id)}<button aria-current={page.view === id ? 'page' : undefined} onclick={() => show(id)}>{label}</button>{/each}
        </nav>
      </header>
    {/snippet}
    {#key bed.resets}
      {#if page.view === 'results'}<Results />{:else if page.view === 'question'}<Question />{:else}<Compare />{/if}
    {/key}
  </Shell>
</div>

<button class="options" aria-expanded={knobs} onclick={() => ((knobs = !knobs), (copied = ''))}>{knobs ? 'Close options' : 'Options'}</button>

{#if knobs}
  <aside aria-label="Options">
    <p>The page is {column.width} px wide{column.hasRoom ? ', with room for two columns' : ', so popups open as a drawer'}.</p>
    {#each KNOBS.filter((g) => g.views.includes(page.view)) as group (group.title)}
      <h2>{group.title}</h2>
      {#each group.knobs as knob (knob.id)}
        <fieldset>
          <legend>{knob.name}</legend>
          <div class="choices">
            {#each knob.options as [value, label] (value)}
              <label>
                <input type="radio" class="sr-only" name="knob-{knob.id}" {value} checked={bed.knobs[knob.id] === value} onchange={() => bed.choose(knob.id, value)} />{label}
              </label>
            {/each}
          </div>
        </fieldset>
      {/each}
    {/each}
    <div class="foot">
      <button class="btn btn-primary" onclick={copy}>Copy my choices</button>
      <button class="btn btn-ghost" onclick={() => (drawerHost.close(), bed.reset())}>Start over</button>
      <span role="status">{copied}</span>
      {#if copied.startsWith('Select')}<pre>{bed.summary}</pre>{/if}
      <p>The candidates, parties and questions are invented.</p>
    </div>
  </aside>
{/if}

<style>
  header { height: 56px; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 12px; background: var(--color-base-100); }
  header b { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  nav { display: flex; }
  header button { min-height: 44px; padding: 0 10px; font-size: 14px; cursor: pointer; border-radius: 8px; }
  nav button[aria-current] { color: var(--color-primary); font-weight: 700; text-decoration: underline; text-underline-offset: 6px; text-decoration-thickness: 2px; }
  .options { position: fixed; z-index: 50; left: 12px; bottom: 12px; min-height: 44px; padding: 0 18px; border-radius: 999px; background: var(--color-neutral); color: var(--color-base-100); font-weight: 700; font-size: 14px; cursor: pointer; box-shadow: 0 2px 12px #0005; }
  aside { position: fixed; z-index: 40; inset: auto 0 0; height: 62dvh; overflow-y: auto; padding: 16px 16px 80px; background: var(--color-base-200); border-radius: 16px 16px 0 0; box-shadow: 0 -4px 30px #0006; }
  aside > p { font-size: 13px; margin: 0; color: var(--color-base-content); }
  h2 { font-size: 16px; text-align: start; margin: 16px 0 4px; }
  fieldset { padding: 8px 0; min-width: 0; }
  legend { font-size: 13px; padding-bottom: 6px; }
  .choices { display: flex; flex-wrap: wrap; gap: 6px; }
  .choices label { min-height: 44px; display: inline-flex; align-items: center; padding: 0 12px; border-radius: 8px; border: 1px solid var(--color-base-300); background: var(--color-base-100); font-size: 14px; cursor: pointer; }
  .choices label:has(:checked) { background: var(--color-primary); color: var(--color-primary-content); border-color: var(--color-primary); }
  .choices label:has(:focus-visible) { outline: 2px solid var(--color-base-content); outline-offset: 2px; }
  .foot { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 16px; font-size: 14px; }
  .foot p, .foot pre { width: 100%; margin: 8px 0 0; font-size: 13px; white-space: pre-wrap; user-select: all; }
  @media (min-width: 1330px) {
    aside { inset: 0 auto 0 0; width: 300px; height: auto; border-radius: 0; box-shadow: 1px 0 0 var(--color-base-300); }
    .app.knobs { padding-left: 300px; }
  }
</style>
