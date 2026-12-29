<script lang="ts">
  import { ColorField } from '#lib/admin/components/colorField/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { ImageField } from '#lib/admin/components/imageField/index.ts';
  import { LocalizedField } from '#lib/admin/components/localizedField/index.ts';
  import { Input, QuestionInput } from '#lib/components/input/index.ts';
  import { EntityProfileFields } from '#lib/dynamic-components/entityProfileFields/index.ts';
  import { bed } from './bed.svelte';
  import Case from './Case.svelte';
  import { answers, LOGO, PORTRAIT, question } from './data';
  import { t } from './stubs/t';

  const key = (k: string) => ({ label: t(`adminApp.branding.colors.keys.${k}.label`), info: t(`adminApp.branding.colors.keys.${k}.info`) });
  const nothing = () => {};
</script>

<Case title="Admin App: edit a candidate" note="The first two fields and the external id are the Admin App's own components, which this change does not touch. The rest is the shared Input." tone="base-100">
  {#snippet children()}
    <div class="gap-lg flex flex-col">
      <FormField type="text" label="First name" required value="Maija" />
      <FormField type="text" label="Last name" required value="Meikäläinen" />
      <ImageField label={t('common.entityImage.candidate')} name="image" url={PORTRAIT} />
      <div class="gap-md flex flex-col">
        <h3>About you</h3>
        {#each ['motto', 'born', 'job', 'first'] as id (id)}
          <QuestionInput question={question(id)} answer={(answers[id] ?? null) as never} />
        {/each}
      </div>
      <FormField type="text" label="External id" value="cand-0042" />
    </div>
  {/snippet}
</Case>

<Case title="Admin App: edit a party" tone="base-100">
  {#snippet children(version)}
    <div class="gap-lg flex flex-col">
      <LocalizedField label="Name" name="name" locales={bed.locales} values={{ en: 'Green Buses Party', fi: 'Vihreiden bussien puolue' }} required />
      <ColorField label={t('common.color')} name="color-{version}" value={{ normal: '#2f7d4f', dark: '#7fd0a0' }} />
      <ImageField label={t('common.entityImage.organization')} name="image" />
    </div>
  {/snippet}
</Case>

<Case title="Admin App: add a missing party" note="Uses the Candidate App's profile fields." tone="base-100">
  {#snippet children()}
    <EntityProfileFields type="organization" values={{ text: {}, byLocale: { name: { en: 'Green Buses Party' }, shortName: {} } }} nameEditable requiredLocale="en" onNameChange={nothing} />
  {/snippet}
</Case>

<Case title="Admin App: branding" tone="base-100">
  {#snippet children()}
    <div class="gap-lg grid sm:grid-cols-2">
      <Input type="color" {...{ label: 'Primary colour', info: 'Buttons, links and what is chosen.' }} value="#2546a8" required />
      <Input type="color" label="Secondary colour" info="Labels and quiet texts." required />
    </div>
    <div class="mt-lg gap-lg flex flex-col">
      <Input type="image" label={t('common.entityImage.organization')} value={{ url: LOGO }} imageFit="contain" />
      <Input type="text-multilingual" label={t('adminApp.branding.partnerLogos.alt')} info={t('adminApp.branding.partnerLogos.altInfo')} value={{ en: 'City of Tampere' }} />
      <Input type="url" label={t('adminApp.branding.partnerLogos.href')} info={t('adminApp.branding.partnerLogos.hrefInfo')} error={t('adminApp.branding.errors.href')} value="tampere" validate={false} />
    </div>
  {/snippet}
</Case>
