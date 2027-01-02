<script lang="ts">
  import { ConfirmDialog, AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import AccountView from './AccountView.svelte';
  import AppMenu from './AppMenu.svelte';
  import AppView from './AppView.svelte';
  import AlliancesView from './AlliancesView.svelte';
  import { bed } from './bed.svelte';
  import CategoryView from './CategoryView.svelte';
  import ContestantsView from './ContestantsView.svelte';
  import ContestantView from './ContestantView.svelte';
  import CustomersView from './CustomersView.svelte';
  import { data } from './data.svelte';
  import { districts } from './districts.svelte';
  import DistrictsView from './DistrictsView.svelte';
  import { guard } from './guard.svelte';
  import HomeView from './HomeView.svelte';
  import { KNOBS } from './knobs';
  import PartyView from './PartyView.svelte';
  import { ABOVE } from './pages';
  import { links } from './preview.svelte';
  import { service } from './projects.svelte';
  import ProjectsView from './ProjectsView.svelte';
  import ProjectSettingsView from './ProjectSettingsView.svelte';
  import QuestionsView from './QuestionsView.svelte';
  import QuestionView from './QuestionView.svelte';
  import ServiceView from './ServiceView.svelte';
  import SettingsView from './SettingsView.svelte';
  import { setup } from './setup.svelte';
  import StartView from './StartView.svelte';
  import TryView from './TryView.svelte';
  import type { View } from './knobs';

  /** The views of the bar: what it shows, and who the person signed in then is. */
  const VIEWS: Array<{ view: View; label: string; id?: string; who?: string }> = [
    { view: 'home', label: 'Home' },
    { view: 'start', label: 'Getting started' },
    { view: 'projects', label: 'Several projects', who: 'several' },
    { view: 'service', label: 'Service admin', who: 'service' },
    { view: 'settings', label: 'Your settings' },
    { view: 'project', label: 'Project settings' },
    { view: 'districts', label: 'Constituencies' },
    { view: 'questions', label: 'Questions' },
    { view: 'question', label: 'A question', id: 'q1' },
    { view: 'contestants', label: 'Candidates' },
    { view: 'contestant', label: 'A candidate', id: 'c7' },
    { view: 'parties', label: 'Parties' },
    { view: 'party', label: 'A party', id: 'p0' },
    { view: 'alliances', label: 'Alliances' },
    { view: 'try', label: 'Try the apps' },
    { view: 'preview', label: 'An app in preview' }
  ];
  let view = $state<View>('home');
  let id = $state('');
  let options = $state(false);
  let copied = $state('');
  let leaving = $state<[View, string, string?]>();
  let leaveDialog: AdminDialog | undefined = $state();
  let plainDialog: ConfirmDialog | undefined = $state();
  let saving = $state(false);

  /** The one way from a page to another, so that every page has the warning. */
  function go(to: View, its = '', who?: string) {
    if (guard.dirty) {
      leaving = [to, its, who];
      (bed.knobs.leaving === '3' ? leaveDialog : plainDialog)?.openModal();
      return;
    }
    show(to, its, who);
  }
  function show(to: View, its: string, who?: string) {
    if (who) bed.knobs.who = who;
    if (to !== 'settings') service.inside = !ABOVE.includes(to);
    [view, id] = [to, its];
    scrollTo(0, 0);
  }
  function leave() {
    leaveDialog?.closeModal();
    if (leaving) show(...leaving);
  }
  async function saveAndLeave() {
    saving = true;
    const saved = await guard.save();
    saving = false;
    leaveDialog?.closeModal();
    if (saved && leaving) show(...leaving);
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
  <AppMenu {go} {view} />
  <nav aria-label="Views">
    {#each VIEWS as v (v.view)}<button aria-current={view === v.view ? 'page' : undefined} onclick={() => go(v.view, v.id, v.who)}>{v.label}</button>{/each}
  </nav>
  <button class="options" aria-expanded={options} onclick={() => ((options = !options), (copied = ''))}>
    <svg viewBox="0 0 24 24" width="20" aria-hidden="true"><path d="M3 7h10M19 7h2M3 17h2M11 17h10" stroke="currentColor" stroke-width="2" /><circle cx="16" cy="7" r="3" fill="none" stroke="currentColor" stroke-width="2" /><circle cx="8" cy="17" r="3" fill="none" stroke="currentColor" stroke-width="2" /></svg>
    <span>Options</span>
  </button>
</header>

<svelte:window onbeforeunload={(e) => guard.dirty && e.preventDefault()} />

<main>
  {#if view === 'home'}<HomeView {go} />
  {:else if view === 'start'}<StartView {go} />
  {:else if view === 'districts'}<DistrictsView {go} />
  {:else if view === 'questions'}<QuestionsView {go} />
  {:else if view === 'question'}{#key id}<QuestionView {id} {go} />{/key}
  {:else if view === 'category'}{#key id}<CategoryView {id} {go} />{/key}
  {:else if view === 'contestants' || view === 'parties'}{#key view}<ContestantsView {go} kind={view === 'parties' ? 'parties' : 'candidates'} />{/key}
  {:else if view === 'contestant'}{#key id}<ContestantView {id} {go} />{/key}
  {:else if view === 'party'}{#key id}<PartyView {id} {go} />{/key}
  {:else if view === 'projects'}{#key bed.knobs.who}<ProjectsView {go} />{/key}
  {:else if view === 'account'}{#key `${id}${bed.knobs.who}`}<AccountView {id} {go} />{/key}
  {:else if view === 'customers'}<CustomersView {go} />
  {:else if view === 'service'}<ServiceView {go} />
  {:else if view === 'settings'}<SettingsView {go} />
  {:else if view === 'project'}<ProjectSettingsView {go} />
  {:else if view === 'try'}<TryView {go} />
  {:else if view === 'preview'}{#key `${bed.knobs.previewApp}${bed.knobs.previewBy}`}<AppView {go} />{/key}
  {:else}<AlliancesView {go} />{/if}
</main>

<AdminDialog bind:this={leaveDialog} title="Save your changes?">
  <p>This page has changes that have not been saved. If you leave without saving, they are lost.</p>
  {#snippet actions()}<div class="stacked">
    <Button variant="main" text="Save and leave" loading={saving} onclick={saveAndLeave} />
    <Button text="Leave without saving" color="warning" onclick={leave} />
    <Button text="Stay on the page" color="secondary" onclick={() => leaveDialog?.closeModal()} />
  </div>{/snippet}
</AdminDialog>
<ConfirmDialog bind:this={plainDialog} destructive title="Leave without saving?" confirmLabel="Leave without saving" onConfirm={leave}><p>Your changes have not been saved. If you leave, they are lost.</p></ConfirmDialog>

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
        <button class="btn btn-ghost" onclick={() => { bed.reset(); data.reset(); districts.reset(); setup.reset(); links.all = []; }}>Start over</button>
        <span role="status">{copied}</span>
        {#if copied.startsWith('Select')}<pre>{bed.summary}</pre>{/if}
        <p>The copy holds the options of every view. The questions, candidates and parties are invented, and nothing is saved anywhere.</p>
      </div>
    </div>
  </aside>
{/if}

<style>
  header { position: sticky; top: 0; z-index: 30; height: 56px; display: flex; align-items: center; justify-content: space-between; gap: 4px; padding: 0 8px; background: var(--color-base-100); border-bottom: 1px solid var(--color-base-300); }
  nav { display: flex; min-width: 0; overflow-x: auto; scrollbar-width: none; }
  nav button { white-space: nowrap; }
  header button { min-height: 44px; padding: 0 10px; font-size: 14px; cursor: pointer; border-radius: 8px; }
  nav button[aria-current] { color: var(--color-primary); font-weight: 700; text-decoration: underline; text-underline-offset: 6px; text-decoration-thickness: 2px; }
  .options { flex: none; display: flex; align-items: center; gap: 6px; background: var(--color-base-200); }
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
