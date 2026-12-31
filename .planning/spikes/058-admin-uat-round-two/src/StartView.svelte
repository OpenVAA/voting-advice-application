<script lang="ts">
  import { tick } from 'svelte';
  import { slide } from 'svelte/transition';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { bed } from './bed.svelte';
  import { setup } from './setup.svelte';
  import SetupForm from './SetupForm.svelte';
  import type { IconName } from '#lib/components/icon/index.ts';
  import type { Go } from './guard.svelte';
  import type { View } from './knobs';

  let { go }: { go: Go } = $props();
  type Step = { id: string; title: string; text: string; links: Array<[string, IconName, View?]>; byHand?: boolean };
  const stage = $derived(bed.knobs.stage);
  const fresh = $derived(stage === 'new');
  const STEPS = $derived<Array<Step>>([
    { id: 'setup', title: 'Set up the project', ...(stage === 'set' ? { text: 'Its languages, elections and constituency groups are there. Until the project has questions, candidates or parties, you can still change the answers.', links: [] } : { text: 'The project has content now, so its setup is changed on these pages.', links: [['Settings', 'settings'], ['Elections', 'election'], ['Constituencies', 'constituency', 'districts']] }) },
    ...(setup.answers.arrangement === 'single' ? [] : [{ id: 'districts', title: 'Add the constituencies', text: 'Add them one by one or import a file. For each smaller one, choose the larger one it lies in.', links: [['Constituencies', 'constituency', 'districts']] } as Step]),
    { id: 'questions', title: 'Write the questions', text: 'Add a category of opinion questions and publish at least one question in it.', links: [['Questions', 'opinion', 'questions']] },
    { id: 'people', title: 'Add the parties and candidates', text: 'Add them one by one or import a file.', links: [['Candidates', 'candidates', 'contestants'], ['Parties', 'organization', 'contestants']] },
    { id: 'answers', title: 'Collect the answers', text: 'Open the Candidate App and invite the candidates to answer.', links: [['Emails', 'mail'], ['Settings', 'settings']] },
    { id: 'look', title: 'Check the texts and the look', text: 'Set the colours, the logo and the contact address, and read the texts through.', links: [['Look', 'photo'], ['Texts', 'language']], byHand: true },
    { id: 'open', title: 'Open to voters', text: 'Do this last, in the settings.', links: [['Settings', 'settings']] }
  ]);
  const DONE: Record<string, Array<string>> = { new: [], set: ['setup'], running: ['setup', 'districts', 'questions'], imported: ['setup', 'districts', 'questions', 'people'] };
  const done = $derived(new Set([...DONE[stage], ...(fresh ? [] : setup.marked)]));
  const count = $derived(STEPS.filter((s) => done.has(s.id)).length);
  /** The cards opened or closed by hand. Without that, only the first step not done is open. */
  let turned = $state<Record<string, boolean>>({});
  const next = $derived(STEPS.find((s) => !done.has(s.id))?.id);
  const isOpen = (id: string) => turned[id] ?? id === next;
  let message = $state('');

  async function wasSetUp() {
    turned = {};
    message = stage === 'imported' ? 'The project was imported and set up.' : 'The project was set up.';
    await tick();
    (document.getElementById(`step-${next}`) ?? document.querySelector<HTMLElement>('main h1'))?.focus();
  }
  function mark(id: string, on: boolean) {
    setup.marked = on ? [...setup.marked, id] : setup.marked.filter((m) => m !== id);
    delete turned[id];
    if (on) document.getElementById(`step-${id}`)?.focus();
  }
</script>

<div class="home">
  <button class="back" onclick={() => go('home')}><Icon name="previous" size="sm" />Home</button>
  {#if fresh && bed.knobs.setup === 'page'}
    <h1 tabindex="-1">Set up the project</h1>
    <p>A few questions, or a file of another project. Your answers are kept if you visit another page, and nothing is saved before the last step.</p>
    <div class="setup-page"><SetupForm level="h2" onDone={wasSetUp} /></div>
  {:else}
  <h1 tabindex="-1">Getting started</h1>
  <p>Take the steps in order. The page follows what the project holds, so you can leave and come back at any time.</p>
  <p role="status" class="steps-count"><strong>{count} of {STEPS.length}</strong> steps done</p>
  <div class="start-message"><StatusBanner mode="live" tone="success" {message} dismissKey={message} /></div>
  {#if stage === 'set'}<button class="text-button"><Icon name="download" size="sm" />Or fill in the rest in one Excel workbook</button>{/if}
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
            {#if step.id === 'setup' && fresh}<SetupForm onDone={wasSetUp} />{:else}
            <p>{step.text}</p>
            <ul class="stage-links">{#each step.links as [label, icon, view] (label)}<li><Button text={label} {icon} iconPos="left" disabled={fresh} onclick={() => view && go(view, label === 'Parties' ? 'parties' : '')} /></li>{/each}</ul>
            {#if step.id === 'setup' && stage === 'set'}<div><Button class="w-auto" text="Change the answers" onclick={() => { turned = {}; message = ''; setup.again(); }} /></div>{/if}
            {#if step.byHand && !fresh}<label class="step-check"><input type="checkbox" class="checkbox checkbox-primary" checked={finished} onchange={(e) => mark(step.id, e.currentTarget.checked)} />Mark as completed</label>{/if}
            {/if}
          </div>
        {/if}
      </li>
    {/each}
  </ol>
  {/if}
</div>
