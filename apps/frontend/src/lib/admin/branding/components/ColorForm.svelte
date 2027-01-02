<!--@component

# Colour form

The colours group of the branding editor: the six brand colours and the tint of the light scheme, a choice between a dark scheme derived from them and one set by hand, an Advanced section with an optional override per calculated colour, the contrast check and the Save button.

- The form's fields are mapped to a theme input by `themeInputFromFields`, the function that makes the Command's payload of them, and evaluated by app-shared `evaluateTheme` on every committed change, so the check shown is the check the save makes.
- While the dark scheme is derived, no dark field is rendered or sent, so a save removes a stored dark scheme. The values typed into the dark fields are kept while the form lives, so choosing to set them again restores them.
- The Advanced section is collapsed unless the stored theme has an override. Collapsed, its values are still sent.
- Save stays in the Tab order while blocked, described by the reason: the contrast summary while a pair fails or a field is in error, or `blockedReasonId`. Pressing it then moves focus to the first field in error, else to the reason.

### Properties

- `values`: the initial values, from `themeFormValues`. Read once.
- `hasStoredOverrides`: whether the stored theme has any override, which opens the Advanced section.
- `pending`: whether a submit is in progress.
- `version`: the settings row's version, sent as `expectedVersion`.
- `send`: how the form calls its Command.
- `blockedReasonId`: the id of the box saying why this group cannot be saved.
- `status`: the outcome of the latest save, shown above Save, as `FormActions` takes it. The caller announces it.
- Any valid attributes of a `<form>` element.

### Usage

```tsx
<ColorForm
  values={data.colors}
  hasStoredOverrides={data.hasStoredOverrides}
  pending={submitting === 'colors'}
  version={data.version}
  {send} />
```
-->

<script lang="ts">
  import { DERIVED_KEYS, evaluateTheme, THEME_INPUT_KEYS } from '@openvaa/app-shared';
  import { untrack } from 'svelte';
  import { FormActions } from '#lib/admin/components/formActions/index.ts';
  import { commandForm } from '#lib/commands/index.ts';
  import { Expander } from '#lib/components/expander/index.ts';
  import { Input, RadioGroup } from '#lib/components/input/index.ts';
  import { labelClass } from '#lib/components/input/shared.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import ContrastCheck from './ContrastCheck.svelte';
  import { textFieldsOf } from '../brandingSend';
  import { overrideFieldName, themeFieldName, themeInputFromFields } from '../themeForm';
  import type { ThemeInputKey, ThemeScheme } from '@openvaa/app-shared';
  import type { TranslationKey } from '#types/generated/translationKey.ts';
  import type { BrandingPayload } from '../brandingSend';
  import type { DarkMode, ThemeFieldError } from '../themeForm';
  import type { ColorFormProps } from './ColorForm.type';

  let { values, hasStoredOverrides, pending, version, send, blockedReasonId, status, ...restProps }: ColorFormProps =
    $props();

  const { t } = getAppContext();

  const uid = $props.id();
  const summaryId = `${uid}-contrast-summary`;

  const KEY_LABELS: Record<ThemeInputKey | 'tint', { label: TranslationKey; info: TranslationKey }> = {
    primary: { label: 'adminApp.branding.colors.keys.primary', info: 'adminApp.branding.colors.keys.primaryInfo' },
    secondary: {
      label: 'adminApp.branding.colors.keys.secondary',
      info: 'adminApp.branding.colors.keys.secondaryInfo'
    },
    accent: { label: 'adminApp.branding.colors.keys.accent', info: 'adminApp.branding.colors.keys.accentInfo' },
    neutral: { label: 'adminApp.branding.colors.keys.neutral', info: 'adminApp.branding.colors.keys.neutralInfo' },
    'base-100': {
      label: 'adminApp.branding.colors.keys.base100',
      info: 'adminApp.branding.colors.keys.base100Info'
    },
    warning: { label: 'adminApp.branding.colors.keys.warning', info: 'adminApp.branding.colors.keys.warningInfo' },
    tint: { label: 'adminApp.branding.colors.keys.tint', info: 'adminApp.branding.colors.keys.tintInfo' }
  };

  const FIELD_ERRORS: Record<ThemeFieldError, TranslationKey> = {
    required: 'adminApp.branding.colors.errors.required',
    invalidColor: 'components.input.error.invalidColor'
  };

  ////////////////////////////////////////////////////////////////////
  // Field state
  ////////////////////////////////////////////////////////////////////

  // The form owns its fields from here on; a new `values` is a new form.
  const initial = untrack(() => values);
  let fieldValues: Record<string, string> = $state(
    Object.fromEntries(Object.entries(initial).filter(([name]) => name !== 'darkMode'))
  );
  let darkMode: DarkMode = $state(initial.darkMode);
  /** The errors the inputs set themselves when they refuse an entry, by field name. */
  let refusals: Record<string, string | undefined> = $state({});
  let advancedOpen = $state(untrack(() => hasStoredOverrides));

  const schemes = $derived<Array<ThemeScheme>>(darkMode === 'custom' ? ['light', 'dark'] : ['light']);

  /** The names of every field the form sends in its current mode, in the order they are shown. */
  const shownNames = $derived(
    schemes.flatMap((scheme) => [
      ...THEME_INPUT_KEYS.map((key) => themeFieldName(scheme, key)),
      themeFieldName(scheme, 'tint'),
      ...DERIVED_KEYS.map((key) => overrideFieldName(scheme, key))
    ])
  );

  /** The fields as the form sends them. */
  const sentFields = $derived({
    ...Object.fromEntries(shownNames.map((name) => [name, fieldValues[name] ?? ''])),
    darkMode
  });

  const saved = untrack(() => JSON.stringify(sentFields));
  const result = $derived(themeInputFromFields(sentFields));
  const refusedNames = $derived(shownNames.filter((name) => refusals[name]));
  const evaluation = $derived(
    result.type === 'ok' && refusedNames.length === 0 ? evaluateTheme(result.input) : undefined
  );

  const dirty = $derived(refusedNames.length > 0 || JSON.stringify(sentFields) !== saved);

  /** The fields in error, in the order they are shown. */
  const namesInError = $derived(
    shownNames.filter((name) => refusals[name] || (result.type === 'invalid' && result.fields[name]))
  );

  function errorOf(name: string): string | undefined {
    if (refusals[name]) return refusals[name];
    const reason = result.type === 'invalid' ? result.fields[name] : undefined;
    return reason ? t(FIELD_ERRORS[reason]) : undefined;
  }

  ////////////////////////////////////////////////////////////////////
  // Save
  ////////////////////////////////////////////////////////////////////

  const blocked = $derived(!!blockedReasonId || !evaluation || evaluation.failures.length > 0);
  const reasonId = $derived(blockedReasonId ?? summaryId);
  // While blocked by the summary, `Button` already names it first.
  const saveDescribedBy = $derived(blocked && reasonId === summaryId ? undefined : summaryId);

  function fieldId(name: string): string {
    return `${uid}-${name.replaceAll('.', '-')}`;
  }

  /** Collapsing the Advanced section drops an entry its inputs refused: the committed values are sent unseen. */
  function collapseAdvanced(): void {
    advancedOpen = false;
    for (const name of Object.keys(refusals)) if (name.includes('.overrides.')) refusals[name] = undefined;
  }

  function payloadOf(fields: FormData): BrandingPayload<'saveColors'> | undefined {
    const theme = themeInputFromFields(textFieldsOf(fields));
    return theme.type === 'ok' ? { theme: theme.input, expectedVersion: version } : undefined;
  }

  function handleBlockedSave(): void {
    const target = blockedReasonId
      ? document.getElementById(blockedReasonId)
      : namesInError.length > 0
        ? document.getElementById(fieldId(namesInError[0]))
        : document.getElementById(summaryId);
    target?.focus();
  }
</script>

{#snippet colorInput(name: string, label: string, info: string | undefined, required: boolean, wide = false)}
  <Input
    type="color"
    id={fieldId(name)}
    {name}
    {label}
    {info}
    {required}
    containerProps={wide ? { class: 'sm:col-span-2' } : undefined}
    bind:value={() => fieldValues[name] || undefined, (value) => (fieldValues[name] = value ?? '')}
    bind:error={() => errorOf(name), (error) => (refusals[name] = error)} />
{/snippet}

{#snippet schemeInputs(scheme: ThemeScheme)}
  <div class="gap-lg grid sm:grid-cols-2">
    {#each THEME_INPUT_KEYS as key (key)}
      {@render colorInput(themeFieldName(scheme, key), t(KEY_LABELS[key].label), t(KEY_LABELS[key].info), true)}
    {/each}
    {@render colorInput(themeFieldName(scheme, 'tint'), t(KEY_LABELS.tint.label), t(KEY_LABELS.tint.info), false, true)}
  </div>
{/snippet}

{#snippet darkOption(mode: DarkMode)}
  {#if mode === 'custom'}
    <div class="mt-lg">{@render schemeInputs('dark')}</div>
  {:else}
    <p class="text-secondary mt-sm text-sm">{t('adminApp.branding.colors.dark.derivedNote')}</p>
  {/if}
{/snippet}

<form
  method="POST"
  data-save
  use:commandForm={send('saveColors', payloadOf)}
  {...concatClass(restProps, 'gap-lg flex flex-col')}
  aria-busy={pending || undefined}>
  <fieldset class="gap-lg flex min-w-0 flex-col">
    <legend class={labelClass}>{t('adminApp.branding.colors.light.legend')}</legend>
    {@render schemeInputs('light')}
  </fieldset>

  <RadioGroup
    bind:selected={darkMode}
    legend={t('adminApp.branding.colors.dark.legend')}
    name="darkMode"
    options={[
      { value: 'derived', label: t('adminApp.branding.colors.dark.derived') },
      { value: 'custom', label: t('adminApp.branding.colors.dark.custom') }
    ]}
    option={darkOption} />

  <Expander
    title={t('adminApp.branding.colors.advanced.title')}
    defaultExpanded={advancedOpen}
    onExpand={() => (advancedOpen = true)}
    onCollapse={collapseAdvanced}>
    <div class="gap-lg flex flex-col">
      <p class="text-sm">{t('adminApp.branding.colors.advanced.info')}</p>
      {#each schemes as scheme (scheme)}
        <fieldset class="gap-sm flex min-w-0 flex-col">
          <legend class={labelClass}>
            {t(
              scheme === 'light' ? 'adminApp.branding.colors.advanced.light' : 'adminApp.branding.colors.advanced.dark'
            )}
          </legend>
          {#each DERIVED_KEYS as key (key)}
            {@render colorInput(overrideFieldName(scheme, key), key, undefined, false)}
          {/each}
        </fieldset>
      {/each}
    </div>
  </Expander>
  {#if !advancedOpen}
    {#each schemes as scheme (scheme)}
      {#each DERIVED_KEYS as key (key)}
        {@const name = overrideFieldName(scheme, key)}
        {#if fieldValues[name]}
          <input type="hidden" {name} value={fieldValues[name]} />
        {/if}
      {/each}
    {/each}
  {/if}

  <ContrastCheck {evaluation} {summaryId} />

  <FormActions
    submitLabel={t('adminApp.branding.colors.save')}
    {dirty}
    guardsLeave={false}
    {pending}
    submitDisabled={blocked}
    submitDisabledReasonId={reasonId}
    submitDescribedBy={saveDescribedBy}
    onDisabledPress={handleBlockedSave}
    {status}
    statusLive={false}
    statusTestId="branding-colors-save-status" />
</form>
