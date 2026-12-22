<!--@component

# Admin branding page

The project's colours, font, images, content page heroes and partner logos, in five groups that save and reset independently: Colours (`ColourForm`), Font (`FontForm`), Images (six `ImageSlot`s), Content pages (five page hero `ImageSlot`s) and Partner logos (`PartnerLogoList`). Each group's head says whether the app uses the default or custom values and, while it does not use the default, offers a Reset behind a dialog.

- A caller without the permission sees the forbidden notice and no form; a load that failed says so and shows no group.
- A stored member that does not validate is named in an alert above the groups, and every Save of a group it lies outside of is blocked and described by that alert: saving such a group would write the invalid member back. Saving the group that holds it replaces it.
- Every form is enhanced: its result is announced in the page's polite status line, and a write that landed reloads the page's data while focus stays where it was. When the focused control is gone, such as a Reset that hid its button or a Remove that removed its image, focus moves to the group's heading.
- A content page hero slot whose stored hero is an emoji, a video or none (set by import) says so in a note; saving an image replaces it.
- A partner logo is saved, moved and removed one entry at a time. After a move, focus stays on the moved entry's same move button, or on its other one when the entry reached an end of the list; a refused partner file is named by its chosen name or its input's label, with the partner logo's types and size limits.
- A refusal over a newer row reloads the data first, so every form then shows the current row and carries its version, and only then shows the changed alert and moves focus to it.
-->

<script lang="ts">
  import { PARTNER_LOGOS_MAX, staticSettings } from '@openvaa/app-shared';
  import { tick } from 'svelte';
  import { MainContent } from '#layouts/main/index.ts';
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
  import type { TranslationKey } from '#types/index.ts';
  import type { SubmitFunction } from '$app/forms';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t } = ctx;

  const uid = $props.id();
  const invalidStoredId = `${uid}-invalid-stored`;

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

  /** The latest result, as the status line announces it. */
  let status = $state<{ text: string; error: boolean } | null>(null);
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

  let changedAlert = $state<HTMLElement | undefined>();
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

  function announce(key: TranslationKey, error = false, params?: Record<string, unknown>): void {
    status = { text: params ? t(key, params) : t(key), error };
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

  /** Announce a refused action. */
  function announceRefusal(
    body: BrandingActionFailure | undefined,
    status: number,
    formData: FormData,
    action: string
  ): void {
    switch (body?.type) {
      case 'forbidden':
        return announce('adminApp.branding.refusals.forbidden', true);
      case 'invalid':
        return announce('adminApp.branding.refusals.invalid', true);
      case 'contrast':
        return announce('adminApp.branding.refusals.contrast', true);
      case 'invalidStored':
        return announce('adminApp.branding.refusals.invalidStored', true);
      case 'file': {
        const file = fileName(body.file, formData, action);
        const slot = isImageSlot(body.slot) || isPageHeroSlot(body.slot) ? body.slot : undefined;
        const partner = PARTNER_ACTIONS.includes(action);
        switch (body.reason) {
          case 'fileType':
            return announce('adminApp.branding.refusals.fileType', true, {
              file,
              types: partner ? partnerLogoTypesText(ctx.locale) : slot ? imageTypesText(slot, ctx.locale) : 'WOFF2'
            });
          case 'fileSize':
            return announce('adminApp.branding.refusals.fileSize', true, {
              file,
              size: partner
                ? partnerLogoMaxSizeText(ctx.locale, isSvgFile(body.file, formData))
                : slot
                  ? imageMaxSizeText(slot, ctx.locale)
                  : formatSize(FONT_MAX_SIZE, ctx.locale)
            });
          case 'svgUnsafe':
            return announce('adminApp.branding.refusals.svgUnsafe', true, { file });
          case 'fontFile':
            return announce('adminApp.branding.refusals.fontFile', true, { file });
          case 'fontWeights':
            return announce('adminApp.branding.refusals.fontWeights', true);
          case 'stylesheetUrl':
            return announce('adminApp.branding.refusals.stylesheetUrl', true);
        }
        return announce('adminApp.branding.refusals.invalid', true);
      }
    }
    if (status === 401 || status === 403) return announce('adminApp.branding.refusals.forbidden', true);
    if (status === 400) return announce('adminApp.branding.refusals.invalid', true);
    announce('adminApp.branding.refusals.failure', true);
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
      if (result.status === 413) return announce('adminApp.branding.refusals.tooLarge', true);
      if (result.type === 'error') return announce('adminApp.branding.refusals.failure', true);

      if (result.type === 'success') {
        changed = false;
        if (name === 'saveFont' || name === 'saveImage' || name === 'savePageHero')
          clearFiles(formElement, name === 'saveFont');
        await invalidateAll();
        if ((name === 'reset' || name === 'savePartnerLogo') && group) generations[group]++;
        const notice = result.data?.notice as BrandingNotice | undefined;
        const noticeKey = notice && Object.hasOwn(NOTICE_KEYS, notice) ? NOTICE_KEYS[notice] : undefined;
        if (noticeKey)
          announce(
            noticeKey,
            false,
            (notice === 'imageSaved' && isImageSlot(slot)) ||
              ((notice === 'pageHeroSaved' || notice === 'pageHeroRemoved') && isPageHeroSlot(slot))
              ? { slot: t(SLOT_LABELS[slot].name) }
              : undefined
          );
        await tick();
        if (moved) focusMoved(moved.id, moved.direction);
        const focused = document.activeElement;
        if (group && (!focused || focused === document.body || !focused.isConnected))
          document.getElementById(headingId(group))?.focus();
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
          announce('adminApp.branding.changed', true);
          await tick();
          changedAlert?.focus();
        }
        return;
      }
      announceRefusal(body, result.status, formData, name);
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
{/snippet}

<MainContent title={t('adminApp.branding.title')}>
  <div class="gap-lg flex w-full flex-col">
    <p class="text-secondary">{t('adminApp.branding.intro')}</p>

    <p role="status" aria-live="polite" class={status?.error ? 'text-error' : ''} data-testid="branding-status">
      {status?.text ?? ''}
    </p>

    {#if !data.mayEdit}
      <p class="text-error" role="alert" data-testid="branding-forbidden">
        {t('adminApp.branding.refusals.forbidden')}
      </p>
    {:else if !editor}
      <p class="text-error" role="alert" data-testid="branding-load-failed">{t('adminApp.branding.loadFailed')}</p>
    {:else}
      {#if editor.invalidMembers.length > 0}
        <div
          id={invalidStoredId}
          role="alert"
          tabindex="-1"
          class="bg-warning text-warning-content rounded-lg p-16"
          data-testid="branding-invalid-stored">
          <p>{t('adminApp.branding.refusals.invalidStored')}</p>
          <ul class="mt-sm list-disc ps-20">
            {#each editor.invalidMembers as { path, message }, index (index)}
              <li>{t('adminApp.branding.refusals.invalidMember', { member: path, problem: message })}</li>
            {/each}
          </ul>
        </div>
      {/if}

      {#if changed}
        <div
          role="alert"
          tabindex="-1"
          bind:this={changedAlert}
          class="text-warning-content bg-warning p-md rounded-lg"
          data-testid="branding-changed">
          {t('adminApp.branding.changed')}
        </div>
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
              {submit}
              max={PARTNER_LOGOS_MAX} />
          {/key}
        </section>
      </div>
    {/if}
  </div>
</MainContent>
