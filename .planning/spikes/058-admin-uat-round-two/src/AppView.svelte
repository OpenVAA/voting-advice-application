<!--@component A stand-in for the Voter and the Candidate App, for trying the Preview button over them. -->
<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { bed } from './bed.svelte';
  import { as } from './preview.svelte';
  import PreviewButton from './PreviewButton.svelte';
  import type { Go } from './guard.svelte';

  let { go }: { go: Go } = $props();
  const voter = $derived(bed.knobs.previewApp === 'voter');
  const byLink = $derived(bed.knobs.previewBy === 'link');
  const access = $derived(bed.knobs.access);
  const app = $derived(voter ? 'Voter App' : 'Candidate App');
  const whom = $derived(as.name || 'a test candidate');
  const open = $derived(access === 'both' || access === (voter ? 'voters' : 'candidates'));
  /** A preview link opens nothing in a suspended project. */
  const shut = $derived(byLink && access === 'suspended');
  let ended = $state(false);
  const title = $derived(access === 'maintenance' ? 'Under maintenance' : access === 'suspended' ? 'The project is suspended' : voter ? 'Not open to voters' : 'Not open to candidates');
</script>

<div class="stand-in">
  <p class="stand-in-bar"><b>{voter ? 'Election Compass' : 'Election Compass for Candidates'}</b></p>
  {#if !open && (ended || shut)}
    <h1>{access === 'maintenance' ? 'We’ll be back soon' : `The ${app} isn’t open yet`}</h1>
    <p>This is what everybody else sees.</p>
    {#if ended}<Button text="Open the preview link again" onclick={() => (ended = false)} />{/if}
  {:else}
    <h1>{voter ? 'Find the candidates who think like you' : `Hello, ${whom}`}</h1>
    <p>{voter ? 'Answer 26 questions and see which candidates and parties in your constituency agree with you.' : 'Fill in your information and answer the questions, so that voters can find you.'}</p>
    <div class="stand-in-lines" aria-hidden="true"><span></span><span></span><span></span></div>
    <Button variant="main" text={voter ? 'Start' : 'Continue'} />
    {#if open}<p class="stand-in-note">The app is open, so there is no Preview button. Choose another state under Options.</p>{/if}
  {/if}
</div>

{#if !open && !ended && !shut}
  <PreviewButton {title} leave={byLink ? { label: 'End the preview', run: () => (ended = true) } : { label: 'Back to the Admin App', run: () => go('try') }}>
    <p>{access === 'maintenance' ? 'Everybody else sees a notice that the apps are under maintenance.' : `Everybody else sees a notice that the ${app} is closed.`}</p>
    <p>{byLink ? 'You see the app because you have a preview link. It works until 8 January 2027.' : 'You see the app because you manage the project.'}{voter ? '' : ` You are signed in as ${whom}.`}</p>
    {#if voter}<p>Test candidates and parties are included. They go away when the app opens.</p>{/if}
  </PreviewButton>
{/if}
