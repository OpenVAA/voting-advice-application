<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { EmailField } from '#lib/components/emailField/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { PasswordSetter } from '#lib/components/passwordSetter/index.ts';
  import { PasswordSignIn } from '#lib/contestant/components/passwordSignIn/index.ts';
  import { RegistrationCodeField } from '#lib/contestant/components/registrationCodeField/index.ts';
  import Case from './Case.svelte';
  import { t } from './stubs/t';

  const setters: Record<string, PasswordSetter | undefined> = $state({});
</script>

<Case title="Candidate App: sign in" place="signin" tone="base-300">
  {#snippet children()}
    <h3 class="text-center">{t('contestantApp.login.title')}</h3>
    <p class="text-center">{t('contestantApp.login.enterEmailAndPassword')}</p>
    <div class="gap-md flex w-full flex-col">
      <EmailField autocomplete="off" />
      <PasswordSignIn />
    </div>
    <Button variant="main" class="mt-md" text={t('common.login')} />
  {/snippet}
</Case>

<Case title="Candidate App: sign in, refused" place="signin" tone="base-300">
  {#snippet children()}
    <div class="gap-md flex w-full flex-col">
      <EmailField value="maija@example" error="Check the email address." />
      <PasswordSignIn password="secret" />
    </div>
  {/snippet}
</Case>

<Case title="Candidate App: register with an email or a code" place="signin" tone="base-300">
  {#snippet children()}
    <p>{t('contestantApp.register.emailInfo')}</p>
    <EmailField />
    <p class="mt-lg">{t('contestantApp.register.enterCode')}</p>
    <RegistrationCodeField />
  {/snippet}
</Case>

<Case title="Set a password (both apps)" note="The two fields are joined. Press Set password to see an error." tone="base-300">
  {#snippet children(version)}
    <PasswordSetter bind:this={setters[version]} onShadedBg onsubmit={(e) => e.preventDefault()} />
    <Button variant="main" class="mt-md" text={t('common.account.setPassword.setPassword')} onclick={() => setters[version]?.validate()} />
  {/snippet}
</Case>

<Case title="Admin App: sign in" place="signin" tone="base-300">
  {#snippet children()}
    <div class="gap-md flex w-full flex-col">
      <Input type="email" validate={false} label={t('common.email')} autocomplete="off" onShadedBg />
      <Input type="password" label={t('common.password')} autocomplete="off" onShadedBg />
    </div>
    <Button variant="main" class="mt-md" text={t('common.login')} />
  {/snippet}
</Case>
