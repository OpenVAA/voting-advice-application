<!--
@component A block that leads the user to support: an optional lead-in and one button, or a sentence whose own words are the control. The button or the control leads to the support section of the Help page or opens the support form.

The block builds no route into the pages of an entity, so it can be rendered on a page whose URL names none. In the Contestant App, on a page whose route names an entity, the block hands that entity to the support form, and its link to the Help page carries it as `?entityType=&entityId=`. Outside the Contestant App there is no Help page, so the block always opens the support form there.

### Dynamic component

Accesses `AppContext`. The app it is rendered in decides whether the Help page can be linked to and whether the route's entity is handed over.

### Properties

- `children`: Optional lead-in rendered above the button, e.g. a sentence saying when to contact support. Not rendered with `sentence`.
- `sentence`: The translation key of a sentence holding the placeholder `{contactSupportLink}`. With it the block is that sentence, one paragraph, with the control in place of the placeholder, and no button. The control's words are `contestantApp.common.contactSupportLink`.
- `action`: Where the button or the control leads in the Contestant App. Outside it the block always opens the support form. Default: `'help'`
  - `'help'`: A link to the support section of the Help page.
  - `'email'`: Opens the support form in its dialog.
- `failure`: The failing screen's code, sent in the support request's context.
- `variant`: The variant of the button. Default: `'prominent'`
- `icon`: The icon of the button, or `null` for a button with no icon. Default: `'help'` for the `'help'` action, `'feedback'` for the `'email'` action
- `iconPos`: The position of the icon in the button. Passed to the `Button`. Default: the `Button`’s own default for its variant
- Any valid attributes of a `<div>` element, given to the paragraph with `sentence`.

### Settings

None of its own: the support form it opens writes to `admin.email` only in its fallback.

### Usage

```tsx
<ContactSupport />
<ContactSupport variant="main" icon={null}>
  <p>Contact support if you cannot find your profile.</p>
</ContactSupport>
<ContactSupport action="email" failure="read-failure" variant="normal" />
<ContactSupport sentence="contestantApp.identityProvider.error.retry.support" action="email" failure="identity-provider" />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { supportEntityOf } from '#lib/support/openSupport.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { sanitizeHtml } from '#lib/utils/sanitize.ts';
  import { escapeHtml } from '#lib/utils/text/escapeHtml.ts';
  import { page } from '$app/state';
  import { SUPPORT_ANCHOR } from './ContactSupport.type';
  import type { SupportOpenInput } from '#lib/support/openSupport.ts';
  import type { ContactSupportProps } from './ContactSupport.type';

  let {
    children,
    sentence,
    action = 'help',
    failure,
    variant = 'prominent',
    icon,
    iconPos,
    ...restProps
  }: ContactSupportProps = $props();

  /** The attribute that marks the sentence's control, which the sanitiser keeps. */
  const OPEN_ATTRIBUTE = 'data-support-open';

  // Spread onto the button, so that a caller that gives no position leaves the button its own default.
  const iconPosProps = $derived(iconPos === undefined ? {} : { iconPos });

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const ctx = getAppContext();
  const { getRoute, t } = ctx;

  // appType is a rune handle: its current value is read inside the derived.
  const inContestantApp = $derived(ctx.appType.current === 'contestant');
  // There is no Help page outside the Contestant App, so the block opens the form there.
  const effectiveAction = $derived(inContestantApp ? action : 'email');

  // The route params are a hint the server checks: it keeps the entity only for an editor of it.
  const entity = $derived(inContestantApp ? supportEntityOf(page.params.entityType, page.params.entityId) : undefined);

  ////////////////////////////////////////////////////////////////////
  // The actions
  ////////////////////////////////////////////////////////////////////

  const helpLink = $derived.by(() => {
    if (!inContestantApp) return '';
    const [path, search] = getRoute.current('ContestantAppHelp').split('?', 2);
    const query = new URLSearchParams(search);
    if (entity) {
      query.set('entityType', entity.type);
      query.set('entityId', entity.id);
    }
    const queryString = query.toString();
    return `${path}${queryString ? `?${queryString}` : ''}#${SUPPORT_ANCHOR}`;
  });

  /**
   * Open the support form with the failure and the route's entity.
   */
  function openForm(): void {
    const input: SupportOpenInput = {};
    if (failure) input.failure = failure;
    if (entity) input.entity = entity;
    ctx.openSupport.current?.(input);
  }

  /**
   * Open the support form on a press of the sentence's control. The sanitiser keeps no event handler, so the press is caught on the paragraph.
   */
  function openFromSentence(element: HTMLElement): () => void {
    function onclick(event: MouseEvent): void {
      if (!(event.target instanceof Element) || !event.target.closest(`button[${OPEN_ATTRIBUTE}]`)) return;
      openForm();
    }
    element.addEventListener('click', onclick);
    return () => element.removeEventListener('click', onclick);
  }

  // A caller that gives no icon gets the action's own; `null` is a button with none.
  const buttonIcon = $derived(icon === undefined ? (effectiveAction === 'email' ? 'feedback' : 'help') : icon);

  // The control given to the sentence in place of its placeholder. The whole sentence is sanitised when rendered.
  const contactSupportLink = $derived.by(() => {
    const words = escapeHtml(t('contestantApp.common.contactSupportLink'));
    return effectiveAction === 'email'
      ? `<button type="button" class="underline" ${OPEN_ATTRIBUTE}="">${words}</button>`
      : `<a href="${escapeHtml(helpLink)}" class="underline">${words}</a>`;
  });
</script>

{#if sentence}
  <p {...concatClass(restProps, 'text-center')} {@attach openFromSentence}>
    {@html sanitizeHtml(t(sentence, { contactSupportLink }))}
  </p>
{:else}
  <div {...concatClass(restProps, 'flex w-full flex-col items-center gap-md')}>
    {@render children?.()}
    {#if effectiveAction === 'email'}
      <Button
        type="button"
        onclick={openForm}
        {variant}
        icon={buttonIcon}
        {...iconPosProps}
        text={t('contestantApp.common.contactSupport')}
        data-testid="contestant-contact-support" />
    {:else}
      <Button
        href={helpLink}
        {variant}
        icon={buttonIcon}
        {...iconPosProps}
        text={t('contestantApp.common.contactSupport')}
        data-testid="contestant-contact-support" />
    {/if}
  </div>
{/if}
