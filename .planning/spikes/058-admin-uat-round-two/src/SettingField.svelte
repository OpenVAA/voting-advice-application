<!--@component One setting of the project: its `Input`, what contradicts there, and its default with a button that returns to it. -->
<script lang="ts">
  import { questionOf, servedTypesOf } from '#lib/admin/settings/settingsForm.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { bed, LOCALES } from './bed.svelte';
  import { choicesOf } from './choices';
  import { data } from './data.svelte';
  import { districts } from './districts.svelte';
  import LanguagesField from './LanguagesField.svelte';
  import MultilingualField from './MultilingualField.svelte';
  import { controlId, defaultText } from './projectSettings';
  import { t } from './stubs/t';
  import Toggle from './Toggle.svelte';
  import type { SettingField } from '#lib/admin/settings/settingsFields.ts';

  let { field, id, value, onChange, defaultLocale = $bindable(), choice, error, warning, onDefault }: {
    field: SettingField;
    id: string;
    value: unknown;
    onChange: (value: unknown) => void;
    /** Only for the languages. */
    defaultLocale?: string;
    /** The choice a search found here. */
    choice?: string;
    error?: string;
    warning?: string;
    /** Returns the setting to its default. Left out where it has it. */
    onDefault?: () => void;
  } = $props();

  const UNSET = 'unset';
  const WAYS = ['identity_provider', 'email', 'code'];
  type Registration = Record<string, { registrationModes: Array<string> }>;
  type Shown = { question: string; hideLabel?: true; format?: 'tag' };

  const label = $derived(t(field.label));
  const info = $derived(field.hint && t(field.hint));
  const options = $derived(Object.entries(field.options ?? {}).map(([id, key]) => ({ id, label: t(key) })));
  const shared = $derived({ id, label, info, error, onShadedBg: true });
  const own = $derived($state.snapshot(value));
  const questions = $derived(data.questions.map((q) => ({ id: q.id, label: q.name })));
  const nameOf = (q: string) => questions.find((o) => o.id === q)?.label ?? q;
  const items = $derived((field.type === 'cardContents' ? (own ?? []) : []) as Array<string | Shown>);
  const cardQuestions = $derived(items.filter((i): i is Shown => typeof i === 'object'));
  const registration = $derived((field.type === 'registration' ? (own ?? {}) : {}) as Registration);
  const served = $derived(servedTypesOf(registration as never) as Array<string>);

  /** Opening to voters says what happens to the test candidates. */
  const confirmOn = $derived(field.path.join('.') === 'open_for_voters' && data.tests.length ? { title: 'Open to voters?', body: `The ${data.testText} no longer show in the Voter App once it is open. Remove them under Try the apps whenever you like.`, action: 'Open to voters' } : undefined);

  const show = (question: string, change: Partial<Shown>) => onChange(items.map((i) => (typeof i === 'object' && i.question === question ? { ...i, ...change } : i)));
</script>

<div class="setting" data-setting={field.path.join('.')}>
  {#if field.type === 'boolean'}
    <Toggle {id} {label} hint={info} onShadedBg {confirmOn} bind:checked={() => value === true, onChange} />
  {:else if field.type === 'number'}
    <Input type="number" {...shared} min={field.min} step="1" bind:value={() => own as number, (n) => onChange(n ?? null)} />
  {:else if field.type === 'choice' || field.type === 'autoBoolean'}
    <Input type="select" {...shared} options={[...(field.unset ? [{ id: UNSET, label: t(field.unset) }] : []), ...options]} bind:value={() => (own == null ? (field.unset ? UNSET : undefined) : String(own)), (v) => onChange(v == null || v === UNSET ? null : field.type === 'autoBoolean' ? v === 'true' : v)} />
  {:else if field.type === 'election' || field.type === 'constituencyGroup'}
    <Input type="select" {...shared} options={[{ id: UNSET, label: 'No choice' }, ...choicesOf(field.type === 'election' ? bed.elections : districts.bands.map((g) => g.name))]} bind:value={() => (own as string) ?? UNSET, (v) => onChange(v == null || v === UNSET ? null : v)} />
  {:else if field.type === 'locales'}
    <LanguagesField {id} {info} {error} onShadedBg bind:locales={() => own as Array<string>, onChange} bind:defaultLocale={() => defaultLocale ?? '', (v) => (defaultLocale = v)} />
  {:else if field.type === 'choiceList'}
    <Input type="select-multiple" {...shared} {options} bind:value={() => (own ?? []) as Array<string>, (v) => onChange(v ?? [])} />
  {:else if field.type === 'localized'}
    <MultilingualField {id} {label} hint={info} {error} multiline={field.multiline} bind:value={() => (own ?? {}) as Record<string, string>, (v) => onChange(Object.values(v).some(Boolean) ? v : null)} />
  {:else if field.type === 'cardContents'}
    <Input type="select-multiple" {...shared} info="Answers to questions can be shown too. Write a word of the question to find it." options={[...options, ...questions]} bind:value={() => items.map((i) => questionOf(i as never) ?? String(i)), (v) => onChange((v ?? []).map((c) => (field.options?.[c] ? c : (cardQuestions.find((i) => i.question === c) ?? { question: c }))))} />
    {#each cardQuestions as q (q.question)}
      <fieldset class="setting-part"><legend>{nameOf(q.question)}</legend>
        <Toggle id="{id}-{q.question}-label" label={t('adminApp.settings.card.showLabel')} bind:checked={() => !q.hideLabel, (on) => show(q.question, { hideLabel: on ? undefined : true })} />
        <Toggle id="{id}-{q.question}-tag" label={t('adminApp.settings.card.asTag')} bind:checked={() => q.format === 'tag', (on) => show(q.question, { format: on ? 'tag' : undefined })} />
      </fieldset>
    {/each}
  {:else if field.type === 'registration'}
    <Input type="select-multiple" {...shared} id={controlId(field)} options={['candidate', 'organization'].map((id) => ({ id, label: t(`adminApp.settings.registration.${id}`) }))} bind:value={() => served, (v) => onChange(Object.fromEntries((v ?? []).map((type) => [type, registration[type] ?? { registrationModes: [] }])))} />
    {#each served as type (type)}
      <Input type="select-multiple" id="{id}-{type}" label={t(`adminApp.settings.registration.${type}Modes`)} onShadedBg options={WAYS.map((id) => ({ id, label: t(`adminApp.settings.options.registration.${id}`) }))} bind:value={() => registration[type].registrationModes, (v) => onChange({ ...registration, [type]: { registrationModes: v ?? [] } })} />
    {/each}
  {:else}
    <Input type={field.type === 'email' || field.type === 'url' || field.type === 'date' ? field.type : 'text'} {...shared} validate={field.type === 'email' || field.type === 'url' ? false : undefined} required={field.required} maxlength={field.maxLength} commitOn="input" bind:value={() => (own ?? '') as string, (v) => onChange(v || null)} />
  {/if}
  {#if choice}<p class="setting-note">Has the choice “{choice}”.</p>{/if}
  {#if warning}<p class="setting-note warns"><Icon name="warning" size="sm" />{warning}</p>{/if}
  {#if onDefault}<p class="setting-note"><span>Default: {defaultText(field, nameOf)}</span> <button type="button" class="text-button" aria-label="Use the default of {label}" onclick={onDefault}>Use the default</button></p>{/if}
</div>
