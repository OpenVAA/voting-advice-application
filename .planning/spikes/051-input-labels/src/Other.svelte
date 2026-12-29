<script lang="ts">
  import { Input } from '#lib/components/input/index.ts';
  import { PasswordSetter } from '#lib/components/passwordSetter/index.ts';
  import { SupportForm } from '#lib/dynamic-components/support/index.ts';
  import Case from './Case.svelte';
  import { t } from './stubs/t';
</script>

<Case title="Candidate App: a question's open answer">
  {#snippet children()}
    <Input type="textarea-multilingual" label={t('contestantApp.questions.openAnswerPrompt')} value={{ en: 'Only where a bus runs at least every ten minutes.' }} onShadedBg class="w-full" />
  {/snippet}
</Case>

<Case title="Candidate App: nomination details" tone="base-100">
  {#snippet children()}
    <Input type="text" label={t('contestantApp.nominations.parent.otherLabel.candidate')} info={t('contestantApp.nominations.parent.otherInfo.candidate')} required />
    <div class="mt-lg"><Input type="text" label={t('common.electionSymbol.candidate')} info={t('contestantApp.nominations.details.symbolInfo.candidate')} value="123" /></div>
  {/snippet}
</Case>

<Case title="Candidate App: settings">
  {#snippet children()}
    <Input type="text" label={t('common.email')} info={t('contestantApp.settings.emailDescription')} value="maija@example.org" onShadedBg locked />
    <h3 class="mt-lg">{t('contestantApp.settings.password.update')}</h3>
    <PasswordSetter onShadedBg onsubmit={(e) => e.preventDefault()} />
  {/snippet}
</Case>

<Case title="Contact support (every app)" note="The address field stands among fields that have their label above already." tone="base-100">
  {#snippet children()}<SupportForm />{/snippet}
</Case>
