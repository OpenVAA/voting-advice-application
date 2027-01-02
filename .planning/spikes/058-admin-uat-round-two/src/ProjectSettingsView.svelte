<!--@component The project's settings on one page with one save: its groups folded, and a search that leaves only the settings it finds, open under their groups. -->
<script lang="ts">
  import { tick } from 'svelte';
  import { slide } from 'svelte/transition';
  import { defaultOf, keyOf } from '#lib/admin/settings/settingsFields.ts';
  import { sameSetting } from '#lib/admin/settings/settingsForm.ts';
  import { settingWarnings } from '#lib/admin/settings/settingsAdvice.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { bed } from './bed.svelte';
  import { data } from './data.svelte';
  import { Form } from './guard.svelte';
  import Page from './Page.svelte';
  import { controlId, differs, findSettings, GROUPS, problemOf, SETTING_COUNT, settingId, storedValues } from './projectSettings';
  import SaveBar from './SaveBar.svelte';
  import SettingField from './SettingField.svelte';
  import { t } from './stubs/t';
  import type { Go, Problem } from './guard.svelte';
  import type { SettingField as Field } from '#lib/admin/settings/settingsFields.ts';
  import type { SettingValues } from '#lib/admin/settings/settingsForm.ts';

  let { go }: { go: Go } = $props();

  const FIELDS = GROUPS.flatMap((g) => g.fields);
  const form = new Form<SettingValues>(
    storedValues(),
    () => {},
    (d) => FIELDS.flatMap((f) => { const message = problemOf(f, d[keyOf(f)]); return message ? [{ fieldId: controlId(f), message }] : []; })
  );
  let search = $state('');
  /** The settings that had another value than the default when they were asked for, so that none goes away while it is edited. */
  let changed = $state.raw<ReadonlySet<string>>();
  let box: HTMLInputElement | undefined = $state();

  const filtering = $derived(!!search.trim() || !!changed);
  const found = $derived(findSettings(search, changed));
  const count = $derived(found.reduce((n, g) => n + g.fields.length, 0));
  const isChanged = (group: (typeof GROUPS)[number], f: Field) => differs(group, f, form.draft);
  const changedNow = $derived(GROUPS.flatMap((g) => g.fields.filter((f) => isChanged(g, f)).map(keyOf)));
  const warnings = $derived(
    new Map(
      settingWarnings($state.snapshot(form.draft) as SettingValues, { opinionQuestions: 12, nominated: { candidate: true, organization: true, alliance: true }, constituencyGroups: { ...Object.fromEntries([[String(form.draft['elections.startFromConstituencyGroup']), {}]]) }, elections: Object.fromEntries(bed.elections.map((e) => [e, {}])), questions: Object.fromEntries(data.questions.map((q) => [q.id, {}])) })
        .map((w) => [w.field, t(w.message, w.params)])
    )
  );
  const edited = $derived(FIELDS.filter((f) => !sameSetting(f, form.draft[keyOf(f)], form.stored[keyOf(f)]) || (f.type === 'locales' && form.changed('default_locale'))).map((f) => t(f.label)));

  /** The groups opened or closed by hand, until the search changes. */
  let turned = $state<Record<string, boolean>>({});
  const isOpen = (id: string) => turned[id] ?? (filtering || bed.knobs.settingGroups === 'open');

  const allOpen = $derived(found.every((g) => isOpen(g.group.id)));

  function clear() {
    search = '';
    changed = undefined;
    turned = {};
    box?.focus();
  }
  async function useDefault(f: Field) {
    form.draft[keyOf(f)] = structuredClone(defaultOf(f)) ?? null;
    await tick();
    document.getElementById(controlId(f))?.focus();
  }
  /** Brings a problem's setting into view, whatever the search left out. */
  async function open({ fieldId }: Problem) {
    const group = GROUPS.find((g) => g.fields.some((f) => controlId(f) === fieldId))!;
    if (!found.some((g) => g.fields.some(({ field }) => controlId(field) === fieldId))) [search, changed] = ['', undefined];
    turned[group.id] = true;
    await tick();
  }
</script>

<Page view="project" back={{ label: 'Home', run: () => go('home') }} title="Settings" intro="How this project and its apps work. What you leave alone follows the defaults.">
  <div class="settings">
    <search class="settings-search">
      <label class="search vaa-control-edge"><Icon name="search" size="sm" /><input bind:this={box} type="search" placeholder="Search settings" aria-label="Search settings" bind:value={search} oninput={() => (turned = {})} onkeydown={(e) => { if (e.key === 'Escape' && filtering) { e.preventDefault(); clear(); } }} /></label>
      <div class="settings-found">
        <p role="status">{#if filtering}{count} of {SETTING_COUNT} settings{:else}{SETTING_COUNT} settings{/if}</p>
        {#if filtering}<button type="button" class="text-button" onclick={clear}>Show all</button>{/if}
        <button type="button" class="chip" aria-pressed={!!changed} title="Settings that have another value than the default" onclick={() => { changed = changed ? undefined : new Set(changedNow); turned = {}; }}>{#if changed}<Icon name="check" size="sm" />{/if}Changed ({changedNow.length})</button>
        {#if count}<button type="button" class="text-button fold-all" onclick={() => (turned = Object.fromEntries(found.map((g) => [g.group.id, !allOpen])))}>{allOpen ? 'Collapse all' : 'Expand all'}</button>{/if}
      </div>
    </search>
    {#if !count}
      <div class="settings-none"><p>No setting has {search.trim() ? `“${search.trim()}”` : 'been changed'}{search.trim() && changed ? ' among the changed ones' : ''}.</p><button type="button" class="text-button" onclick={clear}>Show all the settings</button></div>
    {/if}
    {#each found as { group, fields } (group.id)}
      {@const unfolded = isOpen(group.id)}
      {@const all = GROUPS.find((g) => g.id === group.id)!.fields}
      {@const warned = all.filter((f) => warnings.has(keyOf(f))).length}
      {@const own = all.filter((f) => isChanged(group, f)).length}
      <section class="stage" aria-labelledby="group-{group.id}">
        <h2><button id="group-{group.id}" aria-expanded={unfolded} aria-controls="group-{group.id}-body" onclick={() => (turned[group.id] = !unfolded)}>
          <span class="step-title">{t(group.title)}<span class="group-intro">{t(group.intro)}</span></span>
          {#if warned}<small class="group-warns"><Icon name="warning" size="sm" />{warned} to check</small>{/if}
          {#if own && !filtering}<small class="group-own">{own} changed</small>{/if}
          <Icon name={unfolded ? 'collapse' : 'expand'} />
        </button></h2>
        {#if unfolded}
          <div class="group-body" id="group-{group.id}-body" transition:slide={{ duration: filtering ? 0 : 180 }}>
            {#each fields as { field, choice } (keyOf(field))}
              {@const key = keyOf(field)}
              {#key form.version}
                <SettingField {field} {choice} id={settingId(key)} value={form.draft[key]} onChange={(v) => (form.draft[key] = v)} bind:defaultLocale={() => form.draft.default_locale as string, (v) => (form.draft.default_locale = v)} error={form.problems.find((p) => p.fieldId === controlId(field))?.message} warning={warnings.get(key)} onDefault={isChanged(group, field) ? () => useDefault(field) : undefined} />
              {/key}
            {/each}
          </div>
        {/if}
      </section>
    {/each}
  </div>
  {#snippet bar()}<SaveBar {form} {note} onProblem={open} />{/snippet}
</Page>

{#snippet note()}{#if edited.length}{edited.slice(0, 2).join(', ')}{edited.length > 2 ? ` and ${edited.length - 2} more` : ''}{/if}{/snippet}
