<!--@component

# Admin branding page

The project's colours, font, images, content page heroes and partner logos, in five groups that save and reset independently: Colours (`ColorForm`), Font (`FontForm`), Images (six `ImageSlotForm`s), Content pages (five page hero `ImageSlotForm`s) and Partner logos (`PartnerLogoList`). Each group's head says whether the app uses the default or custom values and, while it does not use the default, offers a Reset behind a dialog.

- A caller without the permission sees the forbidden notice and no form; a load that failed says so and shows no group.
- A stored member that does not validate is named in an alert above the groups, and every Save, image Remove and Reset of a group it lies outside of is blocked and described by that alert: writing such a group would write the invalid member back. Saving the group that holds it replaces it.
- Every form is enhanced: its result is announced in the page's one polite live region and shown where the user is. The result of a save stands above its Save, in the kit's sticky save row (`FormActions`), as does that of an image slot's Remove; that of a Reset, and of a partner logo's save or removal that landed, in the group's head; and that of a partner logo's move, or refused removal, under its buttons.
- A write that landed reloads the page's data while focus stays where it was. When nothing holds the focus after a write or a refusal, such as when a Remove removed its image, focus moves to the Save of the same form or slot, or to the group's heading where there is none, such as after a Reset that hid its button.
- A content page hero slot whose stored hero is an emoji, a video or none (set by import) says so in a note; saving an image replaces it.
- The validation issues of a refused save are shown at the fields they concern, the first of which takes focus; one that concerns no field of the form is listed above its Save.
- **Leaving:** while a save form differs from what it held when it was drawn or last saved, a navigation away is held by a dialog. Cancel keeps everything and focuses the Save of the first changed form; Leave without saving goes on. Closing or reloading the tab uses the browser's own prompt, and Log out asks about the unsaved changes first.
- Each save, move, removal and reset that lands sends `adminBranding_saved` with its group and action, and nothing of what was saved.
- A partner logo is saved, moved and removed one entry at a time. After a move, focus stays on the moved entry's same move button, or on its other one when the entry reached an end of the list; a refused partner file is named by its chosen name or its input's label, with the partner logo's types and size limits.
- A refusal over a newer row reloads the data first, so every form then shows the current row and carries its version, and only then shows the changed alert and moves focus to it.
-->

<script lang="ts">
  import { PARTNER_LOGOS_MAX } from '@openvaa/app-shared';
  import { tick } from 'svelte';
  import {
    IMAGE_SLOTS,
    isImageSlot,
    isPageHeroSlot,
    issuesOutsideGroup,
    PAGE_HERO_SLOTS
  } from '#lib/admin/branding/brandingGroups.ts';
  import {
    ColorForm,
    FontForm,
    ImageSlotForm,
    IssueList,
    PartnerLogoList,
    SLOT_LABELS
  } from '#lib/admin/branding/components/index.ts';
  import { PARTNER_ACTIONS, refusalText } from '#lib/admin/branding/refusalText.ts';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { holdUnsavedNavigation } from '#lib/components/preventNavigation/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { applyAction, enhance } from '$app/forms';
  import { invalidateAll } from '$app/navigation';
  import type { CustomizationValidationIssue } from '@openvaa/app-shared';
  import type {
    BrandingActionFailure,
    BrandingNotice,
    BrandingPageHeroSummary
  } from '#lib/admin/branding/brandingAction.type.ts';
  import type { BrandingGroup } from '#lib/admin/branding/brandingGroups.ts';
  import type { FormStatus } from '#lib/admin/components/formActions/index.ts';
  import type { HeldLeave } from '#lib/components/preventNavigation/index.ts';
  import type { SubmitFunction } from '$app/forms';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t } = ctx;

  const uid = $props.id();
  const invalidStoredId = `${uid}-invalid-stored`;
  const changedId = `${uid}-changed`;

  const GROUPS = ['colors', 'font', 'images', 'pages', 'partnerLogos'] as const satisfies ReadonlyArray<BrandingGroup>;

  /** The editor's data, or `undefined` while the page shows the forbidden or load-failed state. */
  const editor = $derived(data.mayEdit && !data.loadFailed ? data : undefined);

  /** A result, the place it is shown at and, for a refused save, the validation issues shown in the form there. */
  type PlacedStatus = FormStatus & { place?: string; issues?: ReadonlyArray<CustomizationValidationIssue> };

  /** The latest result: announced by the page's one live region and shown at its `place`. Raw, so each result is told from the last by identity. */
  let status = $state.raw<PlacedStatus | null>(null);
  /** Whether the last refusal was over a newer row; cleared by the next save that lands. */
  let changed = $state(false);
  /** The form being submitted: its action, and an image save's slot or a partner logo's id (`new` for a new one). */
  let submitting = $state<string | null>(null);
  /** Counted up to draw a group's forms afresh from the reloaded data. */
  let generations = $state<Record<BrandingGroup, number>>({
    colors: 0,
    font: 0,
    images: 0,
    partnerLogos: 0,
    pages: 0
  });

  let resetForms = $state<Partial<Record<BrandingGroup, HTMLFormElement>>>({});
  let resetDialogs = $state<Partial<Record<BrandingGroup, ConfirmDialog>>>({});

  const hasStoredOverrides = $derived(
    !!editor?.customized.colors &&
      Object.entries(editor.colors).some(
        ([name, value]) =>
          value !== '' &&
          (name.startsWith('light.overrides.') ||
            (editor.colors.darkMode === 'custom' && name.startsWith('dark.overrides.')))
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

  /** The id of the alert that blocks what writes the group, its Reset included, while a stored member outside the group is invalid. */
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

  /** The validation issues of the latest refusal, if it is shown at `place`. */
  function issuesAt(place: string): ReadonlyArray<CustomizationValidationIssue> | undefined {
    return status?.place === place ? status.issues : undefined;
  }

  /** Announce a result and show it at `place`, or only announce it when none is given. */
  function announce(
    message: string,
    { error = false, place, issues }: { error?: boolean } & Pick<PlacedStatus, 'place' | 'issues'> = {}
  ): void {
    status = { message, tone: error ? 'error' : 'success', place, issues };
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

  /** Announce a refusal, show it and its issues at `place`, and give a lost focus to the Save of the form's place. */
  async function refuse(
    message: string,
    place: string,
    form: HTMLFormElement,
    issues?: ReadonlyArray<CustomizationValidationIssue>
  ): Promise<void> {
    announce(message, { error: true, place, issues });
    await tick();
    if (focusIsLost()) saveButtonOf(form)?.focus();
  }

  /** The group a submitted form saves. */
  function groupOf(action: string, formData: FormData): BrandingGroup | undefined {
    if (action === 'saveColors') return 'colors';
    if (action === 'saveFont') return 'font';
    if (action === 'saveImage' || action === 'removeImage') return 'images';
    if (action === 'savePageHero' || action === 'removePageHero') return 'pages';
    if (PARTNER_ACTIONS.includes(action)) return 'partnerLogos';
    const group = formData.get('group');
    return GROUPS.find((each) => each === group);
  }

  /** The note of a page hero slot whose stored hero is not an image, set by import. */
  function heroNote({ heroType }: BrandingPageHeroSummary): string | undefined {
    if (!heroType || heroType === 'image') return undefined;
    return t(`adminApp.branding.pages.heroNote.${heroType}`);
  }

  /** The issues of a refusal that a form shows at its fields. A refused stylesheet URL is one at its own field. */
  function issuesOf(body: BrandingActionFailure | undefined): ReadonlyArray<CustomizationValidationIssue> | undefined {
    if (body?.type === 'invalid') return body.issues;
    if (body?.type === 'fontSource' && body.reason === 'stylesheetUrl')
      return [{ path: 'font.stylesheetUrl', message: '' }];
    return undefined;
  }

  /** What each save form held when it was drawn or last saved, see {@link editsOf}. */
  const baselines = new WeakMap<HTMLFormElement, string>();
  /** The forms whose edits a leave would lose. */
  const SAVE_FORMS = 'form[action^="?/save"]';

  /** A save form's fields as they would be posted, serialized: a file by its name and size, without the empty fields and the version the form was loaded with. */
  function editsOf(form: HTMLFormElement): string {
    return JSON.stringify(
      [...new FormData(form)]
        .filter(
          ([name, value]) => name !== 'expectedVersion' && (value instanceof File ? value.size > 0 : value !== '')
        )
        .map(([name, value]) => [name, value instanceof File ? `${value.name}:${value.size}` : value])
    );
  }

  /** Attached to each save form or its fieldset: record what the form holds once it has rendered. */
  function recordWhenDrawn(node: HTMLElement): void {
    const form = saveFormOf(node);
    if (form) tick().then(() => baselines.set(form, editsOf(form)));
  }

  /** The save form that a node is, or that the fieldset around it or the node itself holds. */
  function saveFormOf(node: HTMLElement): HTMLFormElement | null {
    if (node instanceof HTMLFormElement && node.matches(SAVE_FORMS)) return node;
    return node.closest('fieldset')?.querySelector<HTMLFormElement>(SAVE_FORMS) ?? null;
  }

  /** The first save form on the page that differs from its baseline. */
  function firstChangedForm(): HTMLFormElement | undefined {
    return [...document.querySelectorAll<HTMLFormElement>(SAVE_FORMS)].find((form) => {
      const baseline = baselines.get(form);
      return baseline !== undefined && editsOf(form) !== baseline;
    });
  }

  function focusChangedForm(): void {
    const form = firstChangedForm();
    if (form) saveButtonOf(form)?.focus();
  }

  /** Where a navigation held by the leave guard was going. */
  let pendingLeave = $state<HeldLeave | null>(null);
  /** Whether the admin chose to leave without saving. */
  let leaving = false;
  let leaveDialog = $state<ConfirmDialog | undefined>();

  const leaveGuard = holdUnsavedNavigation({
    isActive: () => !submitting && !!firstChangedForm(),
    ask: (leave) => {
      pendingLeave = leave;
      leaveDialog?.openModal();
    },
    keep: focusChangedForm,
    discard: () => {
      leaving = true;
    }
  });

  /** Once the leave dialog has closed: go on to where the navigation was going, or, after Cancel, focus the Save of the first changed form. */
  function handleLeaveClose(): void {
    const target = pendingLeave;
    pendingLeave = null;
    if (leaving && target) {
      leaveGuard.follow(target);
      return;
    }
    leaving = false;
    focusChangedForm();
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
        const actionKind = /^(?:save|move|remove|reset)/.exec(name)?.[0] as
          'save' | 'move' | 'remove' | 'reset' | undefined;
        if (group && actionKind) ctx.track('adminBranding_saved', { group, action: actionKind });
        const notice = result.data?.notice as BrandingNotice | undefined;
        if (notice) {
          const noticeKey = `adminApp.branding.notices.${notice}` as const;
          const namesSlot =
            (notice === 'imageSaved' && isImageSlot(slot)) ||
            ((notice === 'pageHeroSaved' || notice === 'pageHeroRemoved') && isPageHeroSlot(slot));
          announce(namesSlot ? t(noticeKey, { slot: t(SLOT_LABELS[slot].name) }) : t(noticeKey), {
            // The saved form has closed and the removed entry is gone, so their result is shown in the group's head, where focus goes.
            place: name === 'savePartnerLogo' || name === 'removePartnerLogo' ? headPlace('partnerLogos') : place
          });
        }
        await tick();
        const saved = formElement.isConnected ? saveFormOf(formElement) : null;
        if (saved) baselines.set(saved, editsOf(saved));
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
      return refuse(
        refusalText({ body, status: result.status, formData, locale: ctx.locale, t }),
        place,
        formElement,
        issuesOf(body)
      );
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

{#snippet groupHead(group: BrandingGroup, state: string, customized: boolean)}
  <h2 id={headingId(group)} tabindex="-1">{t(`adminApp.branding.${group}.title`)}</h2>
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
        text={t(`adminApp.branding.${group}.reset`)}
        disabled={!!blockedReasonOf(group)}
        disabledReasonId={blockedReasonOf(group)}
        onclick={() => resetDialogs[group]?.openModal()}
        class="w-auto max-w-full"
        data-testid="branding-reset-{group}" />
      <!-- bind: keep — resetDialogs holds one ref per group; read in the trigger's handler -->
      <ConfirmDialog
        bind:this={resetDialogs[group]}
        destructive
        title={t(`adminApp.branding.${group}.resetConfirm`)}
        confirmLabel={t(`adminApp.branding.${group}.resetConfirmLabel`)}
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
        <IssueList issues={editor.invalidMembers} />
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
      <section aria-labelledby={headingId('colors')} class="gap-lg flex flex-col" data-testid="branding-colors">
        {@render groupHead(
          'colors',
          t(
            editor.customized.colors
              ? 'adminApp.branding.colors.current.custom'
              : 'adminApp.branding.colors.current.default'
          ),
          editor.customized.colors
        )}
        {#key generations.colors}
          <ColorForm
            values={editor.colors}
            {hasStoredOverrides}
            pending={submitting === 'saveColors'}
            version={editor.version}
            blockedReasonId={blockedReasonOf('colors')}
            status={statusAt('saveColors')}
            method="POST"
            action="?/saveColors"
            {@attach (form) => enhance(form, submit).destroy}
            {@attach recordWhenDrawn} />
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
            issues={issuesAt('saveFont')}
            {submit}
            {@attach recordWhenDrawn} />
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
            <ImageSlotForm
              {imageSlot}
              current={editor.images[imageSlot]}
              pending={submitting === `saveImage:${imageSlot}`}
              version={editor.version}
              blockedReasonId={blockedReasonOf('images')}
              status={statusAt(imagePlace(imageSlot))}
              issues={issuesAt(imagePlace(imageSlot))}
              {submit}
              {@attach recordWhenDrawn} />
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
            <ImageSlotForm
              imageSlot={heroSlot}
              current={editor.pageHeroes[heroSlot]}
              note={heroNote(editor.pageHeroes[heroSlot])}
              pending={submitting === `savePageHero:${heroSlot}`}
              version={editor.version}
              blockedReasonId={blockedReasonOf('pages')}
              status={statusAt(imagePlace(heroSlot))}
              issues={issuesAt(imagePlace(heroSlot))}
              {submit}
              {@attach recordWhenDrawn} />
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
            issuesOf={(id) => issuesAt(partnerPlace(id))}
            formAttachment={recordWhenDrawn}
            {submit}
            max={PARTNER_LOGOS_MAX} />
        {/key}
      </section>
    </div>
  {/if}
</AdminPage>

{#if editor}
  <!-- bind: keep — leaveDialog is a $state single ref; opened by the leave guard while a form has unsaved changes -->
  <ConfirmDialog
    bind:this={leaveDialog}
    destructive
    title={t('adminApp.branding.leave.title')}
    confirmLabel={t('adminApp.branding.leave.confirm')}
    onConfirm={() => {
      leaving = true;
    }}
    onClose={handleLeaveClose}
    confirmTestId="branding-leave-confirm">
    <p>{t('adminApp.branding.leave.body')}</p>
  </ConfirmDialog>
{/if}
