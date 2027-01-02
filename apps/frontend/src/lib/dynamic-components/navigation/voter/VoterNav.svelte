<!--
@component A template part that outputs the navigation menu for the Voter App for use in `Layout`.

### Dynamic component

- Accesses the `VoterContext`.

### Properties

- `onClearAnswers`: Called when the voter chooses to clear their answers, for the page to clear them or to ask first.
- Any valid properties of a `Navigation` component.

### Settings

- `bookmarks.enabled`: Affects whether the bookmarks item is shown.
- `elections.disallowSelection`: Affects whether the select elections item is shown.
- `elections.startFromConstituencyGroup`: Affects the order of the items shown and under which conditions they are disabled.
- `entities.showAllNominations`: Affects whether the 'All nominations' route is shown.

A switch sets whether the voter's answers are saved on the device, whatever `answerSaving.prompt` is, and keeps the menu open.

The Contact support item opens the support dialog, and is shown while the root layout's dialog is mounted.

### Usage

```tsx
<VoterNav onClearAnswers={() => resetVoterData()}>
  <NavItem href={getRoute.current('Home')} icon="home" text={t('common.home')} />
</VoterNav>
```
-->

<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { NavGroup, Navigation, NavItem } from '#lib/dynamic-components/navigation/index.ts';
  import { LanguageSelection } from '../languages';
  import type { VoterNavProps } from './VoterNav.type';

  let { onClearAnswers, onKeyboardFocusOut, ...restProps }: VoterNavProps = $props();

  const { navigation } = getLayoutContext();

  // The reactive context getters (resultsAvailable, flow) are read via voterCtx.X.
  const voterCtx = getVoterContext();
  // `appSettings` is a bare reactive accessor — read via voterCtx.X / $derived, never destructure (destructuring captures the mount-time snapshot and freezes when mergeAppSettings returns a new object). Stable members (answerSaving, getRoute, openFeedbackModal, openSupportModal, surveyLink, t) destructure safely; the members of `answerSaving` are read as `answerSaving.X`.
  const { answerSaving, getRoute, openFeedbackModal, openSupportModal, surveyLink, t } = voterCtx;
  const appSettings = $derived(voterCtx.appSettings);
  // What is listed and what is open is the view controller's to say: the menu holds no condition of its own.
  const flow = voterCtx.flow;
  const elections = $derived(flow.menuItem('elections'));
  const constituencies = $derived(flow.menuItem('constituencies'));
  // Whether the constituency is selected before the elections.
  const constituencyFirst = $derived(flow.facts.selection?.first === 'constituencies');
</script>

<Navigation {onKeyboardFocusOut} {...restProps}>
  <NavItem onclick={navigation.close} icon="close" text={t('common.closeMenu')} class="pt-16" id="drawerCloseButton" />
  <NavGroup>
    <NavItem href={getRoute.current('Home')} icon="home" text={t('common.home')} />
    <!-- Elections are selected either before or after constituencies depending on `startFromConstituencyGroup` -->
    {#if elections.offered && !constituencyFirst}
      <NavItem
        disabled={!elections.open}
        href={getRoute.current('Elections')}
        icon="election"
        text={t('elections.title')} />
    {/if}
    {#if constituencies.offered}
      <NavItem
        disabled={!constituencies.open}
        href={getRoute.current('Constituencies')}
        icon="constituency"
        text={t('constituencies.title')} />
    {/if}
    {#if elections.offered && constituencyFirst}
      <NavItem
        disabled={!elections.open}
        href={getRoute.current('Elections')}
        icon="election"
        text={t('elections.title')} />
    {/if}
    <NavItem
      disabled={!flow.menuItem('questionsIntro').open}
      href={getRoute.current('Questions')}
      icon="opinion"
      text={t('questions.title')} />
    <NavItem
      disabled={!flow.menuItem('results').open}
      href={flow.href({ view: 'results' })}
      icon="results"
      text={voterCtx.resultsAvailable ? t('results.title.results') : t('results.title.browse')}
      data-testid="voter-nav-results" />
    {#if flow.menuItem('bookmarks').offered}
      <NavItem
        disabled={!flow.menuItem('bookmarks').open}
        href={getRoute.current('Bookmarks')}
        icon="bookmarks"
        text={t('bookmarks.title')}
        data-testid="voter-nav-bookmarks" />
    {/if}
  </NavGroup>
  <NavGroup>
    <NavItem
      onclick={() => answerSaving.choose(answerSaving.savesToDevice ? 'session' : 'device', 'menu')}
      autoCloseNav={false}
      role="switch"
      aria-checked={answerSaving.savesToDevice}
      icon={answerSaving.savesToDevice ? 'save' : 'saveOff'}
      text={t('components.answerSaving.menu.start')}
      data-testid="voter-nav-answer-saving">
      {#if answerSaving.savesToDevice}
        <Icon name="check" />
      {/if}
    </NavItem>
    <NavItem onclick={() => onClearAnswers()} icon="close" text={t('common.resetAnswers')} />
  </NavGroup>
  <NavGroup>
    <NavItem href={getRoute.current('Info')} icon="election" text={t('info.title')} />
    <NavItem href={getRoute.current('About')} icon="info" text={t('about.title')} />
    {#if flow.menuItem('nominations').offered}
      <NavItem href={getRoute.current('Nominations')} icon="search" text={t('dynamic.nominations.title')} />
    {/if}
    <NavItem href={getRoute.current('Privacy')} icon="privacy" text={t('privacy.title')} />
  </NavGroup>
  {#if appSettings.survey?.showIn?.includes('navigation') || openFeedbackModal.current || openSupportModal.current}
    <NavGroup>
      {#if appSettings.survey?.showIn?.includes('navigation')}
        <NavItem href={surveyLink.current} target="_blank" icon="research" text={t('dynamic.survey.button')} />
      {/if}
      {#if openFeedbackModal.current}
        <NavItem onclick={openFeedbackModal.current} icon="feedback" text={t('feedback.send')} />
      {/if}
      {#if openSupportModal.current}
        <NavItem onclick={() => openSupportModal.current?.()} icon="help" text={t('support.contactSupport')} />
      {/if}
    </NavGroup>
  {/if}
  <LanguageSelection />
</Navigation>
