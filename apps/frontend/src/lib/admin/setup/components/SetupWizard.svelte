<!--@component

# Setup wizard

The questions that set an empty project up, one step at a time, sent together from the last one.

- **Steps:** Continue checks the step and shows what is wrong in an error summary, and Back keeps the answers. Each new step takes focus on its heading, which says how far the wizard is.
- **Languages first:** the names are asked in the languages chosen in the first step. A name in a language that is taken away afterwards is not saved.
- **Privacy details:** the two facts the privacy pages cannot work out, the controller's name and the address for privacy questions, are asked before the summary, and either can be left empty.
- **Offered answers:** the arrangements of the constituencies follow the number of elections, and who can use the Contestant App follows who is nominated.
- **Leaving:** while an answer has been changed, a navigation away is held by a dialog.

### Properties

See `SetupWizardProps`.
-->

<script lang="ts">
  import { pickLocalizedKey } from '@openvaa/core';
  import { onMount, tick, untrack } from 'svelte';
  import { LeaveDialog } from '#lib/admin/components/dialog/index.ts';
  import { ErrorSummary } from '#lib/admin/components/errorSummary/index.ts';
  import { FormActions } from '#lib/admin/components/formActions/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { MAX_NAME_LENGTH } from '#lib/admin/questions/formInputs.ts';
  import { RegistrationControl, SettingControl, settingId } from '#lib/admin/settings/components/index.ts';
  import { ELECTIONS } from '#lib/admin/structure/structure.ts';
  import { localeName, namedLocales } from '#lib/admin/utils/localeNames.ts';
  import { commandForm } from '#lib/commands/index.ts';
  import { RadioGroup } from '#lib/components/input/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { normalizeLocalizedName } from '#lib/utils/localizedText.ts';
  import { goto } from '$app/navigation';
  import ConstituenciesStep from './ConstituenciesStep.svelte';
  import ElectionsStep from './ElectionsStep.svelte';
  import {
    CONTACT_EMAIL_FIELD,
    CONTROLLER_NAME_FIELD,
    DEFAULT_LOCALE_FIELD,
    LOCALES_FIELD,
    setupControlId,
    setupId
  } from './setupControlId';
  import SetupSummary from './SetupSummary.svelte';
  import {
    effectiveRegistration,
    offeredEntityTypes,
    SETUP_STEPS,
    setupErrors,
    setupField,
    setupLocales
  } from '../projectSetup';
  import type { NominationShape } from '@openvaa/data';
  import type { SettingChoices } from '#lib/admin/settings/components/index.ts';
  import type { AdminCommands } from '#lib/commands/admin/adminCommands.type.ts';
  import type { CommandFormSubmit, CommandResult } from '#lib/commands/index.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { SetupAnswers, SetupError } from '../projectSetup';
  import type { ShownName } from './SetupSummary.type';
  import type { SetupWizardProps } from './SetupWizard.type';

  let {
    answers: initial,
    options,
    again,
    openForVoters,
    reply,
    cancelHref,
    onCreated,
    focusOnMount = false
  }: SetupWizardProps = $props();

  // `t` and `commands` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, commands } = ctx;

  const SHAPES = Object.entries(ELECTIONS.fields.nomination_shape.options as Record<string, TranslationKey>);

  let answers = $state<SetupAnswers>(untrack(() => structuredClone($state.snapshot(initial))));
  const start = untrack(() => JSON.stringify(answers));
  const posted = $derived(JSON.stringify(answers));

  /** The highest number an election has had since the wizard was opened. A removed one's is not given again, so that a new election does not take its stored rows. */
  let lastNumber = untrack(() => Math.max(0, ...initial.elections.map(({ number }) => number)));

  let index = $state(0);
  const step = $derived(SETUP_STEPS[index]);
  const isLast = $derived(index === SETUP_STEPS.length - 1);

  /** The errors shown: those the step was left with, or those the server answered. */
  let errors = $state.raw<Array<SetupError>>([]);
  /** How many times a step was refused, so that the error summary is mounted, and takes focus, once per refusal. */
  let refusals = $state(0);
  let saving = $state(false);
  let created = $state(false);

  let heading = $state<HTMLHeadingElement | undefined>();

  const locales = $derived(namedLocales(answers.defaultLocale ? setupLocales(answers) : answers.locales, ctx.locale));
  const registration = $derived(effectiveRegistration(answers, options.modes));
  const choices = $derived<SettingChoices>({
    locales,
    pool: namedLocales(options.pool, ctx.locale),
    offered: answers.locales,
    constituencyGroups: [],
    elections: [],
    questions: []
  });
  /** The fields that are still wrong, so that a corrected one loses its error while the step stays open. */
  const wrong = $derived(new Set(setupErrors(answers, options).map(({ field }) => field)));
  const shownErrors = $derived(errors.filter(({ field }) => wrong.has(field)));

  onMount(() => {
    if (focusOnMount) heading?.focus();
  });

  function messageOf({ field, code }: SetupError): string {
    switch (code) {
      case 'missingLanguage':
        return t('adminApp.collections.errors.missingLanguage', {
          language: localeName(answers.defaultLocale, ctx.locale)
        });
      case 'tooLong':
        return t('adminApp.collections.errors.tooLong', { max: MAX_NAME_LENGTH });
      case 'invalid':
        return t(
          field === setupField.contactEmail ? 'adminApp.settings.errors.email' : 'adminApp.collections.errors.invalid'
        );
      case 'missing':
        switch (field) {
          case setupField.locales:
            return t('adminApp.setup.errors.locales');
          case setupField.defaultLocale:
            return t('adminApp.settings.errors.defaultLocale');
          case setupField.elections:
            return t('adminApp.setup.errors.elections');
          case setupField.arrangement:
            return t('adminApp.setup.errors.arrangement');
          default:
            return t('adminApp.setup.errors.modes');
        }
    }
  }

  function errorOn(field: string): string | undefined {
    const error = shownErrors.find((candidate) => candidate.field === field);
    return error && messageOf(error);
  }

  /** An election's name, or its place in the list for one without a name. */
  function electionName(i: number): ShownName {
    const name = shownName(answers.elections[i].name);
    return name.text ? name : { text: t('adminApp.setup.elections.number', { number: i + 1 }) };
  }

  /** A name as it will be saved, in the UI's language, else in the project's default, among the chosen languages. */
  function shownName(name: Record<string, string> | undefined): ShownName {
    const { defaultLocale, locales } = answers;
    const names = normalizeLocalizedName(name) ?? {};
    const lang = pickLocalizedKey(names, { locale: ctx.locale, defaultLocale, locales });
    return lang === undefined ? { text: '' } : { text: names[lang] ?? '', lang };
  }

  function nextNumber(): number {
    lastNumber += 1;
    return lastNumber;
  }

  function setLocales(value: unknown): void {
    answers.locales = value as Array<string>;
    if (answers.locales.length === 1) answers.defaultLocale = answers.locales[0];
  }

  async function goTo(next: number): Promise<void> {
    errors = [];
    index = next;
    await tick();
    heading?.focus();
  }

  function refuse(found: Array<SetupError>): void {
    index = SETUP_STEPS.indexOf(found[0].step);
    errors = found.filter(({ step }) => step === found[0].step);
    refusals += 1;
  }

  /** What happens around a submission, typed by what the Command answers. */
  type Submit =
    Awaited<ReturnType<AdminCommands['setUpProject']>> extends CommandResult<infer TSuccess, infer TFailure>
      ? CommandFormSubmit<TSuccess, TFailure>
      : never;

  function submit({ cancel }: Parameters<Submit>[0]): ReturnType<Submit> {
    const found = setupErrors(answers, options).filter((error) => SETUP_STEPS.indexOf(error.step) <= index);
    if (found.length > 0 || !isLast) {
      cancel();
      if (found.length > 0) refuse(found);
      else void goTo(index + 1);
      return;
    }
    saving = true;
    return async ({ result, update }) => {
      // The loads are not run again here: they would replace the answers, and a project set up is opened anew.
      await update({ reset: false, refreshAll: false });
      if (result.type === 'success') {
        created = true;
        onCreated($state.snapshot(answers), result.data.routing);
        return;
      }
      saving = false;
      if (result.type === 'failure' && result.data.type === 'invalid') refuse(result.data.errors);
    };
  }
</script>

<form
  method="POST"
  novalidate
  class="gap-lg flex w-full flex-col"
  use:commandForm={{ run: () => commands.setUpProject({ answers: $state.snapshot(answers) }), submit }}
  data-testid="admin-setup-form">
  <!-- bind: keep — heading is a $state single ref; takes focus on every new step -->
  <h2 bind:this={heading} tabindex="-1" class="text-lg font-bold" data-testid="admin-setup-heading">
    <span class="small-info block font-normal">
      {t('adminApp.setup.progress', { step: index + 1, total: SETUP_STEPS.length })}
    </span>
    {t(`adminApp.setup.steps.${step}`)}
  </h2>

  {#if step === 'languages'}
    <p>{t('adminApp.setup.languages.hint')}</p>
    <SettingControl
      field={LOCALES_FIELD}
      id={settingId('locales')}
      value={answers.locales}
      onChange={setLocales}
      error={errorOn(setupField.locales)}
      {choices} />
    <SettingControl
      field={DEFAULT_LOCALE_FIELD}
      id={settingId('default_locale')}
      value={answers.defaultLocale}
      onChange={(code) => (answers.defaultLocale = (code as string | null) ?? '')}
      error={errorOn(setupField.defaultLocale)}
      {choices} />
  {:else if step === 'elections'}
    <p>{t('adminApp.setup.elections.hint')}</p>
    <ElectionsStep bind:answers {locales} {errorOn} {nextNumber} />
  {:else if step === 'types'}
    <p>{t('adminApp.setup.types.hint')}</p>
    {#each answers.elections as election, i (election)}
      {@const { text, lang } = electionName(i)}
      <RadioGroup
        legend={text}
        legendProps={{ lang }}
        name="shape-{i}"
        options={SHAPES.map(([shape, label]) => ({ value: shape as NominationShape, label: t(label) }))}
        bind:selected={election.shape}
        radioProps={(shape) => ({ 'data-testid': `admin-setup-shape-${i}-${shape}` })} />
    {/each}
  {:else if step === 'constituencies'}
    <ConstituenciesStep bind:answers {locales} {errorOn} electionName={(i) => electionName(i).text} />
  {:else if step === 'registration'}
    {@const noBankIdId = options.modes.includes('identity_provider') ? undefined : setupId('registration-no-bank-id')}
    <RegistrationControl
      id={setupId('registration')}
      legend={t('adminApp.settings.fields.contestantApp.servedEntityTypes')}
      hint={t('adminApp.setup.registration.hint')}
      types={offeredEntityTypes(answers.elections)}
      modes={options.modes}
      value={answers.registration}
      onChange={(value) => (answers.registration = value as SetupAnswers['registration'])}
      modeErrors={{
        candidate: errorOn(setupField.modes('candidate')),
        organization: errorOn(setupField.modes('organization'))
      }}
      aria-describedby={noBankIdId}
      testId="admin-setup-registration" />
    {#if noBankIdId}
      <p id={noBankIdId} class="small-info">{t('adminApp.setup.registration.noBankId')}</p>
    {/if}
  {:else if step === 'privacy'}
    <p>{t('adminApp.setup.privacy.hint')}</p>
    <SettingControl
      field={CONTROLLER_NAME_FIELD}
      id={setupId('privacy-controllerName')}
      value={answers.privacy.controllerName || null}
      onChange={(name) => (answers.privacy.controllerName = (name as string | null) ?? '')}
      {choices} />
    <SettingControl
      field={CONTACT_EMAIL_FIELD}
      id={setupId(setupField.contactEmail)}
      value={answers.privacy.contactEmail || null}
      onChange={(email) => (answers.privacy.contactEmail = (email as string | null) ?? '')}
      error={errorOn(setupField.contactEmail)}
      {choices} />
  {:else}
    <SetupSummary
      {answers}
      {registration}
      {locales}
      {electionName}
      groupName={(id) => shownName(answers.groupNames[id])}
      {again}
      {openForVoters} />
  {/if}

  <FormActions
    submitLabel={isLast ? t('adminApp.setup.title') : t('common.continue')}
    pending={saving}
    cancelLabel={index === 0 ? t('common.cancel') : t('common.back')}
    onCancel={() => (index === 0 ? goto(cancelHref) : goTo(index - 1))}
    submitTestId="admin-setup-next"
    cancelTestId="admin-setup-back">
    {#snippet messages()}
      {#key refusals}
        <ErrorSummary
          errors={shownErrors.map((error) => ({
            fieldId: setupControlId(error, answers.defaultLocale),
            message: messageOf(error)
          }))}
          data-testid="admin-setup-errors" />
      {/key}
      {#if reply?.type === 'error' || reply?.type === 'closed'}
        <StatusBanner
          mode="alert"
          tone="error"
          message={t(reply.type === 'closed' ? 'adminApp.setup.closed' : 'adminApp.setup.errors.failed')}
          dismissKey={reply}
          data-testid="admin-setup-refused" />
      {/if}
    {/snippet}
  </FormActions>
</form>

<LeaveDialog
  isActive={() => posted !== start && !created}
  keep={() => heading?.focus()}
  title={t('adminApp.components.editorForm.leave.title')}
  confirmLabel={t('adminApp.components.editorForm.leave.confirm')}
  confirmTestId="admin-setup-leave-confirm">
  <p>{t('adminApp.components.editorForm.leave.body')}</p>
</LeaveDialog>
