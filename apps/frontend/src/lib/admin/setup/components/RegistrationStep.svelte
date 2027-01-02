<!--@component

# Registration step

The step of getting started that asks who answers the questions: each entity type that some election nominates, with how it registers, or nobody, which closes the Contestant App.

- **The app's opening:** choosing somebody does not open a closed Contestant App. The step says that the app is closed and links to the settings.
- **What is left out:** signing in with bank ID, with a note, where this deployment has none. An entity type that no election nominates any more is named until the step is saved again.
- **Errors:** Save checks the answer and shows what is missing, and the first control of it takes focus.
- `adminSettings_saved`: An administrator saved the step, with the settings group `access`.

### Properties

See `RegistrationStepProps`.
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { PlanNotice } from '#lib/admin/components/planNotice/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Input, labelClass } from '#lib/components/input/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { effectiveRegistration, registrationErrors } from '../registration';
  import type { RegistrationMode, ServedEntityType } from '@openvaa/app-shared';
  import type { RegistrationError } from '../registration';
  import type { RegistrationStepProps } from './RegistrationStep.type';

  let { data, modes, answer, onChange, settingsHref, onSaved }: RegistrationStepProps = $props();

  // `t`, `commands` and `track` are stable references.
  const { t, commands, track } = getAdminContext();

  const uid = $props.id();

  /** The errors shown: those the answer was refused with here, or those the server answered. */
  let errors = $state.raw<Array<RegistrationError>>([]);
  let refusal = $state<'contestant-limit' | 'failed' | null>(null);
  let saving = $state(false);

  const offer = $derived({ types: data.types, modes });
  const shown = $derived(effectiveRegistration(answer, offer));
  /** What is still missing, so that a corrected error is no longer shown. */
  const missing = $derived(registrationErrors(answer, offer));
  const shownErrors = $derived(errors.filter((error) => missing.includes(error)));

  function toggleType(type: ServedEntityType, chosen: boolean): void {
    const next = { ...shown };
    if (chosen) next[type] = { registrationModes: [] };
    else delete next[type];
    onChange(next);
  }

  function toggleMode(type: ServedEntityType, mode: RegistrationMode, chosen: boolean): void {
    const others = (shown?.[type]?.registrationModes ?? []).filter((other) => other !== mode);
    onChange({ ...shown, [type]: { registrationModes: chosen ? [...others, mode] : others } });
  }

  async function refuse(found: Array<RegistrationError>): Promise<void> {
    errors = found;
    await tick();
    const [first] = found;
    document.getElementById(first === 'answer' ? `${uid}-${data.types[0]}` : `${uid}-${first}-${modes[0]}`)?.focus();
  }

  async function save(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (saving) return;
    refusal = null;
    if (missing.length > 0) return refuse(missing);
    saving = true;
    const result = await commands.saveRegistrationStep({ answer: shown });
    if (result.type === 'success') {
      track('adminSettings_saved', { group: 'access' });
      // Saving folds the step, which takes this form away, so nothing of it is read afterwards.
      await onSaved();
      return;
    }
    saving = false;
    const reply = result.type === 'failure' ? result.data : undefined;
    if (reply?.type === 'invalid') return refuse(reply.errors);
    refusal = reply?.type === 'contestant-limit' ? reply.type : 'failed';
  }
</script>

{#snippet errorText(error: RegistrationError, message: string)}
  <div aria-live="assertive" aria-atomic="true">
    {#if shownErrors.includes(error)}
      <p id="{uid}-{error}-error" class="text-error mx-md text-sm" data-testid="admin-setup-registration-{error}-error">
        {message}
      </p>
    {/if}
  </div>
{/snippet}

<form novalidate class="gap-lg flex flex-col" onsubmit={save} data-testid="admin-setup-registration-form">
  {#each data.notNominated as type (type)}
    <StatusBanner
      mode="static"
      tone="warning"
      message={t(`adminApp.setup.registration.notNominated.${type}`)}
      data-testid="admin-setup-registration-not-nominated-{type}" />
  {/each}
  <PlanNotice features={modes.includes('identity_provider') ? ['identity_provider'] : []} />
  <fieldset
    class="gap-md flex flex-col"
    aria-describedby="{uid}-hint{shownErrors.includes('answer') ? ` ${uid}-answer-error` : ''}">
    <legend class={labelClass}>{t('adminApp.settings.fields.contestantApp.servedEntityTypes')}</legend>
    <p id="{uid}-hint" class="small-info mx-md">{t('adminApp.setup.registration.hint')}</p>
    {@render errorText('answer', t('adminApp.setup.errors.registration'))}
    {#each data.types as type (type)}
      {@const chosen = shown?.[type]}
      <Input
        type="boolean"
        id="{uid}-{type}"
        label={t(`adminApp.settings.registration.${type}`)}
        value={!!chosen}
        onChange={(value) => toggleType(type, !!value)}
        data-testid="admin-setup-registration-{type}" />
      {#if chosen}
        <fieldset
          class="gap-md ms-lg flex flex-col"
          aria-describedby={shownErrors.includes(type) ? `${uid}-${type}-error` : undefined}>
          <legend class={labelClass}>{t(`adminApp.settings.registration.${type}Modes`)}</legend>
          {@render errorText(type, t('adminApp.setup.errors.modes'))}
          {#each modes as mode (mode)}
            <Input
              type="boolean"
              id="{uid}-{type}-{mode}"
              label={t(`adminApp.settings.options.registration.${mode}`)}
              value={chosen.registrationModes.includes(mode)}
              onChange={(value) => toggleMode(type, mode, !!value)}
              data-testid="admin-setup-registration-{type}-{mode}" />
          {/each}
        </fieldset>
      {/if}
    {/each}
    <Input
      type="boolean"
      id="{uid}-nobody"
      label={t('adminApp.setup.registration.nobody')}
      value={shown === null}
      onChange={(value) => onChange(value ? null : {})}
      data-testid="admin-setup-registration-nobody" />
  </fieldset>
  {#if !modes.includes('identity_provider')}
    <p class="small-info">{t('adminApp.setup.registration.noBankId')}</p>
  {/if}
  {#if !data.open && shown !== null}
    <div class="flex flex-col items-start" data-testid="admin-setup-registration-app-closed">
      <p>{t('adminApp.setup.registration.appClosed')}</p>
      {#if settingsHref}
        <Button href={settingsHref} text={t('adminApp.settings.title')} icon="settings" />
      {/if}
    </div>
  {/if}

  <StatusBanner
    mode="alert"
    tone="error"
    message={refusal
      ? t(refusal === 'contestant-limit' ? 'adminApp.settings.errors.contestantLimit' : 'adminApp.setup.errors.failed')
      : ''}
    dismissKey={refusal}
    data-testid="admin-setup-registration-refused" />
  <Button
    type="submit"
    variant="main"
    class="w-auto self-start"
    icon={null}
    loading={saving}
    text={t(data.saved ? 'adminApp.setup.save' : 'adminApp.setup.saveAndContinue')}
    data-testid="admin-setup-registration-save" />
</form>
