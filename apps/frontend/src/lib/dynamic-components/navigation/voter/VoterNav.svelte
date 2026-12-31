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
  import { getVoterFlow } from '#lib/voterFlow/index.ts';
  import { LanguageSelection } from '../languages';
  import type { OpenViewId } from '#lib/voterFlow/index.ts';
  import type { VoterNavProps } from './VoterNav.type';

  let { onClearAnswers, onKeyboardFocusOut, ...restProps }: VoterNavProps = $props();

  const { navigation } = getLayoutContext();

  // The reactive context getters (constituenciesSelectable, electionsSelectable, resultsAvailable, selectedElections, selectedConstituencies) are read via voterCtx.X.
  const voterCtx = getVoterContext();
  // `appSettings` is a bare reactive accessor — read via voterCtx.X / $derived, never destructure (destructuring captures the mount-time snapshot and freezes when mergeAppSettings returns a new object). Stable members (answerSaving, getRoute, openFeedbackModal, openSupportModal, surveyLink, t) destructure safely; the members of `answerSaving` are read as `answerSaving.X`.
  const { answerSaving, getRoute, openFeedbackModal, openSupportModal, surveyLink, t } = voterCtx;
  const appSettings = $derived(voterCtx.appSettings);
  const flow = getVoterFlow();
  /** Which views are open, and which wait for the selection. */
  const open = $derived(flow.availability);
  const constituencyFirst = $derived(flow.facts.settings.selectionOrder === 'constituenciesFirst');

  /** Whether a view waits for the election or the constituency to be chosen. */
  function awaitsSelection(view: OpenViewId): boolean {
    const { gate } = open[view];
    return gate === 'electionsSettled' || gate === 'constituenciesSettled';
  }
</script>

{#snippet electionsItem()}
  {#if open.elections.status !== 'off'}
    <NavItem
      disabled={awaitsSelection('elections')}
      href={flow.href({ view: 'elections' })}
      icon="election"
      text={t('elections.title')} />
  {/if}
{/snippet}

<Navigation {onKeyboardFocusOut} {...restProps}>
  <NavItem onclick={navigation.close} icon="close" text={t('common.closeMenu')} class="pt-16" id="drawerCloseButton" />
  <NavGroup>
    <NavItem href={getRoute.current('Home')} icon="home" text={t('common.home')} />
    <!-- Elections are selected either before or after constituencies depending on `startFromConstituencyGroup` -->
    {#if !constituencyFirst}{@render electionsItem()}{/if}
    {#if open.constituencies.status !== 'off'}
      <NavItem
        disabled={awaitsSelection('constituencies')}
        href={flow.href({ view: 'constituencies' })}
        icon="constituency"
        text={t('constituencies.title')} />
    {/if}
    {#if constituencyFirst}{@render electionsItem()}{/if}
    <NavItem
      disabled={awaitsSelection('questionsIntro')}
      href={flow.href({ view: 'questionsIntro' })}
      icon="opinion"
      text={t('questions.title')} />
    <NavItem
      disabled={awaitsSelection('results')}
      href={flow.href({ view: 'results' })}
      icon="results"
      text={voterCtx.resultsAvailable ? t('results.title.results') : t('results.title.browse')}
      data-testid="voter-nav-results" />
    {#if open.bookmarks.status !== 'off'}
      <NavItem
        disabled={awaitsSelection('bookmarks')}
        href={flow.href({ view: 'bookmarks' })}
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
    {#if open.nominations.status !== 'off'}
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
