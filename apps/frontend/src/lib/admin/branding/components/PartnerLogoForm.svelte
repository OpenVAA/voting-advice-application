<!--@component

# Partner logo form

The form of one partner logo of the branding editor, new or stored: image inputs for the light and the dark logo, each previewed in its own scheme, the `BrandingLocaleImages` disclosure with a light and a dark replacement for each locale the project offers, the alt text in a multilingual input and the link in a URL input. Save calls the Command `savePartnerLogo`; each stored dark or locale image has its own Remove, which calls `removePartnerLogoImage` after a confirmation.

- Each image is a `BrandingImageField`, whose input belongs to the save form and whose Remove has a form of its own. The alt text and the link are sent by hidden fields of the save form.
- A new entry needs a light logo. A dark input is disabled until its light image exists, stored or chosen, as the server requires.
- Every file input states the partner logo's types and size limits.
- Save and each Remove stay in the Tab order while `blockedReasonId` is given, blocked and described by that box; pressing Save then moves focus to the box.

### Properties

- `entry`: the stored partner logo, or none for a new one.
- `position`: the entry's position in the list, from 1, or the one a new entry would take. It names a stored entry in the legend and tells the entry's issues from another's.
- `version`: the settings row's version, sent as `expectedVersion`.
- `pending`: whether a save of the entry is in progress.
- `blockedReasonId`: the id of the box saying why the partner logos cannot be saved.
- `status`: the outcome of the latest save or image removal, shown above Save, as `FormActions` takes it. The caller announces it.
- `issues`: the validation issues of the latest refused save, each shown at its field, and by path and message above Save where it concerns none. The first field in error takes focus. Default: `[]`
- `send`: how the forms call their Commands.
- `onCancel`: called when Cancel is pressed.
- Any valid attributes of a `<fieldset>` element.

### Usage

```tsx
<PartnerLogoForm {entry} position={2} version={data.version} pending={false} {send} onCancel={close} />
```
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { FormActions } from '#lib/admin/components/formActions/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { commandForm } from '#lib/commands/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { labelClass } from '#lib/components/input/shared.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import BrandingImageField from './BrandingImageField.svelte';
  import BrandingLocaleImages from './BrandingLocaleImages.svelte';
  import { focusImageField, slug } from './imageFields';
  import {
    PARTNER_LOGO_MAX_BYTES,
    partnerLogoMaxSizeText,
    partnerLogoTypes,
    partnerLogoTypesText
  } from './imageSlotInfo';
  import IssueList from './IssueList.svelte';
  import { altOf, filesOf } from '../brandingSend';
  import { IMAGE_VARIANTS, localeFileName } from '../imageFileName';
  import type { BrandingPayload } from '../brandingSend';
  import type { ImageFileName } from '../imageFileName';
  import type { BrandingImageRemoval } from './BrandingImageField.type';
  import type { PartnerLogoFormProps } from './PartnerLogoForm.type';

  let {
    entry,
    position,
    version,
    pending,
    blockedReasonId,
    send,
    status,
    issues = [],
    onCancel,
    ...restProps
  }: PartnerLogoFormProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const uid = $props.id();
  const formId = `${uid}-save`;
  const fileIdPrefix = `${uid}-file`;

  const accept = partnerLogoTypes().accept;
  /** The locales the project offers. */
  const locales = projectLocales();

  /** The types and size limits of every file, as each file input states them. */
  const fileInfo = $derived(
    t('adminApp.branding.partnerLogos.fileInfo', {
      types: partnerLogoTypesText(ctx.locale),
      size: partnerLogoMaxSizeText(ctx.locale, false),
      svgSize: partnerLogoMaxSizeText(ctx.locale, true)
    })
  );

  /** Whether a light file is chosen. Only a new entry's dark input waits for one, since a stored entry has a light image. */
  let lightChosen = $state(false);

  /** The stored alt text, compared by content: reloaded data with the same alt leaves an edit in progress alone. */
  const storedAlt = $derived(JSON.stringify(entry?.alt ?? {}));
  /** The alt text as edited, reset to the stored one whenever that changes. */
  let altText = $derived<LocalizedString>(JSON.parse(storedAlt));
  /** The stored link, compared by content: reloaded data with the same link leaves an edit in progress alone. */
  const storedHref = $derived(entry?.href ?? '');
  /** The link as edited, reset to the stored one whenever that changes. */
  let href = $derived(storedHref);

  /** The names of the fields the issues concern: a file field's own, `alt` or `href`. */
  const fieldsInError = $derived(issues.map(({ path }) => fieldOf(path)));
  const otherIssues = $derived(issues.filter((_, index) => !fieldsInError[index]));

  function fieldOf(path: string): string | undefined {
    const prefix = `partnerLogos.${(position ?? 0) - 1}.`;
    if (!path.startsWith(prefix)) return undefined;
    const member = path.slice(prefix.length);
    if (member === 'path') return 'light';
    if (member === 'href') return 'href';
    if (`${member}.`.startsWith('alt.')) return 'alt';
    const code = /^byLocale\.([^.]+)\.path$/.exec(member)?.[1];
    return code && locales.includes(code) ? localeFileName(code, 'light') : undefined;
  }

  $effect(() => {
    if (issues.length === 0) return;
    untrack(() => {
      const file = ['light', ...locales.map((code) => localeFileName(code, 'light'))].find((name) =>
        fieldsInError.includes(name)
      );
      const id = file
        ? `${fileId(file)}-image-label`
        : fieldsInError.includes('alt')
          ? `${uid}-alt-${ctx.locale}`
          : fieldsInError.includes('href')
            ? `${uid}-href`
            : undefined;
      focusImageField(id);
    });
  });

  function fileId(name: string): string {
    return `${fileIdPrefix}-${slug(name)}`;
  }

  /** The removal of a stored image of the entry, which asks also about the image's dark one when that goes with it; a new entry has none. */
  function removalOf(name: ImageFileName, label: string, removesDark = false): BrandingImageRemoval | undefined {
    if (!entry) return undefined;
    const { id } = entry;
    return {
      options: send('removePartnerLogoImage', () => ({ id, variant: name, expectedVersion: version })),
      text: t('adminApp.branding.partnerLogos.removeImage', { image: label }),
      question: t(
        removesDark
          ? 'adminApp.branding.images.locale.removeWithDarkConfirm'
          : 'adminApp.branding.partnerLogos.removeImageConfirm',
        { image: label }
      ),
      confirmLabel: t('adminApp.branding.partnerLogos.removeConfirmLabel'),
      testId: `branding-partner-logo-remove-${slug(name)}`
    };
  }

  function payloadOf(fields: FormData): BrandingPayload<'savePartnerLogo'> {
    return { id: entry?.id, files: filesOf(fields), alt: altOf(fields), href, expectedVersion: version };
  }

  function handleBlockedSave(): void {
    if (blockedReasonId) document.getElementById(blockedReasonId)?.focus();
  }
</script>

{#snippet otherMessages()}
  <StatusBanner mode="static" tone="error" data-testid="branding-other-issues">
    <IssueList issues={otherIssues} />
  </StatusBanner>
{/snippet}

<fieldset {...concatClass(restProps, 'gap-lg flex min-w-0 flex-col')}>
  <legend class={labelClass}>
    {entry ? t('adminApp.branding.partnerLogos.entry', { position }) : t('adminApp.branding.partnerLogos.new')}
  </legend>

  {#each IMAGE_VARIANTS as variant (variant)}
    {@const label = t(`adminApp.branding.partnerLogos.${variant}`)}
    <BrandingImageField
      scheme={variant}
      {label}
      id={fileId(variant)}
      name={variant}
      form={formId}
      url={(variant === 'light' ? entry?.url : entry?.urlDark) ?? null}
      {accept}
      maxFilesize={PARTNER_LOGO_MAX_BYTES}
      sizeText={fileInfo}
      required={variant === 'light' && !entry}
      needsImage={variant === 'dark' && !entry && !lightChosen
        ? t('adminApp.branding.images.darkNeedsLight')
        : undefined}
      {blockedReasonId}
      error={fieldsInError.includes(variant) ? t('adminApp.branding.errors.imageMissing') : undefined}
      onChange={variant === 'light' ? (value) => (lightChosen = !!value) : undefined}
      testId="branding-partner-logo-file-{variant}"
      removal={variant === 'dark' ? removalOf(variant, label) : undefined} />
  {/each}

  <BrandingLocaleImages
    byLocale={entry?.byLocale ?? {}}
    summary={t('adminApp.branding.partnerLogos.localeImages')}
    lightLabel={(language) => t('adminApp.branding.partnerLogos.localeLight', { language })}
    darkLabel={(language) => t('adminApp.branding.partnerLogos.localeDark', { language })}
    form={formId}
    {accept}
    maxFilesize={PARTNER_LOGO_MAX_BYTES}
    sizeText={fileInfo}
    {blockedReasonId}
    idPrefix={fileIdPrefix}
    testIdPrefix="branding-partner-logo"
    errorFields={fieldsInError}
    removal={({ name, label, removesDark }) => removalOf(name, label, removesDark)} />

  <Input
    type="text-multilingual"
    id="{uid}-alt"
    label={t('adminApp.branding.partnerLogos.alt')}
    info={t('adminApp.branding.partnerLogos.altInfo')}
    error={fieldsInError.includes('alt') ? t('adminApp.branding.errors.alt') : undefined}
    value={altText}
    onChange={(value) => (altText = { ...((value as LocalizedString | null) ?? {}) })}
    containerProps={{ 'data-testid': 'branding-partner-logo-alt' }} />
  {#each locales as code (code)}
    <input type="hidden" name="alt.{code}" form={formId} value={altText[code] ?? ''} />
  {/each}

  <Input
    type="url"
    id="{uid}-href"
    label={t('adminApp.branding.partnerLogos.href')}
    info={t('adminApp.branding.partnerLogos.hrefInfo')}
    error={fieldsInError.includes('href') ? t('adminApp.branding.errors.href') : undefined}
    validate={false}
    commitOn="input"
    value={href}
    onChange={(value) => (href = typeof value === 'string' ? value : '')}
    containerProps={{ 'data-testid': 'branding-partner-logo-href' }} />
  <input type="hidden" name="href" form={formId} value={href} />

  <form
    method="POST"
    id={formId}
    data-save
    use:commandForm={send('savePartnerLogo', payloadOf)}
    aria-busy={pending || undefined}
    class="hidden"
    data-testid="branding-partner-logo-form">
  </form>

  <FormActions
    submitLabel={t('adminApp.branding.partnerLogos.save')}
    form={formId}
    keepShown
    {pending}
    submitDisabled={!!blockedReasonId}
    submitDisabledReasonId={blockedReasonId}
    onDisabledPress={handleBlockedSave}
    cancelLabel={t('adminApp.branding.partnerLogos.cancel')}
    {onCancel}
    {status}
    statusLive={false}
    messages={otherIssues.length > 0 ? otherMessages : undefined}
    submitTestId="branding-partner-logo-save"
    cancelTestId="branding-partner-logo-cancel"
    statusTestId="branding-partner-logo-save-status" />
</fieldset>
