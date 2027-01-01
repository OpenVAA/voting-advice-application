<!--@component

# Settings form

The form of every group of settings the user may edit, with one save: an `EditorForm` with the groups folded, each holding the control of its settings, filled with the value in effect.

- **Search:** a text leaves the settings that have each of its words at the start of a word of their name, hint, group or choices, open under their group. "Changed" leaves those that had another value than the default when it was pressed. An edit stays when the search hides its setting.
- **Folding:** a group is opened and folded from its heading, and all shown ones together. A group with an error of the last save is open, and so is the group the address names, by `?group=` or by the id of a setting after `#`.
- **Defaults:** a setting whose value is not the default shows the default and a button that returns to it.
- **Contradictions:** what the values contradict, in each other or in the project, is said at the setting that fixes it, as the values change, and counted on its group's heading. None of it keeps the form from being saved.
- **Effects:** a save that does more than change the setting, such as opening the project to voters, first says what it does and asks.
- **Two admins:** a save of a group that somebody else has changed since says so, as `EditorForm` does. Only what the admin edited is sent, of the groups edited, so saving again leaves the other settings, and the other languages of a text, as they are now.

### Properties

- `data`: what the page's load answered.
- `form`: what the last save answered.
- `cancelHref`: where Cancel goes.
- `search`, `turned`: the text searched for and the groups opened or folded by hand, bindable, so that the page keeps them when it mounts the form again after a save.
-->

<script lang="ts">
  import { FEATURE_KEYWORDS, REGISTRATION_MODES, supportedLocaleCodes } from '@openvaa/app-shared';
  import { onMount, tick, untrack } from 'svelte';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { EditorForm } from '#lib/admin/components/editorForm/index.ts';
  import { sortedOptions } from '#lib/admin/components/picker/index.ts';
  import { PlanNotice } from '#lib/admin/components/planNotice/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { localeName, namedLocales, projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { idRefs } from '#lib/utils/components.ts';
  import SettingControl from './SettingControl.svelte';
  import { settingControlId, settingId } from './settingControlId';
  import { settingEffects, settingWarnings } from '../settingsAdvice';
  import { defaultOf, featuresOfGroup, groupOf, keyOf } from '../settingsFields';
  import { editedValues, initialValues, questionOf, sameSetting, servedTypesOf, valuesByKey } from '../settingsForm';
  import { findSettings, settingsIndex } from '../settingsSearch';
  import type { LocalizedString } from '@openvaa/app-shared';
  import type { ErrorSummaryItem } from '#lib/admin/components/errorSummary/index.ts';
  import type { PickerOption } from '#lib/admin/components/picker/index.ts';
  import type { AdminCommands } from '#lib/commands/admin/adminCommands.type.ts';
  import type { SettingField, SettingsGroup } from '../settingsFields';
  import type { CardContentsValue, RegistrationValue, SettingValues, StoredMember } from '../settingsForm';
  import type { SettingChoices } from './SettingControl.type';
  import type { SettingsFormProps } from './SettingsForm.type';

  type SavedGroups = Parameters<AdminCommands['saveSettingsGroups']>[0]['groups'];

  let { data, form, cancelHref, search = $bindable(''), turned = $bindable({}) }: SettingsFormProps = $props();

  // `t`, `commands` and `track` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, commands, track } = ctx;

  const LOCALE_CODES = projectLocales();
  const POOL = supportedLocaleCodes();

  /** The groups shown, with what the load read of each. The page mounts the form again for every new version of the settings. */
  const groups = untrack(() => data.groups.map(({ id, unusable }) => ({ group: groupOf(id)!, unusable })));
  const fields = groups.flatMap(({ group }) => group.fields);
  const unusable = new Set(groups.flatMap((entry) => entry.unusable));
  const index = settingsIndex(
    groups.map(({ group }) => group),
    t
  );

  /** The version of every group, as JSON by group, which a save carries back. */
  const version = untrack(() =>
    JSON.stringify(Object.fromEntries(data.groups.map(({ id, version }) => [id, version])))
  );
  /** The values the form is mounted with. */
  const initial = valuesOf(version);
  let values = $state.raw<SettingValues>({ ...initial });
  /** How many times each setting was returned to its default, which mounts a control that keeps its own text again. */
  let returned = $state<Record<string, number>>({});

  let editor = $state<EditorForm | undefined>();
  let effectsDialog = $state<ConfirmDialog | undefined>();

  /** The settings that had another value than the default when "Changed" was pressed, so that none goes away while it is edited. */
  let changedOnly = $state.raw<ReadonlySet<string> | undefined>();

  const conflict = $derived(
    form?.type === 'changed' && 'versions' in form
      ? JSON.stringify({ ...(JSON.parse(version) as Record<string, string>), ...form.versions })
      : undefined
  );
  /** What a save sends of each group: only what the admin edited, so that it leaves the settings that somebody else changed. */
  const edited = $derived(
    Object.fromEntries(
      groups
        .map(({ group }) => [group.id, editedValues(group, initial, values, LOCALE_CODES)] as const)
        .filter(([, changes]) => Object.keys(changes).length > 0)
    )
  );
  const editedNames = $derived(
    fields
      .filter((field) => Object.values(edited).some((changes) => keyOf(field) in changes))
      .map(({ label }) => t(label))
  );
  /** What a save leads to, told from the newest values known. */
  const effects = $derived.by(() => {
    const current = conflict === undefined ? initial : valuesOf(conflict);
    const closedBy = data.account?.status === 'suspended' ? 'suspension' : data.timeOver.voters ? 'time' : undefined;
    return groups.flatMap(({ group }) =>
      settingEffects(group, current, { ...current, ...(edited[group.id] ?? {}) }, closedBy)
    );
  });
  const warnings = $derived(settingWarnings({ ...data.values, ...values }, data.facts));

  const filtering = $derived(!!search.trim() || !!changedOnly);
  const found = $derived(findSettings(index, search, changedOnly));
  const foundCount = $derived(found.reduce((count, { fields }) => count + fields.length, 0));
  const failed = $derived(new Set(form?.type === 'invalid' ? form.errors.map(({ field }) => field) : []));
  const allOpen = $derived(found.every(({ group }) => isOpen(group)));

  const choices = $derived<SettingChoices>({
    locales: namedLocales(LOCALE_CODES, ctx.locale),
    pool: namedLocales(POOL, ctx.locale),
    offered: (values.locales ?? []) as Array<string>,
    constituencyGroups: rowOptions(data.facts.constituencyGroups),
    elections: rowOptions(data.facts.elections),
    questions: rowOptions(data.facts.questions)
  });

  const summaryItems = $derived(
    fields.flatMap((field): Array<ErrorSummaryItem> => {
      const message = errorOn(field);
      return message ? [{ fieldId: settingControlId(field, LOCALE_CODES[0]), message }] : [];
    })
  );

  const refusal = $derived.by(() => {
    switch (form?.type) {
      case 'contestant-limit':
        return t('adminApp.settings.errors.contestantLimit');
      case 'error':
        return t('adminApp.collections.editor.writeFailed');
    }
  });

  onMount(() => {
    const named = new URLSearchParams(location.search).get('group');
    const anchor = decodeURIComponent(location.hash.slice(1));
    const group =
      groups.find(({ group }) => group.id === named)?.group ??
      (anchor
        ? groups.find(({ group }) => group.fields.some((field) => anchor.startsWith(settingId(keyOf(field)))))?.group
        : undefined);
    if (!group) return;
    turned[group.id] = true;
    void tick().then(() => document.getElementById(anchor || headingId(group))?.scrollIntoView());
  });

  /** The values in effect of the groups' stored members, as JSON by group. */
  function valuesOf(versions: string): SettingValues {
    const members = JSON.parse(versions) as Record<string, string>;
    return Object.assign(
      {},
      ...groups.map(({ group }) =>
        initialValues(group, valuesByKey(JSON.parse(members[group.id]) as Array<StoredMember>), POOL)
      )
    );
  }

  function headingId({ id }: SettingsGroup): string {
    return `settings-group-${id}`;
  }

  /** Whether a group shows its settings: as it was turned by hand, and always while it holds an error or a search is made. */
  function isOpen(group: SettingsGroup): boolean {
    if (group.fields.some((field) => failed.has(keyOf(field)))) return true;
    return turned[group.id] ?? filtering;
  }

  function showAll(): void {
    search = '';
    changedOnly = undefined;
    turned = {};
  }

  function toggleChanged(): void {
    changedOnly = changedOnly
      ? undefined
      : new Set(groups.flatMap(({ group }) => group.fields.filter((field) => differs(group, field)).map(keyOf)));
    turned = {};
  }

  /** An extra feature's name; one that this version of the app does not know, by its keyword. */
  function featureName(feature: string): string {
    const known = FEATURE_KEYWORDS.find((keyword) => keyword === feature);
    return known ? t(`adminApp.settings.account.feature.${known}`) : feature;
  }

  function rowOptions(rows: Readonly<Record<string, LocalizedString | null>>): Array<PickerOption> {
    const options = Object.entries(rows).map(([value, name]) => ({
      value,
      label: translate(name, ctx.locale) || value
    }));
    return sortedOptions(options, ctx.locale);
  }

  function errorOn(field: SettingField): string | undefined {
    const code = form?.type === 'invalid' ? form.errors.find((error) => error.field === keyOf(field))?.code : undefined;
    switch (code) {
      case undefined:
        return undefined;
      case 'missing':
        return field.type === 'localized'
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
        switch (field.type) {
          case 'url':
          case 'email':
          case 'date':
          case 'senderName':
          case 'number':
            return t(`adminApp.settings.errors.${field.type}`);
          default:
            return t('adminApp.collections.errors.invalid');
        }
    }
  }

  /** What is said against a setting's value: that the app does not take the stored one, while it is unchanged, or what it contradicts. */
  function warningOn(field: SettingField): string {
    const key = keyOf(field);
    if (unusable.has(key) && sameSetting(field, values[key], initial[key]))
      return t('adminApp.settings.warnings.unusable');
    const warning = warnings.find((entry) => entry.field === key);
    return warning ? t(warning.message, warning.params) : '';
  }

  /** Whether a setting has another value than its default. */
  function differs({ store }: SettingsGroup, field: SettingField): boolean {
    return store === 'app' && !sameSetting(field, values[keyOf(field)], defaultOf(field) ?? null);
  }

  /** The ids of what is said below a setting's control. */
  function notesOf(group: SettingsGroup, field: SettingField): string | undefined {
    const id = settingId(keyOf(field));
    return idRefs(warningOn(field) ? `${id}-warning` : undefined, differs(group, field) ? `${id}-default` : undefined);
  }

  /** A setting's default in words. */
  function defaultText(field: SettingField): string {
    function word(option: string): string {
      return field.options?.[option] ? t(field.options[option]) : option;
    }

    function listOf(words: Array<string>): string {
      return new Intl.ListFormat(ctx.locale, { style: 'short', type: 'unit' }).format(words);
    }

    const value = defaultOf(field);
    const none = t('adminApp.collections.editor.none');
    switch (field.type) {
      case 'boolean':
        return t(value === true ? 'adminApp.collections.editor.yes' : 'adminApp.collections.editor.no');
      case 'choice':
      case 'autoBoolean':
        return value ? word(String(value)) : field.unset ? t(field.unset) : none;
      case 'choiceList':
        return listOf(((value ?? []) as Array<string>).map(word)) || none;
      case 'cardContents':
        return (
          listOf(((value ?? []) as CardContentsValue).map((item) => word(questionOf(item) ?? String(item)))) || none
        );
      case 'registration':
        return servedTypesOf(value as RegistrationValue)
          .map((type) => {
            const modes = (value as RegistrationValue)[type]!.registrationModes;
            const words = REGISTRATION_MODES.filter((mode) => modes.includes(mode)).map((mode) =>
              t(`adminApp.settings.options.registration.${mode}`)
            );
            return t('adminApp.settings.registration.summary', {
              type: t(`adminApp.settings.registration.${type}`),
              modes: listOf(words) || t('adminApp.settings.registration.noModes')
            });
          })
          .join(' ');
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

  /** Save the edited groups, or every group when nothing is edited, against the versions given as JSON by group. */
  async function save(expected: string) {
    const versions = JSON.parse(expected) as Record<string, string>;
    const sent = groups.map(({ group }) => group.id).filter((id) => id in edited || Object.keys(edited).length === 0);
    const result = await commands.saveSettingsGroups({
      groups: sent.map((id) => ({
        group: id,
        values: (edited[id] ?? {}) as SavedGroups[number]['values'],
        expectedVersion: versions[id]
      }))
    });
    if (result.type === 'success') for (const group of sent) track('adminSettings_saved', { group });
    return result;
  }

  function checkEffects({ confirmed }: { confirmed: boolean }): 'ask' | undefined {
    if (confirmed || effects.length === 0) return undefined;
    effectsDialog?.openModal();
    return 'ask';
  }
</script>

{#snippet editedNote()}
  <span data-testid="admin-settings-edited">
    {editedNames.length > 2
      ? t('adminApp.settings.list.editedMore', {
          settings: editedNames.slice(0, 2).join(', '),
          count: editedNames.length - 2
        })
      : t('adminApp.settings.list.edited', { settings: editedNames.join(', ') })}
  </span>
{/snippet}

<!-- bind: keep — editor is a $state single ref; compared again when a control changes, and submitted once the effects are agreed to -->
<EditorForm
  bind:this={editor}
  testIdPrefix="admin-settings"
  submitLabel={t(conflict ? 'adminApp.collections.editor.saveAgain' : 'adminApp.collections.editor.save')}
  {cancelHref}
  check={checkEffects}
  version={conflict ?? version}
  conflict={conflict !== undefined}
  editsOnly
  edits={edited}
  save={(_fields, { version: expected }) => save(expected)}
  saved={form?.type === 'saved'}
  errors={summaryItems}
  {refusal}
  reply={form}
  status={form?.type === 'saved' ? { message: t('adminApp.collections.editor.saved') } : undefined}
  note={editedNames.length > 0 ? editedNote : undefined}>
  <div class="gap-lg flex flex-col">
    <search class="gap-sm flex flex-col">
      <!-- bind: keep — search is a $state the list is narrowed by as it is typed -->
      <Input
        type="text"
        commitOn="input"
        label={t('adminApp.settings.list.search')}
        bind:value={search}
        data-testid="admin-settings-search" />
      <div class="gap-md flex flex-wrap items-center">
        <p class="small-info" role="status" data-testid="admin-settings-found">
          {filtering
            ? t('adminApp.settings.list.found', { count: foundCount, total: fields.length })
            : t('adminApp.settings.list.total', { total: fields.length })}
        </p>
        {#if filtering}
          <Button
            type="button"
            text={t('adminApp.settings.list.showAll')}
            onclick={showAll}
            data-testid="admin-settings-show-all" />
        {/if}
        <button
          type="button"
          class={[
            'px-md cursor-pointer rounded-full border py-4 text-sm font-bold',
            changedOnly ? 'bg-primary text-primary-content border-primary' : 'border-neutral'
          ]}
          aria-pressed={!!changedOnly}
          title={t('adminApp.settings.list.changedOnlyHint')}
          onclick={toggleChanged}
          data-testid="admin-settings-changed-only">
          {t('adminApp.settings.list.changedOnly')}
        </button>
        {#if foundCount > 0}
          <Button
            type="button"
            class="ms-auto"
            text={t(allOpen ? 'adminApp.settings.list.collapseAll' : 'adminApp.settings.list.expandAll')}
            onclick={() => (turned = Object.fromEntries(found.map(({ group }) => [group.id, !allOpen])))}
            data-testid="admin-settings-fold-all" />
        {/if}
      </div>
    </search>

    {#if foundCount === 0}
      <p data-testid="admin-settings-none">
        {search.trim()
          ? t('adminApp.settings.list.none', { search: search.trim() })
          : t('adminApp.settings.list.noneChanged')}
      </p>
    {/if}

    {#each found as { group, fields: shown } (group.id)}
      {@const open = isOpen(group)}
      {@const toCheck = group.fields.filter((field) => warningOn(field)).length}
      {@const own = group.fields.filter((field) => differs(group, field)).length}
      <section
        class="border-base-300 rounded-lg border"
        aria-labelledby={headingId(group)}
        data-testid="admin-settings-group-{group.id}">
        <h2>
          <button
            type="button"
            id={headingId(group)}
            class="min-h-touch gap-md p-md flex w-full cursor-pointer items-center text-start"
            aria-expanded={open}
            onclick={() => (turned[group.id] = !open)}
            data-testid="admin-settings-group-{group.id}-toggle">
            <span class="flex grow flex-col">
              <span class="text-lg font-bold">{t(group.title)}</span>
              {#if !open}<span class="small-info font-normal">{t(group.intro)}</span>{/if}
            </span>
            {#if toCheck > 0}
              <span class="small-info gap-xs flex items-center whitespace-nowrap">
                <Icon name="warning" size="sm" class="text-warning" aria-hidden="true" />
                {t('adminApp.settings.list.groupToCheck', { count: toCheck })}
              </span>
            {/if}
            {#if own > 0 && !filtering}
              <span class="small-info whitespace-nowrap"
                >{t('adminApp.settings.list.groupChanged', { count: own })}</span>
            {/if}
            <Icon name={open ? 'collapse' : 'expand'} aria-hidden="true" />
          </button>
        </h2>
        {#if open}
          <div class="gap-xl p-md flex flex-col pt-0">
            <p class="mb-md">{t(group.intro)}</p>
            {#if group.id === 'project' || group.id === 'access'}
              {#each ['voters', 'contestants'] as const as app (app)}
                {#if data.timeOver[app]}
                  <StatusBanner
                    mode="static"
                    tone="warning"
                    message={t(`adminApp.settings.timeOver.${app}`)}
                    data-testid="admin-settings-timeOver-{app}" />
                {/if}
              {/each}
            {/if}
            <PlanNotice features={featuresOfGroup(group)} />
            {#each shown as { field, choice } (keyOf(field))}
              {@const key = keyOf(field)}
              <div class="gap-sm flex flex-col">
                {#key returned[key]}
                  <SettingControl
                    {field}
                    value={values[key]}
                    onChange={(value) => setValue(key, value)}
                    id={settingId(key)}
                    error={errorOn(field)}
                    describedBy={notesOf(group, field)}
                    {choices} />
                {/key}
                {#if choice}
                  <p class="small-info" data-testid="admin-setting-{key}-found-by">
                    {t('adminApp.settings.list.foundByChoice', { choice })}
                  </p>
                {/if}
                <StatusBanner
                  tone="warning"
                  message={warningOn(field)}
                  messageId="{settingId(key)}-warning"
                  data-testid="admin-setting-{key}-warning" />
                {#if differs(group, field)}
                  <div class="gap-md flex flex-wrap items-baseline">
                    <p class="small-info" id="{settingId(key)}-default" data-testid="admin-setting-{key}-default">
                      {t('adminApp.settings.default', { value: defaultText(field) })}
                    </p>
                    <Button
                      type="button"
                      text={t('adminApp.settings.useDefault')}
                      aria-label={t('adminApp.settings.useDefaultOf', { setting: t(field.label) })}
                      onclick={() => useDefault(field)}
                      data-testid="admin-setting-{key}-reset" />
                  </div>
                {/if}
              </div>
            {/each}
            {#if group.id === 'project' && data.account && !filtering}
              {@const { status, features, host } = data.account}
              <section class="gap-sm flex flex-col" data-testid="admin-settings-account">
                <h3 class="font-bold">{t('adminApp.settings.account.title')}</h3>
                <p>{t('adminApp.settings.account.intro')}</p>
                <dl class="gap-x-md grid grid-cols-[auto_1fr]">
                  <dt class="font-bold">{t('adminApp.settings.account.status')}</dt>
                  <dd>{t(`adminApp.settings.account.${status}`)}</dd>
                  <dt class="font-bold">{t('adminApp.settings.account.host')}</dt>
                  <dd>{host ?? t('adminApp.collections.editor.notSet')}</dd>
                  <dt class="font-bold">{t('adminApp.settings.account.features')}</dt>
                  <dd>
                    {features === null
                      ? t('adminApp.settings.account.unknown')
                      : new Intl.ListFormat(ctx.locale, { style: 'short', type: 'unit' }).format(
                          features.map(featureName)
                        ) || t('adminApp.collections.editor.none')}
                  </dd>
                </dl>
              </section>
            {/if}
          </div>
        {/if}
      </section>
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
