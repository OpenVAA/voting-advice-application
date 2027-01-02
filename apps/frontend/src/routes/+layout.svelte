<!--@component

# App main layout

- Defines the outer layout for the voter and contestant apps, including the header and main content area.
- Provides the data used by both apps to the `dataRoot`, which are loaded by `+layout.ts`, and handles other global definitions.
- Handles opening popups.
- Shows an error message with a button that opens the support form when the app's data could not be read.
- Starts a page view on every navigation but one that changes only the search parameters of its page, and flushes analytics on navigation, on the tab becoming hidden and on page hide.
- Settles the logout modal's count when a document loads or comes back from the back-forward cache, and after every navigation: on the value the server writes once it has signed the browser out, the Contestant App's drafts and both cookies of the count are removed; a fresh document of the tab that held the modal also removes a count still running, which a page of another tab and a restored page still counting leave.
- Turns a client-side navigation from a page with no project into a project into a full load, in the language of the page, so that the contexts start with that project's locales.
- Sends analytics only to the application's own relay; it mounts no third-party script.
- Puts the project's branding into the page head: its theme and font through `ProjectTheme`, the `theme-color` of the header bar in each scheme, and its favicon, each falling back to the static one.

### Settings

- `access.underMaintenance`: If `true`, the Voter and Contestant Apps display a maintenance page instead of any content. The Admin App, the confirm page of mailed links and the administrator's sign-in page on the project's host stay open, and so do both apps for a holder of a grant to administer or edit the project, and the Voter App for a visitor with a preview link, who see the Preview button over them.
-->

<script lang="ts">
  import '../app.css';
  import { log, staticSettings } from '@openvaa/app-shared';
  import { onDestroy, onMount } from 'svelte';
  import { MaintenancePage } from '#layouts/main/index.ts';
  import { PreviewButton } from '#layouts/preview/index.ts';
  import { isValidResult } from '#lib/api/utils/isValidResult.ts';
  import { settleLogoutDeadline } from '#lib/auth/logoutDeadline.ts';
  import { ErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { Loading } from '#lib/components/loading/index.ts';
  import { drawerHost } from '#lib/components/modal/drawerHost/index.ts';
  import { replaceByFullLoad } from '#lib/components/preventNavigation/navigationGuards.ts';
  import { initAppContext } from '#lib/contexts/app/index.ts';
  import { initAuthContext } from '#lib/contexts/auth/index.ts';
  import { initComponentContext } from '#lib/contexts/component/index.ts';
  import { discardContestantDrafts } from '#lib/contexts/contestant/contestantDrafts.ts';
  import { initDataContext } from '#lib/contexts/data/index.ts';
  import { initI18nContext } from '#lib/contexts/i18n/index.ts';
  import { initLayoutContext } from '#lib/contexts/layout/index.ts';
  import { ContactSupport } from '#lib/dynamic-components/contactSupport/index.ts';
  import { FeedbackModal } from '#lib/dynamic-components/feedback/modal/index.ts';
  import { ProjectTheme } from '#lib/dynamic-components/projectTheme/index.ts';
  import { SupportModal } from '#lib/dynamic-components/support/index.ts';
  import { prefixedHref } from '#lib/i18n/routing.ts';
  import { previewAdmits, previewedAppOf, previewOfPage } from '#lib/preview/preview.ts';
  import { isAdminRoute, isAdminSignInPage, isContestantRoute, ROUTE } from '#lib/routes/index.ts';
  import { STATIC_THEME } from '#lib/utils/color/staticTheme.ts';
  import { focusNavigationTarget } from '#lib/utils/focusNavigationTarget.ts';
  import {
    hasOverlay,
    isInPlaceNavigation,
    isOverlayNavigation,
    shouldAnimate,
    startViewTransition,
    staysOnOverlayPage
  } from '#lib/utils/viewTransition.ts';
  import { afterNavigate, beforeNavigate, onNavigate } from '$app/navigation';
  import { asset } from '$app/paths';
  import { page, updated } from '$app/state';
  import type { Snippet } from 'svelte';
  import type { DPDataType } from '#lib/api/base/dataTypes.ts';
  import type { LayoutData } from './$types';

  let { data, children }: { data: LayoutData; children: Snippet } = $props();

  ////////////////////////////////////////////////////////////////////
  // Initialize globally used contexts
  ////////////////////////////////////////////////////////////////////

  const { locale } = initI18nContext();
  initComponentContext();
  initDataContext();
  const appCtx = initAppContext();
  const {
    applyResearchParams,
    setDataRoot,
    openFeedbackModal,
    popupQueue,
    setPageVisible,
    startPageview,
    submitAllEvents,
    t
  } = appCtx;
  // appSettings is a bare reactive accessor whose own declaration in `appContext.type.ts` states it MUST be read off the context. Destructuring it would bind the value once at init, so the maintenance and validity reads below would never see a settings re-merge.
  const appSettings = $derived(appCtx.appSettings);
  const layoutCtx = initLayoutContext();
  // TODO: Consider moving the candidate and admin apps to a (auth) folder with the AuthContext initialized there
  initAuthContext();

  // Localized route-announcer title. Read via property access on the context object (NOT destructured) per the CLAUDE.md Context Destructuring Rule — `routeTitle.current` is a reactive accessor backed by $state, registered by MainContent / SingleCardContent.
  const routeTitle = $derived(layoutCtx.routeTitle.current);

  ////////////////////////////////////////////////////////////////////
  // Provide globally used data and check all loaded data
  ////////////////////////////////////////////////////////////////////

  // TODO[Svelte 5]: See if this and others like it can be handled in a centralized manner in the DataContext. I.e. by subscribing to individual parts of $page.data.
  //
  // Validation is a pure `$derived` over the already-resolved loader data (`+layout.ts` awaits every data field before returning; see its policy comment). No `Promise.all`, no `.then()`, no microtask boundary between `$effect` and `$state` writes, so SSR and hydration cannot race and leave a full page load at <Loading />.
  // A project that is not open for voters returns zero elections and zero constituencies to anonymous readers by design: the anon read policies are gated on `project_open_for_voters`.
  //
  // The adapter maps that state to `projectClosed: true`, and `(voters)/+layout.svelte` then renders MaintenancePage with `dynamic.voterAppNotAccessible`. Empty data is therefore valid here: rejecting it would render ErrorMessage on every route, both login pages included, so nobody could log in before a project opens.
  //
  // A request that names no project (a deployment host's projectless pages) carries empty data by design too: the root universal load built no adapter for it.
  //
  // The Admin App opens on a project with no elections or constituencies, since it is where they are added. So does the confirm page, through which its mailed links sign in.
  //
  // So does the Contestant App: a signed-in contestant reads the project's own settings row, which carries no `projectClosed`, and may register before any election is added.
  //
  // Read through the `appSettings` alias above, never destructured (CLAUDE.md's Context Destructuring Rule). `validity` depends on the settings alias and on nothing derived from `validity`, so there is no cycle.
  const voterAppInaccessible = $derived(appSettings.projectClosed === true);
  const staysOpen = $derived(isAdminRoute(page.route.id ?? '') || page.route.id === ROUTE.AuthConfirm);
  const structureMayBeEmpty = $derived(
    voterAppInaccessible || data.projectId === null || staysOpen || isContestantRoute(page.route.id ?? '')
  );

  const validity:
    | { error: Error }
    | {
        appSettingsData: DPDataType['appSettings'];
        electionData: DPDataType['elections'];
        constituencyData: DPDataType['constituencies'];
      } = $derived.by(() => {
    if (!isValidResult(data.appSettingsData, { allowEmpty: true }))
      return { error: new Error('Error loading app settings data') };
    if (!isValidResult(data.appCustomizationData, { allowEmpty: true }))
      return { error: new Error('Error loading app customization data') };
    if (!isValidResult(data.electionData, { allowEmpty: structureMayBeEmpty }))
      return { error: new Error('Error loading election data') };
    if (!isValidResult(data.constituencyData, { allowEmpty: structureMayBeEmpty }))
      return { error: new Error('Error loading constituency data') };
    return {
      appSettingsData: data.appSettingsData as DPDataType['appSettings'],
      electionData: data.electionData as DPDataType['elections'],
      constituencyData: data.constituencyData as DPDataType['constituencies']
    };
  });

  const error = $derived('error' in validity ? validity.error : undefined);
  const ready = $derived(!('error' in validity));
  /** Whether this is a sign-in page an administrator uses on a project's own host, which stays open under maintenance. */
  const isAdminSignIn = $derived(
    isAdminSignInPage({
      routeId: page.route.id,
      adminsSignInHere: !!page.data.adminsSignInHere,
      redirectTo: page.url.searchParams.get('redirectTo')
    })
  );
  // Read the MERGED settings (`appSettings`, aliased above), never the raw loader payload. `validity.appSettingsData` is the DB column alone, and a malformed column degrades to an empty object rather than to an `Error`, so reading it with an inline nullish-coalescing default would silently lift maintenance on a deployment whose build-time `dynamicSettings` set `underMaintenance: true`. The merged read falls back to that build-time value, the fail-safe direction; a column that explicitly carries `access` still overrides it.
  //
  // There is deliberately no inline default: duplicating the shipped default from `packages/app-shared/src/settings/dynamicSettings.ts` here would bypass the merge. The trailing `=== true` is a boolean narrowing of an optional member, not a default — it cannot substitute a value the merge did not supply.
  //
  // `appSettings` is read through the existing `$derived` alias and is never destructured (CLAUDE.md's Context Destructuring Rule). The alias is safe for this member because `appSettings` is value-replacing — its reference is replaced on every re-merge — so the identity-stable `dataRoot` carve-out does not apply here.
  //
  // The Admin App stays open, since it is where maintenance is ended, and so do the confirm page, through which its mailed links sign in, and the administrator's sign-in page on the project's host. A visitor whose preview opens the page's app passes: by a grant on every page, by a preview link outside the Contestant App.
  const underMaintenance = $derived(
    !('error' in validity) &&
      !staysOpen &&
      !isAdminSignIn &&
      !previewAdmits(data.appPreview, previewedAppOf(page.route.id)) &&
      appSettings.access?.underMaintenance === true
  );
  /** Why the public does not see the app this page belongs to, for a visitor who previews it. */
  const previewOf = $derived(previewOfPage(data.appPreview, page.route.id, appSettings));

  // Document title: application name ALWAYS, with the maintenance state appended as a suffix rather than replacing the name (a maintenance window should not make the tab stop identifying the application).
  //
  // Built here as a string rather than inline in the markup because Svelte 5 rejects a block inside `<title>`: `<title> can only contain text and {tags}` (error code `title_invalid_content`). A template literal also pins the spacing exactly, which markup cannot — whitespace around a tag inside `<title>` is emitted into the rendered title, so the suffix owns its single leading space and there is no trailing one.
  //
  // The separator is an en dash character, written literally and never as an HTML entity.
  const documentTitle = $derived(`${t('dynamic.appName')}${underMaintenance ? ` – ${t('maintenance.title')}` : ''}`);

  // Side effect — applies resolved data to `dataRoot`. Reads `$derived` validity; NEVER calls `.then()` or `await`. Runs after the first `$derived` evaluation on mount and re-runs on any `data` prop change (client-side navigation).
  // Valid data needs nothing else here: its consumers read it from `page.data`.
  //
  // IMPORTANT: mutate the DataRoot via `setDataRoot(updater)` (the encapsulated non-reactive write path on the rune-native DataContext class) rather than the `dataRoot` reactive form. `dataRoot.update(() => provide*(...))` inside a `$effect` creates an infinite reactive loop in Svelte 5: reading `.current` takes a dependency on the dataContext `version` $state, and `DataRoot.update()` notifies subscribers (bumping `version`) — retriggering the effect. `setDataRoot` runs the mutation inside `untrack`, so this effect takes no dependency on the version counter.
  $effect(() => {
    if ('error' in validity) return;
    // Snapshot validity fields inside the effect's tracked scope (so the effect re-runs when they change); the write itself is untracked inside setDataRoot.
    const snapshot = {
      electionData: validity.electionData,
      constituencyData: validity.constituencyData
    };
    setDataRoot((dr) => {
      dr.update(() => {
        dr.provideElectionData(snapshot.electionData);
        dr.provideConstituencyData(snapshot.constituencyData);
      });
    });
  });

  // Error logging side-effect — fires once when `error` transitions from absent to present.
  $effect(() => {
    if (error) log.error(error.message);
  });

  ////////////////////////////////////////////////////////////////////
  // Tracking
  ////////////////////////////////////////////////////////////////////

  // A view is started by its route id and route parameters, never by its URL, and its pageview is sent at the first flush: the next client navigation, the tab becoming hidden, or page hide. The events go to the application's own relay. The pageview code stays here and in the tracking service, never in a load.

  // Whether analytics is active for the project. Read through `appCtx.analyticsPolicy.current`, never a destructured copy, so a change of the send-policy input reaches the lifecycle effect below.
  const analyticsActive = $derived(appCtx.analyticsPolicy.current.projection.active);

  // Check if the app has been updated and if so, reload the app. The version is checked based on `version.pollInterval` in apps/frontend/kit.config.js
  beforeNavigate((navigation) => {
    if (updated.current && !navigation.willUnload && navigation.to?.url) location.href = navigation.to.url.href;
  });
  // One hook flushes analytics and then either leaves by a full load or starts the view transition, which fixes their order and avoids the two-promise ambiguity of two separate hooks.
  onNavigate((navigation) => {
    submitAllEvents(); // flush pending analytics events
    // The i18n context takes the locale and the offered locales once, when the document starts, and those of a page with no project are the deployment's. So a project is entered from one by a full load, with the page's locale named; the server drops a prefix the project does not serve. `data` is still that of the page being left, and unlike `beforeNavigate` this hook gets the final target of a redirect.
    if (data.projectId === null && navigation.to?.params?.project) {
      const { pathname, search, hash } = navigation.to.url;
      return replaceByFullLoad(prefixedHref(`${pathname}${search}${hash}`, locale));
    }
    // Read `navigation.to?.url`, not `page.url`, which is the source URL during onNavigate. `shouldAnimate` also gates reduced motion and ?notr=1.
    if (!shouldAnimate(navigation.to?.url)) return;
    // Opening / closing a modal overlay (the results entity drawer) gets no document VT: named groups would be painted above the top-layer dialog. The overlay's own motion is the transition. See `#lib/utils/viewTransition.ts`.
    if (isOverlayNavigation(navigation.from, navigation.to)) return;
    // Nor does a change of an Admin list in place, whose open column menu the named page content would be painted above.
    if (isAdminRoute(navigation.to?.route.id ?? '') && isInPlaceNavigation(navigation.from, navigation.to)) return;
    return new Promise<void>((resolve) => {
      startViewTransition(async () => {
        resolve(); // tells SvelteKit to apply the new DOM
        await navigation.complete; // SvelteKit swaps the DOM here
      });
    });
  });
  onDestroy(() => submitAllEvents());
  // One hook applies the research parameters, starts the analytics view and then resets focus.
  // A navigation that changes only the search parameters, as a search or a filter of an Admin list does, stays in the view it is in and starts none. The `onNavigate` flush still sends that view's pageview at the first such navigation, so its duration ends there.
  // The view's route id and parameters are read from `page`, which SvelteKit has already set to the new page when it calls this hook, and not from the navigation's `to`, so the first page of a document is counted whatever the enter navigation's `to` carries. A view started from a `to` with no route id would leave that page uncounted, and the events buffered on it would be dropped at its first flush.
  // The focus reset waits for a target that renders after the first frame (the voter question heading does, on a slow host) and is cancelled by the next navigation, so a stale wait never moves focus on a newer page. See `focusNavigationTarget`.
  let cancelPendingFocus: (() => void) | undefined;

  afterNavigate(({ from, to }) => {
    // The research parameters are applied after hydration, so the server render and the first client render agree; the `onNavigate` flush has already sent the previous page's events under the previous values.
    applyResearchParams(page.url);
    if (!isInPlaceNavigation(from, to)) startPageview(page.route.id, page.params); // start the analytics view
    settleLogoutDeadline(discardContestantDrafts, 'navigation');
    if (typeof document === 'undefined') return;
    cancelPendingFocus?.();
    // The entity drawer takes focus and gives it back itself. Beside a page in two columns the heading could take it.
    if (staysOnOverlayPage(from, to) || (drawerHost.hasRoom && hasOverlay(to))) return;
    cancelPendingFocus = focusNavigationTarget();
  });
  onDestroy(() => cancelPendingFocus?.());

  // The page lifecycle's flush points, registered only while analytics is active. The tab becoming hidden pauses the view's visible time and flushes; page hide flushes when no hidden event came first; a page restored from the back/forward cache starts a new view.
  $effect(() => {
    if (!analyticsActive) return;
    function onVisibilityChange() {
      if (document.visibilityState === 'hidden') {
        setPageVisible(false);
        submitAllEvents();
      } else {
        setPageVisible(true);
      }
    }
    function onPageHide() {
      submitAllEvents();
    }
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) startPageview(page.route.id, page.params);
    }
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
    };
  });

  ////////////////////////////////////////////////////////////////////
  // The logout modal's deadline
  ////////////////////////////////////////////////////////////////////

  // The logout modal's count is kept in two cookies, which outlive a tab closed during the count: an id of the count, and a deadline with the same id that the browser drops at the count's end. The server signs out a request that carries the id without the deadline and settles the id in the same response, and the drafts go on that settled value alone: in a document as it loads or is restored, and after any navigation, so a tab that met the sign-out through a client-side request removes them too. The navigation that follows a sign-out unmounts the entity layout, which drops its draft handles first. A fresh document of the tab that held the modal removes a count still running, as the reload closed the modal; a page of another tab, and a page restored with its modal still counting, leave it.
  onMount(() => {
    settleLogoutDeadline(discardContestantDrafts, 'document');
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) settleLogoutDeadline(discardContestantDrafts, 'document');
    }
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  });

  ////////////////////////////////////////////////////////////////////
  // Other global effects
  ////////////////////////////////////////////////////////////////////

  let feedbackModalRef = $state<{ openFeedback: () => void }>();

  $effect(() => {
    if (feedbackModalRef) openFeedbackModal.set(() => feedbackModalRef?.openFeedback());
  });

  // popupItem reactivity is handled inline at the template tail via popupQueue.current + {@const Component = item.component}

  ////////////////////////////////////////////////////////////////////
  // Branding in the page head
  ////////////////////////////////////////////////////////////////////

  // The browser chrome takes the colour of the header bar in each scheme, from the project theme when there is one. Read off the context in place, never destructured (CLAUDE.md's Context Destructuring Rule).
  const chromeTheme = $derived(appCtx.appCustomization.current.theme ?? STATIC_THEME);
  const favicon = $derived(appCtx.appCustomization.current.favicon);
</script>

<svelte:head>
  <title>{documentTitle}</title>
  <meta
    name="theme-color"
    content={chromeTheme.light[appCtx.appSettings.header.background]}
    media="(prefers-color-scheme: light)" />
  <meta
    name="theme-color"
    content={chromeTheme.dark[appCtx.appSettings.header.background]}
    media="(prefers-color-scheme: dark)" />
  {#if !appCtx.appCustomization.current.font}
    <link href={staticSettings.font.url} rel="stylesheet" />
  {/if}
  <link rel="icon" href={favicon?.url ?? asset('favicon.png')} />
  {#if favicon?.urlDark}
    <link rel="icon" media="(prefers-color-scheme: dark)" href={favicon.urlDark} />
  {/if}
</svelte:head>

<ProjectTheme theme={appCtx.appCustomization.current.theme} font={appCtx.appCustomization.current.font} />

<!-- Route announcer: an always-present aria-live region outside the error, loading and maintenance branches, so screen readers announce every route change. Its text is the active route's localized page title (the document `<title>` without the app-name and maintenance suffix), which MainContent and SingleCardContent register through the layout context's `routeTitle`. -->
<div aria-live="polite" aria-atomic="true" class="sr-only" id="route-announcer">
  {routeTitle}
</div>

{#if error}
  <div class="bg-base-300 flex min-h-dvh flex-col">
    <ErrorMessage class="flex-1" />
    <ContactSupport action="form" failure="read-failure" variant="normal" class="pb-safelgb" />
  </div>
{:else if !ready}
  <Loading class="bg-base-300 h-dvh" />
{:else if underMaintenance}
  <MaintenancePage />
{:else}
  {@render children?.()}

  {#if previewOf && data.appPreview}
    <PreviewButton {...previewOf} preview={data.appPreview} />
  {/if}

  <!-- Feedback modal -->
  <FeedbackModal bind:this={feedbackModalRef} />
{/if}

<!-- Support dialog: outside the branches above, so that help can be asked for while the app's data could not be read or the app is under maintenance -->
<SupportModal />

<!-- Popup service: inline, runes-idiomatic renderer — no wrapper component -->
{#if popupQueue.current}
  {@const item = popupQueue.current}
  {@const Component = item.component}
  <Component
    {...item.props ?? {}}
    onClose={() => {
      item.onClose?.();
      popupQueue.shift();
    }} />
{/if}

<style>
  /* A view transition that runs while a modal dialog is open runs without named groups, which would otherwise be painted above the top-layer dialog. `startViewTransition` in `#lib/utils/viewTransition.ts` toggles the class (`VT_NO_NAMES_CLASS`).
     The `!important` is required: the named elements in the results tree set `view-transition-name` in an inline style attribute, which beats any stylesheet rule without it. */
  :global(html.vt-no-names *) {
    view-transition-name: none !important;
  }

  /* Stops every view-transition animation under reduced motion; the media query wraps the `:global` selectors because Svelte's CSS parser rejects an at-rule nested inside `:global`. */
  @media (prefers-reduced-motion: reduce) {
    :global(::view-transition-group(*)),
    :global(::view-transition-old(*)),
    :global(::view-transition-new(*)) {
      animation: none !important;
    }
  }
</style>
