<!--@component What a person sets for their own account: name, address, password, two-step sign-in and passkeys, and deleting it. One component in every app, so that a change to signing in reaches all of them. `app` decides only the words and who the name belongs to. -->
<script lang="ts">
  import { tick } from 'svelte';
  import { AdminDialog, ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { PasswordSetter } from '#lib/components/passwordSetter/index.ts';
  import { bed } from './bed.svelte';
  import { t } from './stubs/t';

  let { app, name = $bindable(), nameError }: { app: 'admin' | 'candidate'; name: string; nameError?: string } = $props();
  const EMAIL = 'robin.alder@example.org';
  const admin = $derived(app === 'admin');
  let said = $state('');

  let current = $state('');
  let currentError = $state<string>();
  let password = $state('');
  let valid = $state(false);
  let saving = $state(false);
  let setter: PasswordSetter | undefined = $state();
  async function changePassword() {
    if (!current) {
      currentError = t('contestantApp.settings.password.currentRequired');
      await tick();
      document.getElementById('own-current-password')?.focus();
      return;
    }
    saving = true;
    await new Promise((r) => setTimeout(r, 500));
    saving = false;
    setter?.reset();
    current = '';
    said = t('contestantApp.settings.password.updated');
  }

  let setUp: AdminDialog | undefined = $state();
  let turnOff: ConfirmDialog | undefined = $state();
  let code = $state('');
  const twoStep = $derived(bed.knobs.twoStep === 'on');
  function confirmCode() {
    code = '';
    bed.knobs.twoStep = 'on';
    said = 'Two-step sign-in is on.';
  }

  let passkeys = $state([{ id: 1, name: 'Phone', used: 'Last used today' }]);
  let removing = $state<(typeof passkeys)[number]>();
  let removeKey: ConfirmDialog | undefined = $state();
  let deleteAccount: ConfirmDialog | undefined = $state();
  /** An invented code picture. */
  const DOTS = Array.from({ length: 21 * 21 }, (_, i) => [i % 21, Math.floor(i / 21)]).filter(([x, y]) => {
    const [cx, cy] = [x > 13 && y < 7 ? x - 14 : x, y > 13 && x < 7 ? y - 14 : y];
    if (cx < 7 && cy < 7) return cx % 6 === 0 || cy % 6 === 0 || (cx > 1 && cx < 5 && cy > 1 && cy < 5);
    return (x * 7 + y * 11 + x * y) % 3 === 0;
  });
</script>

<section aria-labelledby="own-details">
  <h2 id="own-details">Name and email</h2>
  {#if admin}
    <Input type="text" id="own-name" label="Name" required commitOn="input" autocomplete="name" bind:value={name} error={nameError} info="Shown to the other administrators, such as in the history of a candidate." />
  {:else}
    <Input type="text" id="own-name" label="Name" locked value={name} info="Shown to voters. It is changed on the page with your other details." />
  {/if}
  <Input type="email" id="own-email" label={t('common.email')} locked value={EMAIL} info="{admin ? 'We use this address to reach you and for resetting your password.' : t('contestantApp.settings.emailDescription')} {t('contestantApp.settings.mailLanguage')}" />
</section>

<section aria-labelledby="own-password">
  <h2 id="own-password">Password</h2>
  <Input type="password" id="own-current-password" label={t('contestantApp.settings.password.current')} info={t('contestantApp.settings.password.currentInfo')} autocomplete="current-password" bind:value={current} bind:error={currentError} />
  <PasswordSetter bind:this={setter} bind:password username={EMAIL} onValidityChange={(v) => (valid = v.valid)} />
  <Button variant="main" class="w-auto self-center" text={t('contestantApp.settings.password.update')} disabled={!valid} loading={saving} onclick={changePassword} />
</section>

<section aria-labelledby="own-two-step">
  <h2 id="own-two-step">{t('adminApp.secondFactor.page.title')}</h2>
  <p class="own-state" class:good={twoStep}><Icon name={twoStep ? 'check' : 'warning'} />{twoStep ? 'On, with an authenticator app added on 3 December 2026' : 'Off'}</p>
  <p>{admin ? t('adminApp.secondFactor.page.intro') : 'With two-step sign-in, signing in takes your password and a code from an authenticator app on your phone.'}</p>
  <div class="row">
    <Button class="w-auto" icon={twoStep ? 'sync' : 'add'} iconPos="left" text={twoStep ? 'Change to another phone' : 'Set up two-step sign-in'} onclick={() => setUp?.openModal()} />
    {#if twoStep}<Button class="w-auto" color="warning" text="Turn off" onclick={() => turnOff?.openModal()} />{/if}
  </div>
  {#if twoStep}<p class="small-info">{admin ? t('adminApp.secondFactor.page.lost') : 'If you lose your phone, ask the organiser of this voting advice application to reset two-step sign-in for your account.'}</p>{/if}
</section>

{#if bed.knobs.passkeys === 'yes'}
  <section aria-labelledby="own-passkeys">
    <h2 id="own-passkeys">Passkeys</h2>
    <p>With a passkey you sign in with your fingerprint, your face or the code of your device, without a password.</p>
    {#if passkeys.length}
      <ul class="own-keys">{#each passkeys as key (key.id)}<li><span>{key.name}<small>{key.used}</small></span><button type="button" class="more" aria-label="Remove the passkey {key.name}" title="Remove" onclick={() => ((removing = key), removeKey?.openModal())}><Icon name="trash" /></button></li>{/each}</ul>
    {/if}
    <Button class="w-auto self-start" icon="add" iconPos="left" text="Add a passkey" onclick={() => { passkeys.push({ id: Date.now(), name: 'This device', used: 'Added now' }); said = 'The passkey was added.'; }} />
  </section>
{/if}

<section aria-labelledby="own-delete">
  <h2 id="own-delete">{t('contestantApp.settings.deleteAccount.title')}</h2>
  <p>{admin ? 'This removes your sign-in account and your access to every project. The projects stay. This cannot be undone.' : t('contestantApp.settings.deleteAccount.info')}</p>
  <Button class="w-auto self-start" color="warning" text={t('contestantApp.settings.deleteAccount.start')} onclick={() => deleteAccount?.openModal()} />
</section>
<p role="status" class="own-said" class:empty={!said}>{#if said}<Icon name="check" />{said}{/if}</p>

<AdminDialog bind:this={setUp} title="Set up two-step sign-in" confirmLabel={t('adminApp.secondFactor.form.confirm')} confirmDisabled={!/^\d{6}$/.test(code)} onConfirm={confirmCode}>
  <ol class="own-steps">
    <li>{t('adminApp.secondFactor.form.stepApp')}</li>
    <li>{t('adminApp.secondFactor.form.stepScan')}<svg viewBox="-2 -2 25 25" width="160" role="img" aria-label={t('adminApp.secondFactor.form.qrAlt')}>{#each DOTS as [x, y] (`${x} ${y}`)}<rect {x} {y} width="1" height="1" />{/each}</svg>{t('adminApp.secondFactor.form.secretLabel')} <code>EXAM PLEK EY23 4567</code></li>
    <li>{t('adminApp.secondFactor.form.stepCode')}</li>
  </ol>
  <Input type="text" id="own-code" label={t('adminApp.secondFactor.form.codeLabel')} autocomplete="one-time-code" inputmode="numeric" maxlength={6} commitOn="input" bind:value={code} />
</AdminDialog>
<ConfirmDialog bind:this={turnOff} destructive title="Turn off two-step sign-in?" confirmLabel="Turn off" onConfirm={() => { bed.knobs.twoStep = 'off'; said = 'Two-step sign-in is off.'; }}><p>{admin ? 'Where administrators must use it, you are asked to set it up again the next time you sign in.' : 'After this your password alone signs you in.'}</p></ConfirmDialog>
<ConfirmDialog bind:this={removeKey} destructive title="Remove the passkey?" confirmLabel="Remove" onConfirm={() => { passkeys = passkeys.filter((k) => k !== removing); said = 'The passkey was removed.'; }}><p>“{removing?.name}” can no longer sign you in.</p></ConfirmDialog>
<ConfirmDialog bind:this={deleteAccount} destructive title="Delete your account?" confirmLabel={t('contestantApp.settings.deleteAccount.confirm')} onConfirm={() => (said = 'The account would be deleted here.')}><p>This cannot be undone.</p></ConfirmDialog>
