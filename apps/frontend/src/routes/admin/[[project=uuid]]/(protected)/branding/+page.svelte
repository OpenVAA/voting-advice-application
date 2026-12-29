<!--@component

# Admin branding page

The project's colours, font, images, content page heroes and partner logos, in five groups that save and reset independently: Colours (`ColorForm`), Font (`FontForm`), Images (six `ImageSlotForm`s), Content pages (five page hero `ImageSlotForm`s) and Partner logos (`PartnerLogoList`). Each group's head says whether the app uses the default or custom values and, while it does not use the default, offers a Reset behind a dialog.

- A caller without the permission sees the forbidden notice and no form; a load that failed says so and shows no group.
- A stored member that does not validate is named in an alert above the groups, and every Save, image Remove and Reset of a group it lies outside of is blocked and described by that alert: writing such a group would write the invalid member back. Saving the colours, the font or the image slot that holds it replaces it. Partner logos are saved one at a time into the stored list, so an invalid one blocks them until the group is reset.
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
  import { IMAGE_SLOTS, issuesOutsideGroup, PAGE_HERO_SLOTS } from '#lib/admin/branding/brandingGroups.ts';
  import { sendBranding } from '#lib/admin/branding/brandingSend.ts';
  import {
    ColorForm,
    FontForm,
    ImageSlotForm,
    IssueList,
    PartnerLogoList,
    SLOT_LABELS
  } from '#lib/admin/branding/components/index.ts';
  import { PARTNER_COMMANDS, refusalText } from '#lib/admin/branding/refusalText.ts';
  import { ConfirmDialog, LeaveDialog } from '#lib/admin/components/dialog/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { PlanNotice } from '#lib/admin/components/planNotice/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { commandForm } from '#lib/commands/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { refreshAll } from '$app/navigation';
  import type { CustomizationValidationIssue } from '@openvaa/app-shared';
  import type { BrandingActionFailure, BrandingPageHeroSummary } from '#lib/admin/branding/brandingAction.type.ts';
  import type { BrandingGroup, ImageSlot, PageHeroSlot } from '#lib/admin/branding/brandingGroups.ts';
  import type { BrandingCommand, BrandingFormOptions, BrandingPayload } from '#lib/admin/branding/brandingSend.ts';
  import type { FormStatus } from '#lib/admin/components/formActions/index.ts';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t` and `commands` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, commands } = ctx;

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
  /** The form being submitted: its Command, and an image save's slot or a partner logo's id (`new` for a new one). */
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

  /** The id of the alert that blocks the partner logos: a save of one goes into the stored list, which is refused while any entry of it is invalid. */
  const partnerLogosBlockedId = $derived(
    blockedReasonOf('partnerLogos') ??
      (editor?.invalidMembers.some(({ path }) => path.split('.')[0] === 'partnerLogos') ? invalidStoredId : undefined)
  );

  function headingId(group: BrandingGroup): string {
    return `${uid}-${group}`;
  }

  /** The place of the results of a group's Reset, in the group's head. */
  function headPlace(group: BrandingGroup): string {
    return `head:${group}`;
  }

  /** The place of the results of an image slot's save and removals. */
  function imagePlace(slot: ImageSlot | PageHeroSlot): string {
    return `image:${slot}`;
  }

  /** The place of the results of a partner logo's save and actions, by its id or `new`. */
  function partnerPlace(id = 'new'): string {
    return `partner:${id}`;
  }

  /** Where the results of a submitted form are shown. */
  function placeOf(command: BrandingCommand, payload: BrandingPayload | undefined): string {
    if (payload && 'slot' in payload) return imagePlace(payload.slot);
    if (payload && 'group' in payload) return headPlace(payload.group);
    if (PARTNER_COMMANDS.includes(command)) return partnerPlace(partnerIdOf(payload));
    return command;
  }

  /** The id of the partner logo a payload names, or `undefined` for a new one. */
  function partnerIdOf(payload: BrandingPayload | undefined): string | undefined {
    return payload && 'id' in payload ? payload.id : undefined;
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
  function groupOf(command: BrandingCommand, payload: BrandingPayload | undefined): BrandingGroup | undefined {
    if (command === 'saveColors') return 'colors';
    if (command === 'saveFont') return 'font';
    if (command === 'saveBrandingImage' || command === 'removeBrandingImage') return 'images';
    if (command === 'savePageHero' || command === 'removePageHero') return 'pages';
    if (PARTNER_COMMANDS.includes(command)) return 'partnerLogos';
    return payload && 'group' in payload ? payload.group : undefined;
  }

  /** The note of a page hero slot whose stored hero is not an image, set by import. */
  function heroNote({ heroType }: BrandingPageHeroSummary): string | undefined {
    if (!heroType || heroType === 'image') return undefined;
    return t(`adminApp.branding.pages.heroNote.${heroType}`);
  }

  /** The issues of a refusal that a form shows at its fields. A refused stylesheet URL is one at its own field. */
  function issuesOf(body: BrandingActionFailure): ReadonlyArray<CustomizationValidationIssue> | undefined {
    if (body.type === 'invalid') return body.issues;
    if (body.type === 'fontSource' && body.reason === 'stylesheetUrl')
      return [{ path: 'font.stylesheetUrl', message: '' }];
    return undefined;
  }

  /** What each save form held when it was drawn or when a Command of it last landed, see {@link editsOf}. The removal of an image other than the light one changes no field of it, so when it lands in a form with unsaved edits, the form keeps its baseline and the edits stay unsaved. */
  const baselines = new WeakMap<HTMLFormElement, string>();
  /** The forms whose edits a leave would lose. */
  const SAVE_FORMS = 'form[data-save]';

  /** A save form's fields as they would be sent, serialized: a file by its name and size, without the empty fields. */
  function editsOf(form: HTMLFormElement): string {
    return JSON.stringify(
      [...new FormData(form)]
        .filter(([, value]) => (value instanceof File ? value.size > 0 : value !== ''))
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

  /** Whether a save form differs from its baseline. */
  function isChanged(form: HTMLFormElement): boolean {
    const baseline = baselines.get(form);
    return baseline !== undefined && editsOf(form) !== baseline;
  }

  /** The first save form on the page that differs from its baseline. */
  function firstChangedForm(): HTMLFormElement | undefined {
    return [...document.querySelectorAll<HTMLFormElement>(SAVE_FORMS)].find(isChanged);
  }

  function focusChangedForm(): void {
    const form = firstChangedForm();
    if (form) saveButtonOf(form)?.focus();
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

  /** How a form on the page calls its Command. */
  function send<TCommand extends BrandingCommand>(
    command: TCommand,
    payloadOf: (fields: FormData) => BrandingPayload<TCommand> | undefined
  ): BrandingFormOptions {
    let payload: BrandingPayload<TCommand> | undefined;
    return {
      // `commandForm` calls `submit` right before `run`.
      submit: (input) => {
        payload = payloadOf(input.formData);
        return submit(command, payload, input);
      },
      run: () => sendBranding(commands, command, payload)
    };
  }

  type SubmitOption = NonNullable<BrandingFormOptions['submit']>;

  /** What happens around the submission of every form on the page. */
  function submit(
    name: BrandingCommand,
    payload: BrandingPayload | undefined,
    { formData, formElement }: Parameters<SubmitOption>[0]
  ): ReturnType<SubmitOption> {
    status = null;
    const group = groupOf(name, payload);
    const slot = payload && 'slot' in payload ? payload.slot : undefined;
    const partnerId = partnerIdOf(payload);
    const place = placeOf(name, payload);
    submitting =
      name === 'saveBrandingImage' || name === 'savePageHero'
        ? `${name}:${slot}`
        : name === 'savePartnerLogo'
          ? `${name}:${partnerId ?? 'new'}`
          : name === 'movePartnerLogo' || name === 'removePartnerLogo'
            ? `${name}:${partnerId}`
            : name;
    const moved = payload && 'direction' in payload ? payload : undefined;
    const editedForm = saveFormOf(formElement);
    const removesLight = !!payload && 'variant' in payload && payload.variant === 'light';
    const keepsBaseline = name.startsWith('remove') && !removesLight && !!editedForm && isChanged(editedForm);
    return async ({ result }) => {
      submitting = null;
      if (result.status === 413) return refuse(t('adminApp.branding.refusals.tooLarge'), place, formElement);
      if (result.type === 'success') {
        changed = false;
        if (name === 'saveFont' || name === 'saveBrandingImage' || name === 'savePageHero')
          clearFiles(formElement, name === 'saveFont');
        await refreshAll();
        if ((name === 'resetBranding' || name === 'savePartnerLogo') && group) generations[group]++;
        const actionKind = /^(?:save|move|remove|reset)/.exec(name)?.[0] as
          'save' | 'move' | 'remove' | 'reset' | undefined;
        if (group && actionKind) ctx.track('adminBranding_saved', { group, action: actionKind });
        const { notice } = result.data;
        const noticeKey = `adminApp.branding.notices.${notice}` as const;
        const namesSlot = notice === 'imageSaved' || notice === 'pageHeroSaved' || notice === 'pageHeroRemoved';
        announce(namesSlot && slot ? t(noticeKey, { slot: t(SLOT_LABELS[slot].name) }) : t(noticeKey), {
          // The saved form has closed and the removed entry is gone, so their result is shown in the group's head, where focus goes.
          place: name === 'savePartnerLogo' || name === 'removePartnerLogo' ? headPlace('partnerLogos') : place
        });
        await tick();
        const saved = formElement.isConnected ? saveFormOf(formElement) : null;
        if (saved && !keepsBaseline) baselines.set(saved, editsOf(saved));
        if (moved) focusMoved(moved.id, moved.direction);
        if (group && focusIsLost()) (saveButtonOf(formElement) ?? document.getElementById(headingId(group)))?.focus();
        return;
      }

      if (result.type !== 'failure') return refuse(t('adminApp.branding.refusals.failure'), place, formElement);

      const body = result.data;
      // A refusal over a newer row reloads the page's data and is shown only then, so by the time it is shown every form shows the current row and carries its version.
      if (body.type === 'changed') {
        try {
          await refreshAll();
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
  function focusMoved(id: string, direction: 'up' | 'down'): void {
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
      <form
        method="POST"
        use:commandForm={send('resetBranding', () => ({ group, expectedVersion: editor?.version ?? null }))}
        bind:this={resetForms[group]}
        class="hidden"
        data-testid="branding-reset-{group}-form">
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
    <PlanNotice features={['branding']} />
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
            {send}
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
            {send}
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
              pending={submitting === `saveBrandingImage:${imageSlot}`}
              version={editor.version}
              blockedReasonId={blockedReasonOf('images')}
              status={statusAt(imagePlace(imageSlot))}
              issues={issuesAt(imagePlace(imageSlot))}
              {send}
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
              {send}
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
            blockedReasonId={partnerLogosBlockedId}
            statusOf={(id) => statusAt(partnerPlace(id))}
            issuesOf={(id) => issuesAt(partnerPlace(id))}
            formAttachment={recordWhenDrawn}
            {send}
            max={PARTNER_LOGOS_MAX} />
        {/key}
      </section>
    </div>
  {/if}
</AdminPage>

<LeaveDialog
  isActive={() => !submitting && !!firstChangedForm()}
  keep={focusChangedForm}
  title={t('adminApp.branding.leave.title')}
  confirmLabel={t('adminApp.branding.leave.confirm')}
  confirmTestId="branding-leave-confirm">
  <p>{t('adminApp.branding.leave.body')}</p>
</LeaveDialog>
