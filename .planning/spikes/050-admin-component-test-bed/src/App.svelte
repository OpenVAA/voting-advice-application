<script lang="ts">
  import { bed } from './bed.svelte';
  import ComponentsView from './ComponentsView.svelte';
  import ContestantsView from './ContestantsView.svelte';
  import { data } from './data.svelte';
  import EditView from './EditView.svelte';
  import { KNOBS } from './knobs';
  import QuestionsView from './QuestionsView.svelte';
  import type { View } from './knobs';

  const VIEWS: Array<[View, string]> = [['questions', 'Questions'], ['edit', 'Edit'], ['contestants', 'Candidates'], ['components', 'Components']];
  let view = $state<View>('questions');
  let question = $state('q1');
  let options = $state(false);
  let copied = $state('');

  function show(v: View) {
    view = v;
    scrollTo(0, 0);
  }
  function open(id: string) {
    question = id;
    show('edit');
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

<header>
  <nav aria-label="Views">
    {#each VIEWS as [id, label] (id)}<button aria-current={view === id ? 'page' : undefined} onclick={() => show(id)}>{label}</button>{/each}
  </nav>
  <button class="options" aria-expanded={options} onclick={() => ((options = !options), (copied = ''))}>
    <svg viewBox="0 0 24 24" width="20" aria-hidden="true"><path d="M3 7h10M19 7h2M3 17h2M11 17h10" stroke="currentColor" stroke-width="2" /><circle cx="16" cy="7" r="3" fill="none" stroke="currentColor" stroke-width="2" /><circle cx="8" cy="17" r="3" fill="none" stroke="currentColor" stroke-width="2" /></svg>
    <span>Options</span>
  </button>
</header>

<main>
  {#if view === 'questions'}<QuestionsView onOpen={open} />
  {:else if view === 'contestants'}<ContestantsView />
  {:else if view === 'edit'}{#key question}<EditView id={question} onBack={() => show('questions')} />{/key}
  {:else}<ComponentsView />{/if}
</main>

{#if options}
  <aside aria-label="Options">
    <div class="top"><b>Options</b><button onclick={() => (options = false)}>Close</button></div>
    <div class="panel-scroll">
      {#each KNOBS.filter((g) => g.views.includes(view)) as group (group.title)}
        <h2>{group.title}</h2>
        {#each group.knobs as knob (knob.id)}
          <fieldset>
            <legend>{knob.name}</legend>
            <div class="picks-row">
              {#each knob.options as [value, label] (value)}
                <label><input type="radio" class="sr-only" name="knob-{knob.id}" {value} bind:group={bed.knobs[knob.id]} />{label}</label>
              {/each}
            </div>
          </fieldset>
        {/each}
      {/each}
      <div class="foot">
        <button class="btn btn-primary" onclick={copy}>Copy my choices</button>
        <button class="btn btn-ghost" onclick={() => { bed.reset(); data.reset(); }}>Start over</button>
        <span role="status">{copied}</span>
        {#if copied.startsWith('Select')}<pre>{bed.summary}</pre>{/if}
        <p>The copy holds the options of every view. The questions, candidates and parties are invented, and nothing is saved anywhere.</p>
      </div>
    </div>
  </aside>
{/if}

<style>
  header { position: sticky; top: 0; z-index: 30; height: 56px; display: flex; align-items: center; justify-content: space-between; gap: 4px; padding: 0 8px; background: var(--color-base-100); border-bottom: 1px solid var(--color-base-300); }
  nav { display: flex; min-width: 0; }
  header button { min-height: 44px; padding: 0 10px; font-size: 14px; cursor: pointer; border-radius: 8px; }
  nav button[aria-current] { color: var(--color-primary); font-weight: 700; text-decoration: underline; text-underline-offset: 6px; text-decoration-thickness: 2px; }
  .options { display: flex; align-items: center; gap: 6px; background: var(--color-base-200); }
  aside { position: fixed; z-index: 40; inset: auto 0 0; height: 62dvh; display: flex; flex-direction: column; background: var(--color-base-200); color: var(--color-base-content); border-radius: 16px 16px 0 0; box-shadow: 0 -4px 30px #0006; }
  .top { display: flex; justify-content: space-between; align-items: center; padding: 4px 16px; }
  .top button { min-height: 44px; font-weight: 700; color: var(--color-primary); cursor: pointer; }
  .panel-scroll { flex: 1; min-height: 0; padding: 0 16px 24px; overflow-y: auto; overscroll-behavior: contain; }
  h2 { font-size: 16px; text-align: start; margin: 16px 0 4px; }
  fieldset { padding: 8px 0; min-width: 0; }
  legend { font-size: 13px; color: var(--color-secondary); padding-bottom: 6px; }
  .picks-row { display: flex; flex-wrap: wrap; gap: 6px; }
  .picks-row label { min-height: 44px; display: inline-flex; align-items: center; padding: 0 12px; border-radius: 8px; border: 1px solid var(--color-base-300); background: var(--color-base-100); font-size: 14px; cursor: pointer; }
  .picks-row label:has(:checked) { background: var(--color-primary); color: var(--color-primary-content); border-color: var(--color-primary); }
  .picks-row label:has(:focus-visible) { outline: 2px solid var(--color-base-content); outline-offset: 2px; }
  .foot { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 16px; font-size: 14px; }
  .foot .btn { min-height: 44px; }
  .foot p, .foot pre { width: 100%; margin: 8px 0 0; font-size: 13px; color: var(--color-secondary); white-space: pre-wrap; }
  .foot pre { user-select: all; }
  @media (max-width: 420px) {
    header button { padding: 0 6px; font-size: 13px; }
    .options span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  }
  @media (min-width: 1000px) {
    aside { inset: 56px 0 0 auto; width: 340px; height: auto; border-radius: 0; box-shadow: none; border-left: 1px solid var(--color-base-300); }
    :global(main):has(~ aside) { padding-right: 340px; }
  }
</style>
