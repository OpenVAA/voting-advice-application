<script lang="ts">
  import { slide } from 'svelte/transition';
  import { SvelteSet } from 'svelte/reactivity';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import Page from './Page.svelte';
  import type { Go } from './guard.svelte';
  import type { View } from './knobs';

  let { go }: { go: Go } = $props();
  type Step = { id: string; title: string; text: string; links: Array<[string, View?]>; byHand?: boolean };
  const STEPS: Array<Step> = [
    { id: 'election', title: 'Set up the election', text: 'Add the constituencies and the election that uses them.', links: [['Elections'], ['Constituencies']] },
    { id: 'questions', title: 'Write the questions', text: 'Add a category of opinion questions and publish at least one question in it.', links: [['Questions', 'questions']] },
    { id: 'people', title: 'Add the parties and candidates', text: 'Add them one by one or import a file.', links: [['Candidates and parties', 'contestants']] },
    { id: 'answers', title: 'Collect the answers', text: 'Open the Candidate App and invite the candidates to answer.', links: [['Emails'], ['Settings']] },
    { id: 'look', title: 'Check the texts and the look', text: 'Set the colours, the logo and the contact address, and read the texts through.', links: [['Look'], ['Texts']], byHand: true },
    { id: 'open', title: 'Open to voters', text: 'Do this last, in the settings.', links: [['Settings']] }
  ];
  const done = new SvelteSet(['election', 'questions']);
  /** The cards opened or closed by hand. Without that, a card is open until its step is done. */
  let turned = $state<Record<string, boolean>>({});
  const isOpen = (id: string) => turned[id] ?? !done.has(id);
  const next = $derived(STEPS.find((s) => !done.has(s.id))?.id);

  function mark(id: string, on: boolean) {
    if (on) done.add(id);
    else done.delete(id);
    delete turned[id];
    if (on) document.getElementById(`step-${id}`)?.focus();
  }
</script>

<Page back={{ label: 'Home', run: () => go('home') }} title="Getting started" intro="Take the steps in order. The page follows what the project holds, so you can leave and come back at any time.">
  <p role="status" class="steps-count"><strong>{done.size} of {STEPS.length}</strong> steps done</p>
  <ol class="stages">
    {#each STEPS as step, i (step.id)}
      {@const finished = done.has(step.id)}
      {@const open = isOpen(step.id)}
      <li class="stage" class:finished class:next={step.id === next}>
        <h2><button id="step-{step.id}" aria-expanded={open} aria-controls="step-{step.id}-body" onclick={() => (turned[step.id] = !open)}>
          <span class="step-sign" aria-hidden="true">{#if finished}<Icon name="check" size="sm" />{:else}{i + 1}{/if}</span>
          <span class="step-title">{step.title}<span class="sr-only">{finished ? ', done' : ''}</span></span>
          {#if step.id === next}<small>Do this next</small>{/if}
          <Icon name={open ? 'collapse' : 'expand'} />
        </button></h2>
        {#if open}
          <div class="stage-body" id="step-{step.id}-body" transition:slide={{ duration: 180 }}>
            <p>{step.text}</p>
            <div class="row">{#each step.links as [label, view] (label)}<Button text={label} class="w-auto" onclick={() => view && go(view)} />{/each}</div>
            {#if step.byHand}<label class="step-check"><input type="checkbox" class="checkbox checkbox-primary" checked={finished} onchange={(e) => mark(step.id, e.currentTarget.checked)} />Mark as completed</label>{/if}
          </div>
        {/if}
      </li>
    {/each}
  </ol>
</Page>
