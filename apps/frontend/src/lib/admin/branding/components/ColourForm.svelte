<!--@component

# Colour form

The colours group of the branding editor: the six brand colours and the tint of the light scheme, a choice between a dark scheme derived from them and one set by hand, an Advanced section with an optional override per calculated colour, the contrast check and the Save button.

- The form's fields are mapped to a theme input by `themeInputFromFields`, the function the form action uses on the posted fields, and evaluated by app-shared `evaluateTheme` on every committed change, so the check shown is the check the save makes.
- While the dark scheme is derived, no dark field is rendered or posted, so a save removes a stored dark scheme. The values typed into the dark fields are kept while the form lives, so choosing to set them again restores them.
- The Advanced section is collapsed unless the stored theme has an override. Collapsed, its values are still posted.
- Save stays in the Tab order while blocked, described by the reason: the contrast summary while a pair fails or a field is in error, or `blockedReasonId`. Pressing it then moves focus to the first field in error, else to the reason.
- The caller owns the submission: pass `method`, `action` and the `enhance` action with the other attributes of the `<form>`.

### Properties

- `values`: the initial values, from `themeFormValues`. Read once.
- `hasStoredOverrides`: whether the stored theme has any override, which opens the Advanced section.
- `pending`: whether a submit is in progress.
- `version`: the settings row's version, posted as `expectedVersion`.
- `blockedReasonId`: the id of the box saying why this group cannot be saved.
- `onBackgrounds`: called with the light and dark `base-100` the current colours resolve to, e.g. for previews on them.
- Any valid attributes of a `<form>` element.

### Usage

```tsx
<ColourForm
  values={data.colours}
  hasStoredOverrides={data.hasStoredOverrides}
  pending={submitting === 'colours'}
  version={data.version}
  method="POST"
  action="?/saveColours"
  {@attach (form) => enhance(form, submit).destroy} />
```
-->

<script lang="ts">
  import { DERIVED_KEYS, evaluateTheme, THEME_INPUT_KEYS } from '@openvaa/app-shared';
  import { untrack } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { Expander } from '#lib/components/expander/index.ts';
  import { Input, RadioGroup } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import ContrastCheck from './ContrastCheck.svelte';
  import { overrideFieldName, themeFieldName, themeInputFromFields } from '../themeForm';
  import type { ThemeInputKey, ThemeScheme } from '@openvaa/app-shared';
  import type { TranslationKey } from '#types/generated/translationKey.ts';
  import type { DarkMode, ThemeFieldError } from '../themeForm';
  import type { ColourFormProps } from './ColourForm.type';

  let { values, hasStoredOverrides, pending, version, blockedReasonId, onBackgrounds, ...restProps }: ColourFormProps =
    $props();

  const { t } = getAppContext();

  const uid = $props.id();
  const summaryId = `${uid}-contrast-summary`;

  const KEY_LABELS: Record<ThemeInputKey | 'tint', { label: TranslationKey; info: TranslationKey }> = {
    primary: { label: 'adminApp.branding.colours.keys.primary', info: 'adminApp.branding.colours.keys.primaryInfo' },
    secondary: {
      label: 'adminApp.branding.colours.keys.secondary',
      info: 'adminApp.branding.colours.keys.secondaryInfo'
    },
    accent: { label: 'adminApp.branding.colours.keys.accent', info: 'adminApp.branding.colours.keys.accentInfo' },
    neutral: { label: 'adminApp.branding.colours.keys.neutral', info: 'adminApp.branding.colours.keys.neutralInfo' },
    'base-100': {
      label: 'adminApp.branding.colours.keys.base100',
      info: 'adminApp.branding.colours.keys.base100Info'
    },
    warning: { label: 'adminApp.branding.colours.keys.warning', info: 'adminApp.branding.colours.keys.warningInfo' },
    tint: { label: 'adminApp.branding.colours.keys.tint', info: 'adminApp.branding.colours.keys.tintInfo' }
  };

  const FIELD_ERRORS: Record<ThemeFieldError, TranslationKey> = {
    required: 'adminApp.branding.colours.errors.required',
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

  /** The names of every field the form posts in its current mode, in the order they are shown. */
  const shownNames = $derived(
    schemes.flatMap((scheme) => [
      ...THEME_INPUT_KEYS.map((key) => themeFieldName(scheme, key)),
      themeFieldName(scheme, 'tint'),
      ...DERIVED_KEYS.map((key) => overrideFieldName(scheme, key))
    ])
  );

  /** The fields as the form action reads them from the posted form. */
  const postedFields = $derived({
    ...Object.fromEntries(shownNames.map((name) => [name, fieldValues[name] ?? ''])),
    darkMode
  });

  const result = $derived(themeInputFromFields(postedFields));
  const refusedNames = $derived(shownNames.filter((name) => refusals[name]));
  const evaluation = $derived(
    result.type === 'ok' && refusedNames.length === 0 ? evaluateTheme(result.input) : undefined
  );

  $effect(() => {
    const theme = evaluation?.theme;
    if (theme) onBackgrounds?.({ light: theme.light['base-100'], dark: theme.dark['base-100'] });
  });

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

  /** Collapsing the Advanced section drops an entry its inputs refused: the committed values are posted unseen. */
  function collapseAdvanced(): void {
    advancedOpen = false;
    for (const name of Object.keys(refusals)) if (name.includes('.overrides.')) refusals[name] = undefined;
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

{#snippet colourInput(name: string, label: string, info: string | undefined, required: boolean, wide = false)}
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
  <div class="grid gap-16 sm:grid-cols-2">
    {#each THEME_INPUT_KEYS as key (key)}
      {@render colourInput(themeFieldName(scheme, key), t(KEY_LABELS[key].label), t(KEY_LABELS[key].info), true)}
    {/each}
    {@render colourInput(
      themeFieldName(scheme, 'tint'),
      t(KEY_LABELS.tint.label),
      t(KEY_LABELS.tint.info),
      false,
      true
    )}
  </div>
{/snippet}

{#snippet darkOption(mode: DarkMode)}
  {#if mode === 'custom'}
    <div class="mt-16">{@render schemeInputs('dark')}</div>
  {:else}
    <p class="text-secondary mt-sm text-sm">{t('adminApp.branding.colours.dark.derivedNote')}</p>
  {/if}
{/snippet}

<form {...concatClass(restProps, 'gap-lg flex flex-col')} aria-busy={pending || undefined}>
  <input type="hidden" name="expectedVersion" value={version ?? ''} />

  <fieldset class="flex min-w-0 flex-col gap-16">
    <legend class="mb-16 font-bold">{t('adminApp.branding.colours.light.legend')}</legend>
    {@render schemeInputs('light')}
  </fieldset>

  <RadioGroup
    bind:selected={darkMode}
    legend={t('adminApp.branding.colours.dark.legend')}
    name="darkMode"
    options={[
      { value: 'derived', label: t('adminApp.branding.colours.dark.derived') },
      { value: 'custom', label: t('adminApp.branding.colours.dark.custom') }
    ]}
    option={darkOption} />

  <Expander
    title={t('adminApp.branding.colours.advanced.title')}
    defaultExpanded={advancedOpen}
    onExpand={() => (advancedOpen = true)}
    onCollapse={collapseAdvanced}>
    <div class="gap-lg flex flex-col">
      <p class="text-sm">{t('adminApp.branding.colours.advanced.info')}</p>
      {#each schemes as scheme (scheme)}
        <fieldset class="gap-sm flex min-w-0 flex-col">
          <legend class="mb-sm font-bold">
            {t(
              scheme === 'light'
                ? 'adminApp.branding.colours.advanced.light'
                : 'adminApp.branding.colours.advanced.dark'
            )}
          </legend>
          {#each DERIVED_KEYS as key (key)}
            {@render colourInput(overrideFieldName(scheme, key), key, undefined, false)}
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

  <Button
    type="submit"
    variant="main"
    color="primary"
    icon={null}
    text={t('adminApp.branding.colours.save')}
    loading={pending}
    disabled={blocked}
    disabledReasonId={reasonId}
    onDisabledPress={handleBlockedSave}
    aria-describedby={saveDescribedBy} />
</form>
