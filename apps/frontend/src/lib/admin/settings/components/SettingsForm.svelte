<!--@component

# Settings form

The form of one group of settings: an `EditorForm` with the control of every setting, filled with the value in effect.

- **Defaults:** a setting whose value is not the default shows the default and a button that returns to it.
- **Contradictions:** what the values contradict, in each other or in the project, is said at the setting that fixes it, as the values change. None of it keeps the form from being saved.
- **Effects:** a save that does more than change the setting, such as opening the project to voters, first says what it does and asks.
- **Two admins:** a save of a setting that somebody else has changed since says so, as `EditorForm` does.

### Properties

- `group`: the group.
- `data`: what the page's load answered.
- `form`: what the page's `save` action last answered.
- `cancelHref`: where Cancel goes.
-->

<script lang="ts">
  import { REGISTRATION_MODES, staticSettings } from '@openvaa/app-shared';
  import { tick, untrack } from 'svelte';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { EditorForm } from '#lib/admin/components/editorForm/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { localeName, localeNames, projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import SettingControl from './SettingControl.svelte';
  import { settingControlId, settingId } from './settingControlId';
  import { settingEffects, settingWarnings } from '../settingsAdvice';
  import { defaultOf, keyOf } from '../settingsFields';
  import { initialValues, questionOf, sameSetting, servedTypesOf, valuesByKey } from '../settingsForm';
  import type { LocalizedString } from '@openvaa/app-shared';
  import type { ErrorSummaryItem } from '#lib/admin/components/errorSummary/index.ts';
  import type { PickerOption } from '#lib/admin/components/picker/index.ts';
  import type { SettingField } from '../settingsFields';
  import type { CardContentsValue, RegistrationValue, SettingValues, StoredMember } from '../settingsForm';
  import type { SettingChoices } from './SettingControl.type';
  import type { SettingsFormProps } from './SettingsForm.type';

  let { group, data, form, cancelHref }: SettingsFormProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const LOCALE_CODES = projectLocales();
  const POOL = staticSettings.supportedLocales.map(({ code }) => code);

  /** The values the form is mounted with. The page mounts it again for every new version of the settings. */
  const initial = untrack(() =>
    initialValues(group, valuesByKey(JSON.parse(data.version) as Array<StoredMember>), POOL)
  );
  let values = $state.raw<SettingValues>({ ...initial });
  /** How many times each setting was returned to its default, which mounts a control that keeps its own text again. */
  let returned = $state<Record<string, number>>({});

  let editor = $state<EditorForm | undefined>();
  let effectsDialog = $state<ConfirmDialog | undefined>();

  const conflict = $derived(form?.type === 'changed' && form.version !== data.version ? form.version : undefined);
  const effects = $derived(settingEffects(group, initial, values));
  const warnings = $derived(group.store === 'app' ? settingWarnings({ ...data.values, ...values }, data.facts) : []);

  const choices = $derived<SettingChoices>({
    locales: languages(LOCALE_CODES),
    pool: languages(POOL),
    offered: (values.locales ?? []) as Array<string>,
    constituencyGroups: rowOptions(data.facts.constituencyGroups),
    elections: rowOptions(data.facts.elections),
    questions: rowOptions(data.facts.questions)
  });

  const summaryItems = $derived(
    group.fields.flatMap((field): Array<ErrorSummaryItem> => {
      const message = errorOn(field);
      return message ? [{ fieldId: settingControlId(field, LOCALE_CODES[0]), message }] : [];
    })
  );

  function languages(codes: ReadonlyArray<string>): Array<{ code: string; name: string }> {
    const names = localeNames(codes, ctx.locale);
    return codes.map((code) => ({ code, name: names[code] }));
  }

  function rowOptions(rows: Readonly<Record<string, LocalizedString | null>>): Array<PickerOption> {
    const collator = new Intl.Collator(ctx.locale, { numeric: true });
    return Object.entries(rows)
      .map(([value, name]) => ({ value, label: translate(name, ctx.locale) || value }))
      .sort((a, b) => collator.compare(a.label, b.label));
  }

  function errorOn(field: SettingField): string | undefined {
    const code = form?.type === 'invalid' ? form.errors.find((error) => error.field === keyOf(field))?.code : undefined;
    switch (code) {
      case undefined:
        return undefined;
      case 'missing':
        return field.kind === 'localized'
          ? t('adminApp.collections.errors.missingLanguage', { language: localeName(LOCALE_CODES[0], ctx.locale) })
          : t('adminApp.collections.errors.missing');
      case 'tooLong':
        return t('adminApp.collections.errors.tooLong', { max: field.maxLength ?? 200 });
      case 'tooSmall':
        return t('adminApp.settings.errors.tooSmall', { min: field.min ?? 0 });
      case 'unknown':
        return t('adminApp.collections.errors.unknownReference');
      case 'misfit':
        return t(
          keyOf(field) === 'default_locale'
            ? 'adminApp.settings.errors.defaultLocale'
            : 'adminApp.settings.errors.surveyLink'
        );
      case 'invalid':
        switch (field.kind) {
          case 'url':
          case 'email':
          case 'senderName':
          case 'number':
            return t(`adminApp.settings.errors.${field.kind}`);
          default:
            return t('adminApp.collections.errors.invalid');
        }
    }
  }

  /** What is said against a setting's value: that the app does not take the stored one, while it is unchanged, or what it contradicts. */
  function warningOn(field: SettingField): string {
    const key = keyOf(field);
    if (data.unusable.includes(key) && sameSetting(field, values[key], initial[key]))
      return t('adminApp.settings.warnings.unusable');
    const warning = warnings.find((entry) => entry.field === key);
    return warning ? t(warning.message, warning.params) : '';
  }

  /** Whether a setting has another value than its default. */
  function differs(field: SettingField): boolean {
    return group.store === 'app' && !sameSetting(field, values[keyOf(field)], defaultOf(field) ?? null);
  }

  /** A setting's default in words. */
  function defaultText(field: SettingField): string {
    function word(option: string): string {
      return field.options?.[option] ? t(field.options[option]) : option;
    }

    const value = defaultOf(field);
    const none = t('adminApp.collections.editor.none');
    switch (field.kind) {
      case 'boolean':
        return t(value === true ? 'adminApp.collections.editor.yes' : 'adminApp.collections.editor.no');
      case 'choice':
      case 'autoBoolean':
        return value ? word(String(value)) : field.unset ? t(field.unset) : none;
      case 'list':
        return ((value ?? []) as Array<string>).map(word).join(', ') || none;
      case 'cardContents':
        return (
          ((value ?? []) as CardContentsValue).map((item) => word(questionOf(item) ?? String(item))).join(', ') || none
        );
      case 'registration':
        return servedTypesOf(value as RegistrationValue)
          .map((type) => {
            const modes = (value as RegistrationValue)[type]!.registrationModes;
            const words = REGISTRATION_MODES.filter((mode) => modes.includes(mode)).map((mode) =>
              t(`adminApp.settings.options.registration.${mode}`)
            );
            return `${t(`adminApp.settings.registration.${type}`)}: ${words.join(', ') || t('adminApp.settings.registration.noModes')}`;
          })
          .join('. ');
      default:
        return value === undefined ? none : String(value);
    }
  }

  function setValue(key: string, value: unknown): void {
    values = { ...values, [key]: value };
    void editor?.refresh();
  }

  async function useDefault(field: SettingField): Promise<void> {
    const key = keyOf(field);
    setValue(key, defaultOf(field) ?? null);
    returned[key] = (returned[key] ?? 0) + 1;
    await tick();
    document.getElementById(settingControlId(field, LOCALE_CODES[0]))?.focus();
  }

  function checkEffects({ confirmed }: { confirmed: boolean }): 'ask' | undefined {
    if (confirmed || effects.length === 0) return undefined;
    effectsDialog?.openModal();
    return 'ask';
  }
</script>

<!-- bind: keep — editor is a $state single ref; compared again when a control changes, and submitted once the effects are agreed to -->
<EditorForm
  bind:this={editor}
  testIdPrefix="admin-settings"
  submitLabel={t(conflict ? 'adminApp.collections.editor.saveAgain' : 'adminApp.collections.editor.save')}
  {cancelHref}
  check={checkEffects}
  version={conflict ?? data.version}
  conflict={conflict !== undefined}
  saved={form?.type === 'saved'}
  errors={summaryItems}
  refusal={form?.type === 'error' ? t('adminApp.collections.editor.writeFailed') : undefined}
  reply={form}
  status={form?.type === 'saved' ? { message: t('adminApp.collections.editor.saved'), key: form } : undefined}>
  <input type="hidden" name="values" value={JSON.stringify(values)} />
  <div class="gap-xl flex flex-col">
    {#each group.fields as field (keyOf(field))}
      {@const key = keyOf(field)}
      <div class="gap-sm flex flex-col">
        {#key returned[key]}
          <SettingControl
            {field}
            value={values[key]}
            onChange={(value) => setValue(key, value)}
            id={settingId(key)}
            error={errorOn(field)}
            {choices} />
        {/key}
        <StatusBanner tone="warning" message={warningOn(field)} data-testid="admin-setting-{key}-warning" />
        {#if differs(field)}
          <div class="gap-md flex flex-wrap items-baseline">
            <p class="small-info" id="{settingId(key)}-default" data-testid="admin-setting-{key}-default">
              {t('adminApp.settings.default', { value: defaultText(field) })}
            </p>
            <Button
              type="button"
              class="w-auto"
              text={t('adminApp.settings.useDefault')}
              aria-label={t('adminApp.settings.useDefaultOf', { setting: t(field.label) })}
              onclick={() => useDefault(field)}
              data-testid="admin-setting-{key}-reset" />
          </div>
        {/if}
      </div>
    {/each}
  </div>
</EditorForm>

<!-- bind: keep — effectsDialog is a $state single ref; opened by the check of a save -->
<ConfirmDialog
  bind:this={effectsDialog}
  title={t('adminApp.settings.effects.title')}
  confirmLabel={t('adminApp.collections.editor.save')}
  onConfirm={() => editor?.submitConfirmed()}
  confirmTestId="admin-settings-effects-confirm">
  <ul class="ps-lg gap-sm flex list-disc flex-col" data-testid="admin-settings-effects">
    {#each effects as { message, locale } (`${message}${locale}`)}
      <li>{t(message, { language: locale ? localeName(locale, ctx.locale) : '' })}</li>
    {/each}
  </ul>
</ConfirmDialog>
