<script lang="ts">
  import { tick } from 'svelte';
  import { slide } from 'svelte/transition';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { bed } from './bed.svelte';
  import ImportDialog from './ImportDialog.svelte';
  import PageTitle from './PageTitle.svelte';
  import { SETUP_STEPS, setup } from './setup.svelte';
  import SetupForm from './SetupForm.svelte';
  import type { IconName } from '#lib/components/icon/index.ts';
  import type { Go } from './guard.svelte';
  import type { View } from './knobs';
  import type { SetupStep } from './setup.svelte';

  let { go }: { go: Go } = $props();
  type Step = { id: string; title: string; text: string; links: Array<[string, IconName, View?]>; byHand?: boolean };
  const stage = $derived(bed.knobs.stage);
  const fresh = $derived(stage === 'new');
  /** Whether the setup's answers can still be changed here: once there is content, its own pages do that. */
  const open = $derived(fresh || stage === 'set');
  const MOVED = 'The project has content now, so this is changed on its own page.';
  const STEPS = $derived<Array<Step>>([
    { id: 'languages', title: 'Choose the languages', text: MOVED, links: [['Settings', 'settings', 'project']] },
    { id: 'elections', title: 'Add the elections', text: MOVED, links: [['Elections', 'election']] },
    { id: 'arrangement', title: 'Arrange the constituencies', text: MOVED, links: [['Constituencies', 'constituency', 'districts']] },
    ...(setup.answers.arrangement === 'single' ? [] : [{ id: 'districts', title: 'Add the constituencies', text: 'Add them one by one or import a file. For each smaller one, choose the larger one it lies in.', links: [['Constituencies', 'constituency', 'districts']] } as Step]),
    { id: 'questions', title: 'Write the questions', text: 'Add a category of opinion questions and publish at least one question in it.', links: [['Questions', 'opinion', 'questions']] },
    { id: 'people', title: 'Add the parties and candidates', text: 'Add them one by one or import a file.', links: [['Candidates', 'candidates', 'contestants'], ['Parties', 'organization', 'parties']] },
    { id: 'try', title: 'Try the apps', text: 'Add test candidates and parties, and use both apps as voters and candidates will, before you open them.', links: [['Try the apps', 'previewProfile', 'try']], byHand: true },
    { id: 'answers', title: 'Collect the answers', text: 'Choose in the settings who answers and open the Candidate App. Then invite the candidates.', links: [['Emails', 'mail'], ['Settings', 'settings', 'project']] },
    { id: 'look', title: 'Check the texts and the look', text: 'Set the colours and the logo, and read the texts through. The privacy pages need to know who is responsible for the personal data: fill that in in the settings.', links: [['Look', 'photo'], ['Texts', 'language'], ['Settings', 'settings', 'project']], byHand: true },
    { id: 'open', title: 'Open to voters', text: 'Do this last, in the settings.', links: [['Settings', 'settings', 'project']] }
  ]);
  const DONE: Record<string, Array<string>> = { new: [], set: [...SETUP_STEPS], running: [...SETUP_STEPS, 'districts', 'questions'], imported: [...SETUP_STEPS, 'districts', 'questions', 'people'] };
  const done = $derived(new Set([...DONE[stage], ...(fresh ? setup.saved : setup.marked)]));
  const count = $derived(STEPS.filter((s) => done.has(s.id)).length);
  /** The cards opened or closed by hand. Without that, only the first step not done is open. */
  let turned = $state<Record<string, boolean>>({});
  const next = $derived(STEPS.find((s) => !done.has(s.id))?.id);
  const isOpen = (id: string) => turned[id] ?? id === next;
  let message = $state('');

  /** The setup step that must be saved before this one can be answered. */
  const before = (id: string) => (fresh && isSetup(id) ? SETUP_STEPS.slice(0, SETUP_STEPS.indexOf(id)).find((s) => !done.has(s)) : undefined);
  const isSetup = (id: string): id is SetupStep => (SETUP_STEPS as ReadonlyArray<string>).includes(id);
  const titleOf = (id: string) => STEPS.find((s) => s.id === id)?.title;
  let importDialog: ImportDialog | undefined = $state();
  $effect(() => {
    if (stage === 'set') setup.fill();
  });

  async function saved(text: string) {
    turned = {};
    message = text;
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
  <PageTitle view="start" title="Getting started" />
  <p>Take the steps in order. The page follows what the project holds, so you can leave and come back at any time.</p>
  {#if open}
    <div class="start-import">
      <Button class="w-auto" icon="upload" iconPos="left" text="Import a whole project" onclick={() => importDialog?.open()} />
      {#if stage === 'set'}<Button class="w-auto" icon="download" iconPos="left" text="Get an Excel workbook to fill in" />{/if}
    </div>
    <ImportDialog bind:this={importDialog} onDone={() => saved('The project was imported.')} />
  {/if}
  <p role="status" class="steps-count"><strong>{count} of {STEPS.length}</strong> steps done</p>
  <div class="start-message"><StatusBanner mode="live" tone="success" {message} dismissKey={message} /></div>
  <ol class="stages">
    {#each STEPS as step, i (step.id)}
      {@const finished = done.has(step.id)}
      {@const unfolded = isOpen(step.id)}
      {@const first = before(step.id)}
      <li class="stage" class:finished class:next={step.id === next}>
        <h2><button id="step-{step.id}" aria-expanded={unfolded} aria-controls="step-{step.id}-body" onclick={() => (turned[step.id] = !unfolded)}>
          <span class="step-sign" aria-hidden="true">{#if finished}<Icon name="check" size="sm" />{:else}{i + 1}{/if}</span>
          <span class="step-title">{step.title}<span class="sr-only">{finished ? ', done' : ''}</span></span>
          {#if step.id === next}<small>Do this next</small>{/if}
          <Icon name={unfolded ? 'collapse' : 'expand'} />
        </button></h2>
        {#if unfolded}
          <div class="stage-body" id="step-{step.id}-body" transition:slide={{ duration: 180 }}>
            {#if first}<p>Save “{titleOf(first)}” first.</p>
            {:else if open && isSetup(step.id)}<SetupForm step={step.id} saved={finished} onDone={(again) => saved(again ? 'The changes were saved.' : '')} />
            {:else}
            <p>{step.text}</p>
            <ul class="stage-links">{#each step.links as [label, icon, view] (label)}<li><Button text={label} {icon} iconPos="left" disabled={fresh} onclick={() => view && go(view)} /></li>{/each}</ul>
            {#if step.byHand && !fresh}<label class="step-check"><input type="checkbox" class="checkbox checkbox-primary" checked={finished} onchange={(e) => mark(step.id, e.currentTarget.checked)} />Mark as completed</label>{/if}
            {/if}
          </div>
        {/if}
      </li>
    {/each}
  </ol>
</div>
