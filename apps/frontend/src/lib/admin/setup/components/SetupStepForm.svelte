<!--@component

# Setup step form

One step of the project's setup, answered and saved on its own: the languages, the elections, or the arrangement of the constituencies.

- **Errors:** Save checks the step and shows what is wrong at its fields, and the first wrong one takes focus. A corrected field loses its error at once.
- **What is sent:** the step's own answers from the page, and those of the other steps as they are stored.

### Properties

See `SetupStepFormProps`.
-->

<script lang="ts">
  import { pickLocalizedKey } from '@openvaa/core';
  import { tick } from 'svelte';
  import { LanguagesField } from '#lib/admin/components/languagesField/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { MAX_NAME_LENGTH } from '#lib/admin/questions/formInputs.ts';
  import { localeName, namedLocales } from '#lib/admin/utils/localeNames.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { normalizeLocalizedName } from '#lib/utils/localizedText.ts';
  import ConstituenciesStep from './ConstituenciesStep.svelte';
  import ElectionsStep from './ElectionsStep.svelte';
  import { setupControlId, setupId } from './setupControlId';
  import { setupErrors, setupField, setupLocales, stepAnswers } from '../projectSetup';
  import type { SetupError } from '../projectSetup';
  import type { SetupStepFormProps } from './SetupStepForm.type';

  let { step, answers = $bindable(), stored, saved, options, nextNumber, onSaved }: SetupStepFormProps = $props();

  // `t` and `commands` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, commands } = ctx;

  /** The errors shown: those the step was refused with here, or those the server answered. */
  let errors = $state.raw<Array<SetupError>>([]);
  /** Why the server did not save the step. */
  let refusal = $state<'closed' | 'failed' | null>(null);
  let saving = $state(false);

  const locales = $derived(namedLocales(answers.defaultLocale ? setupLocales(answers) : answers.locales, ctx.locale));
  /** The fields that are still wrong, so that a corrected one loses its error. */
  const wrong = $derived(new Set(errorsOf(answers).map(({ field }) => field)));

  function errorsOf(all: typeof answers): Array<SetupError> {
    return setupErrors(all, options).filter((error) => error.step === step);
  }

  function messageOf({ field, code }: SetupError): string {
    switch (code) {
      case 'missingLanguage':
        return t('adminApp.collections.errors.missingLanguage', {
          language: localeName(answers.defaultLocale, ctx.locale)
        });
      case 'tooLong':
        return t('adminApp.collections.errors.tooLong', { max: MAX_NAME_LENGTH });
      case 'invalid':
        return t('adminApp.collections.errors.invalid');
      case 'missing':
        switch (field) {
          case setupField.locales:
            return t('adminApp.setup.errors.locales');
          case setupField.defaultLocale:
            return t('adminApp.settings.errors.defaultLocale');
          case setupField.elections:
            return t('adminApp.setup.errors.elections');
          default:
            return t('adminApp.setup.errors.arrangement');
        }
    }
  }

  function errorOn(field: string): string | undefined {
    const error = errors.find((candidate) => candidate.field === field && wrong.has(field));
    return error && messageOf(error);
  }

  /** An election's name as it will be saved, in the UI's language, else in the project's default; its place in the list for one without a name. */
  function electionName(index: number): string {
    const { defaultLocale } = answers;
    const names = normalizeLocalizedName(answers.elections[index].name) ?? {};
    const lang = pickLocalizedKey(names, { locale: ctx.locale, defaultLocale, locales: answers.locales });
    return (lang && names[lang]) || t('adminApp.setup.elections.number', { number: index + 1 });
  }

  async function refuse(found: Array<SetupError>): Promise<void> {
    errors = found;
    await tick();
    document.getElementById(setupControlId(found[0], answers.defaultLocale))?.focus();
  }

  async function save(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (saving) return;
    refusal = null;
    const sent = stepAnswers(step, $state.snapshot(stored), $state.snapshot(answers));
    const found = errorsOf(sent);
    if (found.length > 0) return refuse(found);
    saving = true;
    const result = await commands.saveSetupStep({ step, answers: sent });
    if (result.type === 'success') {
      // Saving folds the step, which takes this form away, so nothing of it is read afterwards.
      await onSaved(sent, result.data.routing);
      return;
    }
    saving = false;
    const reply = result.type === 'failure' ? result.data : undefined;
    if (reply?.type === 'invalid') {
      const own = reply.errors.filter((error) => error.step === step);
      if (own.length > 0) return refuse(own);
    }
    refusal = reply?.type === 'closed' ? 'closed' : 'failed';
  }
</script>

<form novalidate class="gap-lg flex flex-col" onsubmit={save} data-testid="admin-setup-{step}-form">
  {#if step === 'languages'}
    <LanguagesField
      id={setupId(setupField.locales)}
      label={t('adminApp.setup.languages.label')}
      info={t('adminApp.setup.languages.info')}
      pool={namedLocales(options.pool, ctx.locale)}
      bind:locales={answers.locales}
      bind:defaultLocale={answers.defaultLocale}
      error={errorOn(setupField.locales) ?? errorOn(setupField.defaultLocale)}
      testId="admin-setup-locales" />
  {:else if step === 'elections'}
    <p>{t('adminApp.setup.elections.hint')}</p>
    <ElectionsStep bind:answers {locales} {errorOn} {nextNumber} />
  {:else}
    <ConstituenciesStep bind:answers {locales} {errorOn} {electionName} />
  {/if}

  <StatusBanner
    mode="alert"
    tone="error"
    message={refusal ? t(refusal === 'closed' ? 'adminApp.setup.closed' : 'adminApp.setup.errors.failed') : ''}
    dismissKey={refusal}
    data-testid="admin-setup-refused" />
  <Button
    type="submit"
    variant="main"
    class="w-auto self-start"
    icon={null}
    loading={saving}
    text={t(saved ? 'adminApp.setup.save' : 'adminApp.setup.saveAndContinue')}
    data-testid="admin-setup-{step}-save" />
</form>
