<!--@component

# Admin branding page

The project's colours, font, images, content page heroes and partner logos, in five groups that save and reset independently: Colours (`ColourForm`), Font (`FontForm`), Images (six `ImageSlot`s), Content pages (five page hero `ImageSlot`s) and Partner logos (`PartnerLogoList`). Each group's head says whether the app uses the default or custom values and, while it does not use the default, offers a Reset behind a dialog.

- A caller without the permission sees the forbidden notice and no form; a load that failed says so and shows no group.
- A stored member that does not validate is named in an alert above the groups, and every Save of a group it lies outside of is blocked and described by that alert: saving such a group would write the invalid member back. Saving the group that holds it replaces it.
- Every form is enhanced: its result is announced in the page's one polite live region and shown where the user is. The result of a save stands above its Save, in the kit's sticky save row (`FormActions`), as does that of an image slot's Remove; that of a Reset, and of a partner logo's save or removal that landed, in the group's head; and that of a partner logo's move, or refused removal, under its buttons.
- A write that landed reloads the page's data while focus stays where it was. When nothing holds the focus after a write or a refusal, such as when a Remove removed its image, focus moves to the Save of the same form or slot, or to the group's heading where there is none, such as after a Reset that hid its button.
- A content page hero slot whose stored hero is an emoji, a video or none (set by import) says so in a note; saving an image replaces it.
- A partner logo is saved, moved and removed one entry at a time. After a move, focus stays on the moved entry's same move button, or on its other one when the entry reached an end of the list; a refused partner file is named by its chosen name or its input's label, with the partner logo's types and size limits.
- A refusal over a newer row reloads the data first, so every form then shows the current row and carries its version, and only then shows the changed alert and moves focus to it.
-->

<script lang="ts">
  import { PARTNER_LOGOS_MAX, staticSettings } from '@openvaa/app-shared';
  import { tick } from 'svelte';
  import {
    IMAGE_SLOTS,
    isPageHeroSlot,
    issuesOutsideGroup,
    PAGE_HERO_SLOTS
  } from '#lib/admin/branding/brandingGroups.ts';
  import {
    ColourForm,
    FontForm,
    formatSize,
    imageMaxSizeText,
    ImageSlot,
    imageTypesText,
    PartnerLogoList,
    partnerLogoMaxSizeText,
    partnerLogoTypesText,
    SLOT_LABELS
  } from '#lib/admin/branding/components/index.ts';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { assertTranslationKey } from '#lib/i18n/utils/index.ts';
  import { applyAction, enhance } from '$app/forms';
  import { invalidateAll } from '$app/navigation';
  import type {
    BrandingActionFailure,
    BrandingNotice,
    BrandingPageHeroSummary
  } from '#lib/admin/branding/brandingAction.type.ts';
  import type { BrandingGroup, ImageSlot as ImageSlotName } from '#lib/admin/branding/brandingGroups.ts';
  import type { FormStatus } from '#lib/admin/components/formActions/index.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { SubmitFunction } from '$app/forms';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t } = ctx;

  const uid = $props.id();
  const invalidStoredId = `${uid}-invalid-stored`;
  const changedId = `${uid}-changed`;

  const GROUPS = ['colours', 'font', 'images', 'pages', 'partnerLogos'] as const satisfies ReadonlyArray<BrandingGroup>;

  /** A group the page shows a section for. */
  type ShownGroup = (typeof GROUPS)[number];

  const GROUP_KEYS: Record<
    ShownGroup,
    { title: TranslationKey; reset: TranslationKey; resetConfirm: TranslationKey; resetConfirmLabel: TranslationKey }
  > = {
    colours: {
      title: 'adminApp.branding.colours.title',
      reset: 'adminApp.branding.colours.reset',
      resetConfirm: 'adminApp.branding.colours.resetConfirm',
      resetConfirmLabel: 'adminApp.branding.colours.resetConfirmLabel'
    },
    font: {
      title: 'adminApp.branding.font.title',
      reset: 'adminApp.branding.font.reset',
      resetConfirm: 'adminApp.branding.font.resetConfirm',
      resetConfirmLabel: 'adminApp.branding.font.resetConfirmLabel'
    },
    images: {
      title: 'adminApp.branding.images.title',
      reset: 'adminApp.branding.images.reset',
      resetConfirm: 'adminApp.branding.images.resetConfirm',
      resetConfirmLabel: 'adminApp.branding.images.resetConfirmLabel'
    },
    pages: {
      title: 'adminApp.branding.pages.title',
      reset: 'adminApp.branding.pages.reset',
      resetConfirm: 'adminApp.branding.pages.resetConfirm',
      resetConfirmLabel: 'adminApp.branding.pages.resetConfirmLabel'
    },
    partnerLogos: {
      title: 'adminApp.branding.partnerLogos.title',
      reset: 'adminApp.branding.partnerLogos.reset',
      resetConfirm: 'adminApp.branding.partnerLogos.resetConfirm',
      resetConfirmLabel: 'adminApp.branding.partnerLogos.resetConfirmLabel'
    }
  };

  const NOTICE_KEYS: Record<BrandingNotice, TranslationKey> = {
    coloursSaved: 'adminApp.branding.notices.coloursSaved',
    fontSaved: 'adminApp.branding.notices.fontSaved',
    imageSaved: 'adminApp.branding.notices.imageSaved',
    imageRemoved: 'adminApp.branding.notices.imageRemoved',
    resetColours: 'adminApp.branding.notices.resetColours',
    resetFont: 'adminApp.branding.notices.resetFont',
    resetImages: 'adminApp.branding.notices.resetImages',
    partnerLogoSaved: 'adminApp.branding.notices.partnerLogoSaved',
    partnerLogoMoved: 'adminApp.branding.notices.partnerLogoMoved',
    partnerLogoRemoved: 'adminApp.branding.notices.partnerLogoRemoved',
    resetPartnerLogos: 'adminApp.branding.notices.resetPartnerLogos',
    pageHeroSaved: 'adminApp.branding.notices.pageHeroSaved',
    pageHeroRemoved: 'adminApp.branding.notices.pageHeroRemoved',
    resetPages: 'adminApp.branding.notices.resetPages'
  };

  const HERO_TYPE_KEYS: Record<'emoji' | 'video' | 'none', TranslationKey> = {
    emoji: 'adminApp.branding.pages.heroTypes.emoji',
    video: 'adminApp.branding.pages.heroTypes.video',
    none: 'adminApp.branding.pages.heroTypes.none'
  };

  const FONT_FILE_LABELS: Record<string, TranslationKey> = {
    regular: 'adminApp.branding.font.files.regular',
    bold: 'adminApp.branding.font.files.bold',
    italic: 'adminApp.branding.font.files.italic',
    boldItalic: 'adminApp.branding.font.files.boldItalic'
  };

  const IMAGE_VARIANT_LABELS: Record<string, TranslationKey> = {
    light: 'adminApp.branding.images.chooseLight',
    dark: 'adminApp.branding.images.chooseDark'
  };

  /** The partner logo actions, each of which saves one entry of the list. */
  const PARTNER_ACTIONS = ['savePartnerLogo', 'movePartnerLogo', 'removePartnerLogo', 'removePartnerLogoImage'];

  /** The largest font file the server takes. */
  const FONT_MAX_SIZE = { amount: 2, unit: 'megabyte' } as const;

  /** The editor's data, or `undefined` while the page shows the forbidden or load-failed state. */
  const editor = $derived(data.mayEdit && !data.loadFailed ? data : undefined);

  /** The latest result: announced by the page's one live region and shown at its `place`. Raw, so each result is told from the last by identity. */
  let status = $state.raw<(FormStatus & { place?: string }) | null>(null);
  /** Whether the last refusal was over a newer row; cleared by the next save that lands. */
  let changed = $state(false);
  /** The form being submitted: its action, and an image save's slot or a partner logo's id (`new` for a new one). */
  let submitting = $state<string | null>(null);
  /** Counted up to draw a group's forms afresh from the reloaded data. */
  let generations = $state<Record<BrandingGroup, number>>({
    colours: 0,
    font: 0,
    images: 0,
    partnerLogos: 0,
    pages: 0
  });

  let resetForms = $state<Partial<Record<BrandingGroup, HTMLFormElement>>>({});
  let resetDialogs = $state<Partial<Record<BrandingGroup, ConfirmDialog>>>({});

  const hasStoredOverrides = $derived(
    !!editor?.customized.colours &&
      Object.entries(editor.colours).some(
        ([name, value]) =>
          value !== '' &&
          (name.startsWith('light.overrides.') ||
            (editor.colours.darkMode === 'custom' && name.startsWith('dark.overrides.')))
      )
  );

  const fontState = $derived.by(() => {
    const font = editor?.font;
    if (!font) return t('adminApp.branding.font.current.default');
    if (font.source === 'upload')
      return t('adminApp.branding.font.current.upload', { count: font.faces, family: font.family });
    return t('adminApp.branding.font.current.stylesheet', { family: font.family, host: hostOf(font.stylesheetUrl) });
  });

  function hostOf(url: string): string {
    try {
      return new URL(url).host;
    } catch {
      return url;
    }
  }

  /** The id of the alert that blocks the group's Save, while a stored member outside the group is invalid. */
  function blockedReasonOf(group: BrandingGroup): string | undefined {
    return editor && issuesOutsideGroup(editor.invalidMembers, group).length > 0 ? invalidStoredId : undefined;
  }

  function headingId(group: BrandingGroup): string {
    return `${uid}-${group}`;
  }

  /** The place of the results of a group's Reset, in the group's head. */
  function headPlace(group: BrandingGroup): string {
    return `head:${group}`;
  }

  /** The place of the results of an image slot's save and removals. */
  function imagePlace(slot: unknown): string {
    return `image:${slot}`;
  }

  /** The place of the results of a partner logo's save and actions, by its id or `new`. */
  function partnerPlace(id: unknown): string {
    return `partner:${typeof id === 'string' && id ? id : 'new'}`;
  }

  /** Where the results of a submitted form are shown. */
  function placeOf(action: string, group: BrandingGroup | undefined, formData: FormData): string {
    if (PARTNER_ACTIONS.includes(action)) return partnerPlace(formData.get('id'));
    if (action === 'reset' && group) return headPlace(group);
    return group === 'images' || group === 'pages' ? imagePlace(formData.get('slot')) : action;
  }

  /** The latest result, if it is shown at `place`. */
  function statusAt(place: string): FormStatus | undefined {
    return status?.place === place ? status : undefined;
  }

  /** Announce a result and show it at `place`, or only announce it when none is given. */
  function announce(message: string, { error = false, place }: { error?: boolean; place?: string } = {}): void {
    status = { message, tone: error ? 'error' : 'success', place };
  }

  /** Whether nothing on the page holds the focus, as after its element was disabled or removed. */
  function focusIsLost(): boolean {
    const focused = document.activeElement;
    return !focused || focused === document.body || !focused.isConnected;
  }

  /** The Save of the form, or of the image slot or partner logo, that a submitted form belongs to. */
  function saveButtonOf(form: HTMLFormElement): HTMLElement | null {
    if (!form.isConnected) return null;
    return (form.closest('fieldset') ?? form).querySelector<HTMLElement>('button[type="submit"]');
  }

  /** Announce a refusal, show it at `place`, and give a lost focus to the Save of the form's place. */
  async function refuse(message: string, place: string, form: HTMLFormElement): Promise<void> {
    announce(message, { error: true, place });
    await tick();
    if (focusIsLost()) saveButtonOf(form)?.focus();
  }

  /** The group a submitted form saves. */
  function groupOf(action: string, formData: FormData): BrandingGroup | undefined {
    if (action === 'saveColours') return 'colours';
    if (action === 'saveFont') return 'font';
    if (action === 'saveImage' || action === 'removeImage') return 'images';
    if (action === 'savePageHero' || action === 'removePageHero') return 'pages';
    if (PARTNER_ACTIONS.includes(action)) return 'partnerLogos';
    const group = formData.get('group');
    return GROUPS.find((each) => each === group);
  }

  function isImageSlot(value: unknown): value is ImageSlotName {
    return (IMAGE_SLOTS as ReadonlyArray<unknown>).includes(value);
  }

  /** The note of a page hero slot whose stored hero is not an image, set by import. */
  function heroNote({ heroType }: BrandingPageHeroSummary): string | undefined {
    if (!heroType || heroType === 'image') return undefined;
    return t('adminApp.branding.pages.heroType', { type: t(HERO_TYPE_KEYS[heroType]) });
  }

  /** The name of a refused file: the chosen file's own, else its input's label. */
  function fileName(file: string | undefined, formData: FormData, action: string): string {
    if (!file) return '';
    const posted = formData.get(file);
    if (posted instanceof File && posted.name) return posted.name;
    if (PARTNER_ACTIONS.includes(action)) return partnerFileLabel(file);
    const label = FONT_FILE_LABELS[file] ?? IMAGE_VARIANT_LABELS[file];
    return label ? t(label) : file;
  }

  /** The label of a partner logo's file input: `light`, `dark`, or `locale.<code>.light` or `.dark`. */
  function partnerFileLabel(file: string): string {
    if (file === 'light') return t('adminApp.branding.partnerLogos.light');
    if (file === 'dark') return t('adminApp.branding.partnerLogos.dark');
    const match = /^locale\.([^.]+)\.(light|dark)$/.exec(file);
    if (!match || !staticSettings.supportedLocales.some(({ code }) => code === match[1])) return file;
    const language = t(assertTranslationKey(`lang.${match[1]}`));
    return t(
      match[2] === 'light' ? 'adminApp.branding.partnerLogos.localeLight' : 'adminApp.branding.partnerLogos.localeDark',
      { language }
    );
  }

  /** Whether the posted file is an SVG, whose partner logo limit is lower. */
  function isSvgFile(file: string | undefined, formData: FormData): boolean {
    const posted = file ? formData.get(file) : null;
    return posted instanceof File && (posted.type === 'image/svg+xml' || /\.svg$/i.test(posted.name));
  }

  /** The sentence saying why an action was refused. */
  function refusalText(
    body: BrandingActionFailure | undefined,
    status: number,
    formData: FormData,
    action: string
  ): string {
    switch (body?.type) {
      case 'forbidden':
        return t('adminApp.branding.refusals.forbidden');
      case 'invalid':
        return t('adminApp.branding.refusals.invalid');
      case 'contrast':
        return t('adminApp.branding.refusals.contrast');
      case 'invalidStored':
        return t('adminApp.branding.refusals.invalidStored');
      case 'file': {
        const file = fileName(body.file, formData, action);
        const slot = isImageSlot(body.slot) || isPageHeroSlot(body.slot) ? body.slot : undefined;
        const partner = PARTNER_ACTIONS.includes(action);
        switch (body.reason) {
          case 'fileType':
            return t('adminApp.branding.refusals.fileType', {
              file,
              types: partner ? partnerLogoTypesText(ctx.locale) : slot ? imageTypesText(slot, ctx.locale) : 'WOFF2'
            });
          case 'fileSize':
            return t('adminApp.branding.refusals.fileSize', {
              file,
              size: partner
                ? partnerLogoMaxSizeText(ctx.locale, isSvgFile(body.file, formData))
                : slot
                  ? imageMaxSizeText(slot, ctx.locale)
                  : formatSize(FONT_MAX_SIZE, ctx.locale)
            });
          case 'svgUnsafe':
            return t('adminApp.branding.refusals.svgUnsafe', { file });
          case 'fontFile':
            return t('adminApp.branding.refusals.fontFile', { file });
          case 'fontWeights':
            return t('adminApp.branding.refusals.fontWeights');
          case 'stylesheetUrl':
            return t('adminApp.branding.refusals.stylesheetUrl');
        }
        return t('adminApp.branding.refusals.invalid');
      }
    }
    if (status === 401 || status === 403) return t('adminApp.branding.refusals.forbidden');
    if (status === 400) return t('adminApp.branding.refusals.invalid');
    return t('adminApp.branding.refusals.failure');
  }

  /** Empty a saved form's file inputs, including those tied to it by its id, and with `notify` tell each of the change. An image `Input` is not told, because it reads an empty change as an invalid file; the reloaded data gives it the stored image. */
  function clearFiles(form: HTMLFormElement, notify: boolean): void {
    for (const element of form.elements) {
      if (element instanceof HTMLInputElement && element.type === 'file' && element.value !== '') {
        element.value = '';
        if (notify) element.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  }

  /** The enhance callback of every form on the page. */
  function submit({ action, formData }: Parameters<SubmitFunction>[0]): ReturnType<SubmitFunction> {
    status = null;
    const name = action.search.replace(/^\?\//, '');
    const group = groupOf(name, formData);
    const slot = formData.get('slot');
    const partnerId = formData.get('id');
    const place = placeOf(name, group, formData);
    submitting =
      name === 'saveImage' || name === 'savePageHero'
        ? `${name}:${slot}`
        : name === 'savePartnerLogo'
          ? `${name}:${typeof partnerId === 'string' && partnerId ? partnerId : 'new'}`
          : name === 'movePartnerLogo' || name === 'removePartnerLogo'
            ? `${name}:${partnerId}`
            : name;
    const moved =
      name === 'movePartnerLogo' && typeof partnerId === 'string'
        ? { id: partnerId, direction: formData.get('direction') === 'up' ? 'up' : 'down' }
        : undefined;
    return async ({ result, formElement }) => {
      submitting = null;
      if (result.type === 'redirect') return applyAction(result);
      if (result.status === 413) return refuse(t('adminApp.branding.refusals.tooLarge'), place, formElement);
      if (result.type === 'error') return refuse(t('adminApp.branding.refusals.failure'), place, formElement);

      if (result.type === 'success') {
        changed = false;
        if (name === 'saveFont' || name === 'saveImage' || name === 'savePageHero')
          clearFiles(formElement, name === 'saveFont');
        await invalidateAll();
        if ((name === 'reset' || name === 'savePartnerLogo') && group) generations[group]++;
        const notice = result.data?.notice as BrandingNotice | undefined;
        const noticeKey = notice && Object.hasOwn(NOTICE_KEYS, notice) ? NOTICE_KEYS[notice] : undefined;
        if (noticeKey) {
          const namesSlot =
            (notice === 'imageSaved' && isImageSlot(slot)) ||
            ((notice === 'pageHeroSaved' || notice === 'pageHeroRemoved') && isPageHeroSlot(slot));
          announce(namesSlot ? t(noticeKey, { slot: t(SLOT_LABELS[slot].name) }) : t(noticeKey), {
            // The saved form has closed and the removed entry is gone, so their result is shown in the group's head, where focus goes.
            place: name === 'savePartnerLogo' || name === 'removePartnerLogo' ? headPlace('partnerLogos') : place
          });
        }
        await tick();
        if (moved) focusMoved(moved.id, moved.direction);
        if (group && focusIsLost()) (saveButtonOf(formElement) ?? document.getElementById(headingId(group)))?.focus();
        return;
      }

      const body = result.data as BrandingActionFailure | undefined;
      // A refusal over a newer row reloads the page's data and is shown only then, so by the time it is shown every form shows the current row and carries its version.
      if (body?.type === 'changed') {
        try {
          await invalidateAll();
        } finally {
          for (const each of GROUPS) generations[each]++;
          changed = true;
          announce(t('adminApp.branding.changed'), { error: true });
          await tick();
          document.getElementById(changedId)?.focus();
        }
        return;
      }
      return refuse(refusalText(body, result.status, formData, name), place, formElement);
    };
  }

  /** Focus the moved entry's move button of the direction it moved, or its other one when the entry reached that end. */
  function focusMoved(id: string, direction: string): void {
    const entry = [...document.querySelectorAll<HTMLElement>('[data-partner-id]')].find(
      (element) => element.dataset.partnerId === id
    );
    const other = direction === 'up' ? 'down' : 'up';
    (
      entry?.querySelector<HTMLElement>(`[data-testid="branding-partner-logo-${direction}"]`) ??
      entry?.querySelector<HTMLElement>(`[data-testid="branding-partner-logo-${other}"]`)
    )?.focus();
  }
</script>

{#snippet groupHead(group: ShownGroup, state: string, customized: boolean)}
  <h2 id={headingId(group)} tabindex="-1">{t(GROUP_KEYS[group].title)}</h2>
  <div class="gap-sm flex flex-wrap items-center justify-between">
    <p class="text-secondary text-sm" data-testid="branding-{group}-state">{state}</p>
    {#if customized && editor}
      <!-- The form holds no button: the dialog outside it submits it. -->
      <form method="POST" action="?/reset" use:enhance={submit} bind:this={resetForms[group]} class="hidden">
        <input type="hidden" name="group" value={group} />
        <input type="hidden" name="expectedVersion" value={editor.version ?? ''} />
      </form>
      <Button
        variant="secondary"
        color="warning"
        icon="trash"
        text={t(GROUP_KEYS[group].reset)}
        onclick={() => resetDialogs[group]?.openModal()}
        data-testid="branding-reset-{group}" />
      <!-- bind: keep — resetDialogs holds one ref per group; read in the trigger's handler -->
      <ConfirmDialog
        bind:this={resetDialogs[group]}
        destructive
        title={t(GROUP_KEYS[group].resetConfirm)}
        confirmLabel={t(GROUP_KEYS[group].resetConfirmLabel)}
        onConfirm={() => resetForms[group]?.requestSubmit()} />
    {/if}
  </div>
  {@const headStatus = statusAt(headPlace(group))}
  {#if headStatus}
    <StatusBanner
      mode="static"
      dismissible
      tone={headStatus.tone}
      message={headStatus.message}
      dismissKey={headStatus}
      focusAfterDismiss={() => document.getElementById(headingId(group))}
      data-testid="branding-{group}-head-status" />
  {/if}
{/snippet}

<AdminPage title={t('adminApp.branding.title')}>
  {#snippet ingress()}
    <p>{t('adminApp.branding.intro')}</p>
  {/snippet}

  <!-- Outside every `{#key}`, so a result is announced also when its form is drawn afresh. The copy at the result's place is not a live region. -->
  <div class="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="branding-status">
    {status?.message ?? ''}
  </div>

  {#if !data.mayEdit}
    <StatusBanner
      mode="alert"
      tone="error"
      dismissible={false}
      message={t('adminApp.branding.refusals.forbidden')}
      data-testid="branding-forbidden" />
  {:else if !editor}
    <StatusBanner
      mode="alert"
      tone="error"
      dismissible={false}
      message={t('adminApp.branding.loadFailed')}
      data-testid="branding-load-failed" />
  {:else}
    {#if editor.invalidMembers.length > 0}
      <StatusBanner
        id={invalidStoredId}
        mode="alert"
        tone="warning"
        tabindex={-1}
        message={t('adminApp.branding.refusals.invalidStored')}
        data-testid="branding-invalid-stored">
        <ul class="ps-lg list-disc">
          {#each editor.invalidMembers as { path, message }, index (index)}
            <li>{t('adminApp.branding.refusals.invalidMember', { member: path, problem: message })}</li>
          {/each}
        </ul>
      </StatusBanner>
    {/if}

    {#if changed}
      <StatusBanner
        id={changedId}
        mode="alert"
        tone="warning"
        tabindex={-1}
        message={t('adminApp.branding.changed')}
        data-testid="branding-changed" />
    {/if}

    <div class="gap-xl flex flex-col">
      <section aria-labelledby={headingId('colours')} class="gap-lg flex flex-col" data-testid="branding-colours">
        {@render groupHead(
          'colours',
          t(
            editor.customized.colours
              ? 'adminApp.branding.colours.current.custom'
              : 'adminApp.branding.colours.current.default'
          ),
          editor.customized.colours
        )}
        {#key generations.colours}
          <ColourForm
            values={editor.colours}
            {hasStoredOverrides}
            pending={submitting === 'saveColours'}
            version={editor.version}
            blockedReasonId={blockedReasonOf('colours')}
            status={statusAt('saveColours')}
            method="POST"
            action="?/saveColours"
            {@attach (form) => enhance(form, submit).destroy} />
        {/key}
      </section>

      <section aria-labelledby={headingId('font')} class="gap-lg flex flex-col" data-testid="branding-font">
        {@render groupHead('font', fontState, editor.customized.font)}
        {#key generations.font}
          <FontForm
            font={editor.font}
            pending={submitting === 'saveFont'}
            version={editor.version}
            blockedReasonId={blockedReasonOf('font')}
            status={statusAt('saveFont')}
            {submit} />
        {/key}
      </section>

      <section aria-labelledby={headingId('images')} class="gap-lg flex flex-col" data-testid="branding-images">
        {@render groupHead(
          'images',
          t(
            editor.customized.images
              ? 'adminApp.branding.images.current.custom'
              : 'adminApp.branding.images.current.default'
          ),
          editor.customized.images
        )}
        {#key generations.images}
          {#each IMAGE_SLOTS as imageSlot (imageSlot)}
            <ImageSlot
              {imageSlot}
              current={editor.images[imageSlot]}
              pending={submitting === `saveImage:${imageSlot}`}
              version={editor.version}
              blockedReasonId={blockedReasonOf('images')}
              status={statusAt(imagePlace(imageSlot))}
              {submit} />
          {/each}
        {/key}
      </section>

      <section aria-labelledby={headingId('pages')} class="gap-lg flex flex-col" data-testid="branding-pages">
        {@render groupHead(
          'pages',
          t(
            editor.customized.pages
              ? 'adminApp.branding.pages.current.custom'
              : 'adminApp.branding.pages.current.default'
          ),
          editor.customized.pages
        )}
        <p class="text-secondary text-sm">{t('adminApp.branding.pages.intro')}</p>
        {#key generations.pages}
          {#each PAGE_HERO_SLOTS as heroSlot (heroSlot)}
            <ImageSlot
              imageSlot={heroSlot}
              current={editor.pageHeroes[heroSlot]}
              note={heroNote(editor.pageHeroes[heroSlot])}
              pending={submitting === `savePageHero:${heroSlot}`}
              version={editor.version}
              blockedReasonId={blockedReasonOf('pages')}
              status={statusAt(imagePlace(heroSlot))}
              {submit} />
          {/each}
        {/key}
      </section>

      <section
        aria-labelledby={headingId('partnerLogos')}
        class="gap-lg flex flex-col"
        data-testid="branding-partner-logos">
        {@render groupHead(
          'partnerLogos',
          editor.customized.partnerLogos
            ? t('adminApp.branding.partnerLogos.current.custom', { count: editor.partnerLogos.length })
            : t('adminApp.branding.partnerLogos.current.default'),
          editor.customized.partnerLogos
        )}
        <p class="text-secondary text-sm">{t('adminApp.branding.partnerLogos.info')}</p>
        {#key generations.partnerLogos}
          <PartnerLogoList
            entries={editor.partnerLogos}
            version={editor.version}
            {submitting}
            blockedReasonId={blockedReasonOf('partnerLogos')}
            statusOf={(id) => statusAt(partnerPlace(id))}
            {submit}
            max={PARTNER_LOGOS_MAX} />
        {/key}
      </section>
    </div>
  {/if}
</AdminPage>
