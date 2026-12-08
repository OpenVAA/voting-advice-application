<!--@component

# Contestant app nominations page

Shows the nominations of the entity the user edits, a candidate or an organization, leads into the nomination editor where they can be edited, and deletes one of them when the user confirms it on its card.

### The six states

What the page shows is decided on three things: whether the entity has a nomination, whether nominations can be edited, and whether an election admits the entity's type. An entry to the editor is offered where nominations can be edited and an election admits the entity.

- **Nominations, and an entry is offered**: the sentence of the entity's type that says the nominations can be changed, and the cards.
- **Nominations, under a lock**: the note, the sentence that says what the list is, and the cards.
- **Nominations, and no election that admits the entity**: that same sentence and the cards.
- **No nomination, and an entry is offered**: the sentence that says a nomination can be defined. The main button leads into the editor.
- **No nomination, under a lock**: the note, and the sentence that says no nomination is defined and whom to ask.
- **No nomination, and no election that admits the entity**: the sentence that says so, and a way to contact support.

The page holds no link to the editor beside its main button, disabled or not: for an entity with no nomination the main button itself leads into the editor where an entry is offered. The page never holds two Contact support buttons: under a lock the note holds the one there is, and the page's body holds one only where no election admits the entity.

### The cards

One card per nomination, in the order they were read. A card is headed by the election's name and lists the constituency, what the nomination stands under when it stands under something, the election symbol when it has one, and whether an administrator has confirmed it. A nomination stored with the name of a party or an alliance its editor typed shows that name on the same row, as text, with a line saying that it was requested and is not in the application yet. An unconfirmed card adds a line saying that voters do not see it yet. The page is shaded while it lists cards.

### What came of a requested parent

A card whose nomination has a decided parent notice that has not been dismissed shows it under its rows: that the requested party or alliance was linked to the one named, added as the one named, or not accepted, or that the one the nomination stood under was removed. A rejection's reason follows as text. Dismiss hides the notice for good and reads the page's data again; a dismissal writes no nomination, so it unconfirms nothing. A failed dismissal keeps the notice and says so on the card. While an administrator acts as the entity the notices are read as an administrator and shown without Dismiss. A notice also ends when the nomination's parent is changed. Notices that could not be read are said to be so above the cards.

### Edit, Delete and Add

A card of a nomination the editor manages offers Delete and Edit, in that order and side by side where both fit, while an entry to the editor is offered and neither lock is on; any other card holds no control.

- **Edit** leads to the editor's details step with the election and the constituency of every nomination the editor manages chosen, so that the card's nomination is shown with the others and none of them is about to be removed. For an organization each constituency is chosen in its own nomination's election alone, so two elections over one constituency group are not given each other's constituencies.
- **Delete** writes nothing and opens no dialog: it is a `ButtonWithConfirmation` that confirms inline. The card then asks whether the nomination is to be deleted, holds no Edit, and offers Confirm and Cancel; Cancel takes the question back.
- **Confirm** writes the nominations the editor manages, as the page shows them, without the card's own: each of the others with its symbol and with its parent kept. The write is checked against the nominations shown, so a set changed since they were read is refused and nothing is written. The page's data is then read again, whatever the outcome.
- **Edit nominations** follows the cards while `canAddAnother` of the facts says another can be added and neither lock is on, and leads to the editor's entry, where the elections of the entity's nominations are chosen already. It is never shown in place of the nominations: there the main button leads into the editor.
- **What came of it** is said above the cards: that the nomination was deleted, as a status; or, for a write that was refused or failed, the message the editor shows for the same reason, with the card kept. A write refused for the answers lock shows the note that nominations can no longer be changed; where the data read again already shows the lock's note above the title, the region holds only that note's sentence, for assistive technology, so the page shows one note and one Contact support button.

### The main button

It leads on to the entity's next task and reads "continue", or back to the entity's home and reads "return" when no task is left. For an entity with no nomination it leads into the editor where an entry is offered, and reads what the home's nomination task reads; where none is offered it returns to the home. It is in its loading form until the tasks of an entity with a nomination are known.

Return follows it and leads to the entity's home wherever the main button leads elsewhere. It is not rendered while the main button returns there itself, nor while the entity's tasks are not known.

### What the page reads

- The nominations are those the entity-level load read, each with the names it is shown with, so the cards are in the server-rendered markup and the page looks nothing up.
- Whether an entry is offered is read from `nominationScope` of the page's data: the facts the load of the nominations tree states, on which the editor's guard decides who is let in. The page and the guard therefore agree, and each state is in the server-rendered markup. On a page whose data holds no facts no entry is offered, and an empty view under no lock says nothing in place of the nominations.
- On a page whose data holds no entity the list is not known, and neither a card nor a sentence in place of the nominations is shown.
- Everything that differs between entity types is read from the descriptor of the selected entity's type, or is a text whose key the page builds from that type.

### Settings

- `access.contestantEditing`: Anything but `open` closes the editor. `nominationsLocked` shows the note with the reason `nominationsLocked`, and `locked` with the reason `nominationsAnswersLocked`. Read as the context's `nominationsLocked` and `answersLocked`.

### Accessibility

- Each card is an `<article>` named by its heading, and the cards are the items of a list that states its role, so that it stays a list where its markers are styled away.
- A label and its value are a `<dt>` and `<dd>` pair, the label above the value at every width, and a long value wraps at any character.
- The note precedes the page title in reading order.
- Pressing Delete moves focus to the card's Confirm, which the question describes; Cancel moves it back to the card's Delete. After a confirmed delete focus moves to the main button. The message of a refused delete is an alert, and the line that one was deleted a status message; both regions are always rendered.
- After a notice is dismissed focus moves to its card, which can take focus but is not a tab stop. A failed dismissal is an alert.
- Return is named by its text and is the tab stop after the main button. Nothing on the page is announced as unavailable.
-->

<script lang="ts">
  import { log } from '@openvaa/app-shared';
  import { tick } from 'svelte';
  import { NominationCard } from '#contestant/components/nominationCard/index.ts';
  import { NotEditableNote } from '#contestant/components/notEditableNote/index.ts';
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
  import { ErrorMessage } from '#lib/components/errorMessage/index.ts';
  import {
    NOMINATION_REFUSAL_MESSAGE,
    parentNoticeSentence,
    refusalOf,
    typedParentNameOf
  } from '#lib/contestant/nominations/index.ts';
  import { nominationsViewTarget } from '#lib/contestant/tasks/index.ts';
  import { entityDescriptorOf, servedEntityTypeOf } from '#lib/contestant/utils/entityDescriptor.ts';
  import { createEntityNotices, parentNoticeOf } from '#lib/contestant/utils/entityNotices.svelte.ts';
  import { rereadPageData } from '#lib/contestant/utils/rereadPageData.ts';
  import { getContestantContext } from '#lib/contexts/contestant/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { ContactSupport } from '#lib/dynamic-components/contactSupport/index.ts';
  import { managedNominationsOf, selectionOfContests, selectionSearch } from './(edit)/stepSelection';
  import type { NominationCardRow } from '#contestant/components/nominationCard/index.ts';
  import type { DesiredNomination, EntityNomination } from '#lib/api/base/dataWriter.type.ts';
  import type { NominationRefusal, ParentNotice } from '#lib/contestant/nominations/index.ts';
  import type { NominationsViewTarget } from '#lib/contestant/tasks/index.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // nominations, nominationsLocked, answersLocked, taskState, selectedEntity and actAs are reactive accessors: read via contestantCtx.X inside the tracking scope, never destructured.
  const contestantCtx = getContestantContext();
  const { getRoute, t } = contestantCtx;
  const { pageStyles } = getLayoutContext();

  /** The label the page's logged failures start with. */
  const LOG_LABEL = '[Contestant app nominations]';

  ////////////////////////////////////////////////////////////////////
  // What the view shows
  ////////////////////////////////////////////////////////////////////

  /** Which sentence stands in place of the nominations: a nomination can be defined, nominations cannot be edited, or no election admits the entity. */
  type EmptyKind = 'define' | 'locked' | 'noElection';

  /** The part of the key of the sentence of each kind that comes before the entity type. */
  const EMPTY_SENTENCE = {
    define: 'emptyEditable',
    locked: 'empty',
    noElection: 'emptyNoElection'
  } as const satisfies Record<EmptyKind, string>;

  /** The label of the main button, by what it does. Leading into the editor it reads what the home's nomination task reads. */
  const BUTTON_LABEL: Record<NominationsViewTarget['action'], TranslationKey> = {
    continue: 'common.continue',
    return: 'common.return',
    define: 'contestantApp.home.nomination.enter'
  };

  /** What differs by entity type beyond a text's key. */
  const descriptor = $derived(entityDescriptorOf(contestantCtx.selectedEntity?.type));
  /** The type whose texts the page shows: each text that differs by type alone has a key ending in it. */
  const textType = $derived(servedEntityTypeOf(contestantCtx.selectedEntity?.type));
  const nominations = $derived(contestantCtx.nominations);

  /** Whether the view lists nominations or says there are none. `undefined` while the list is not known, which is not an empty list. */
  const viewState = $derived.by((): 'listed' | 'empty' | undefined => {
    if (nominations === undefined) return undefined;
    return nominations.length > 0 ? 'listed' : 'empty';
  });

  /** The reason the note gives: the lock on answers when it is on, which closes every edit, and otherwise the lock on nominations. `undefined` while neither lock is on, when no note is shown. */
  const lockReason = $derived.by((): 'nominationsLocked' | 'nominationsAnswersLocked' | undefined => {
    if (contestantCtx.answersLocked) return 'nominationsAnswersLocked';
    if (contestantCtx.nominationsLocked) return 'nominationsLocked';
    return undefined;
  });

  /** The facts the editor's guard decides on. `undefined` on a page whose data holds none. */
  const facts = $derived(data.nominationScope);

  /** Whether an entry to the editor is offered: nominations can be edited and an election admits the entity. */
  const entryOffered = $derived(!!facts && facts.editable && facts.admissibleElectionIds.length > 0);

  /** Which sentence stands in place of the nominations. `undefined` where the page knows none to be true: no entry is offered, no lock is on, and the facts do not say that nominations can be edited. */
  const emptyKind = $derived.by((): EmptyKind | undefined => {
    if (entryOffered) return 'define';
    if (lockReason) return 'locked';
    return facts?.editable ? 'noElection' : undefined;
  });

  ////////////////////////////////////////////////////////////////////
  // Edit and Delete
  ////////////////////////////////////////////////////////////////////

  /** The nominations the editor manages, as the page shows them. */
  const writable = $derived(managedNominationsOf(nominations, facts));

  /** Whether the cards of those nominations offer Edit and Delete: an entry to the editor is offered and neither lock is on, as the settings stand now. */
  const cardActionsOffered = $derived(
    entryOffered && !contestantCtx.nominationsLocked && !contestantCtx.answersLocked && writable.length > 0
  );

  /** Whether Edit nominations follows the cards: another can be added, and neither lock is on, as the settings stand now. */
  const addOffered = $derived(
    entryOffered && !!facts?.canAddAnother && !contestantCtx.nominationsLocked && !contestantCtx.answersLocked
  );

  /** The ids of the nominations whose cards offer Edit and Delete. */
  const actionIds = $derived(new Set(cardActionsOffered ? writable.map((nomination) => nomination.id) : []));

  /** Where Edit leads: the details step, with the election and the constituency of every nomination the editor manages chosen. For an entity that chooses several constituencies in one election, each constituency is chosen in its own nomination's election alone. */
  const editHref = $derived(
    getRoute.current({
      route: 'ContestantAppNominationDetails',
      ...selectionSearch(
        selectionOfContests({
          contests: writable.map(({ electionId, constituencyId }) => ({ electionId, constituencyId })),
          severalConstituencies: !!facts?.severalConstituencies
        })
      )
    })
  );

  /** What a confirmed delete left to say: that it was done, or why it was not. */
  type DeleteOutcome = 'deleted' | NominationRefusal;

  /** The id of the nomination whose card asks to confirm its delete. */
  let confirming = $state<string | undefined>();
  /** Whether a delete is being written. */
  let deleting = $state(false);
  /** What the last confirmed delete left to say. */
  let deleteOutcome = $state<DeleteOutcome | undefined>();
  /** The list of cards, through which focus is moved inside a card. */
  let cardList = $state<HTMLElement | undefined>();

  /**
   * Move focus to the element a test id names inside the card of a nomination, once the page shows what was just changed.
   */
  async function focusInCard(nominationId: string, testId: string): Promise<void> {
    await tick();
    const card = cardList?.querySelector<HTMLElement>(`[data-nomination-id="${CSS.escape(nominationId)}"]`);
    card?.querySelector<HTMLElement>(`[data-testid="${testId}"]`)?.focus();
  }

  /**
   * Show or take back a card's question whether its nomination is to be deleted. Nothing is written.
   */
  function setConfirming(nomination: EntityNomination, open: boolean): void {
    confirming = open ? nomination.id : undefined;
    if (open) deleteOutcome = undefined;
  }

  /**
   * Write the nominations the editor manages, as the page shows them, without one of them, and read the page's data again.
   */
  async function confirmDelete(nomination: EntityNomination): Promise<void> {
    if (deleting) return;
    deleting = true;
    const readFrom = writable;
    const desired: Array<DesiredNomination> = readFrom
      .filter((other) => other.id !== nomination.id)
      .map(({ id, electionId, constituencyId, electionSymbol }) => ({
        id,
        electionId,
        constituencyId,
        electionSymbol,
        parent: { kind: 'keep' as const }
      }));
    // A rejection's message can hold the backend's own text, so it is logged and never shown.
    const result = await Promise.resolve()
      .then(() => contestantCtx.setEntityNominations(desired, readFrom))
      .catch((e) => {
        log.error(`${LOG_LABEL} Error deleting a nomination: ${e?.message}`);
        return undefined;
      });
    // The page's loads are run again whatever the outcome, so that the nominations, the settings and the entity's tasks are those the database holds.
    await rereadPageData(LOG_LABEL);
    deleting = false;
    confirming = undefined;
    deleteOutcome = refusalOf(result) ?? 'deleted';
    if (deleteOutcome === 'deleted') {
      await tick();
      document.querySelector<HTMLElement>('[data-testid="contestant-nominations-continue"]')?.focus();
    } else {
      await focusInCard(nomination.id, 'contestant-nomination-delete');
    }
  }

  /**
   * The rows of a nomination's card: its constituency, what it stands under when it stands under something, its election symbol when it has one, and its state. A parent name the editor typed is shown with the line that it is a request.
   */
  function rowsOf(nomination: EntityNomination): Array<NominationCardRow> {
    const rows: Array<NominationCardRow> = [
      { label: t('common.constituency'), value: nomination.constituencyName, testId: 'nomination-constituency' }
    ];
    const typedParentName = typedParentNameOf(nomination);
    if (nomination.parent)
      rows.push({
        label: t(descriptor.nominationParentLabel),
        value: nomination.parent.name || nomination.parent.shortName,
        testId: 'nomination-parent'
      });
    else if (typedParentName)
      rows.push({
        label: t(descriptor.nominationParentLabel),
        value: typedParentName,
        testId: 'nomination-parent',
        line: { text: t('contestantApp.nominations.requestedParent'), testId: 'nomination-requested-parent' }
      });
    if (nomination.electionSymbol)
      rows.push({
        label: t(`common.electionSymbol.${textType}`),
        value: nomination.electionSymbol,
        testId: 'nomination-election-symbol'
      });
    rows.push({
      label: t('contestantApp.nominations.state.label'),
      value: nomination.confirmed ? t('common.confirmed') : t('contestantApp.nominations.state.pending'),
      testId: 'nomination-state'
    });
    return rows;
  }

  ////////////////////////////////////////////////////////////////////
  // What came of a requested parent
  ////////////////////////////////////////////////////////////////////

  /** The entity's decided notices, read as its editor or, in act-as, as an administrator. */
  const notices = createEntityNotices(() => {
    const entity = contestantCtx.selectedEntity;
    return entity && { type: entity.type, id: entity.id, asAdmin: !!contestantCtx.actAs };
  });

  // Read again whenever the selected entity or the act-as state changes.
  $effect(() => {
    notices.load();
  });

  /** The id of the notice whose dismissal failed last, so that the failure is said on its own card. */
  let dismissFailedId = $state<string | undefined>();

  /**
   * Dismiss a notice. Once it is dismissed, the page's data is read again and focus moves to the card it was on, as its Dismiss is gone.
   */
  async function dismissNotice(nominationId: string, notice: ParentNotice): Promise<void> {
    dismissFailedId = undefined;
    if (!(await notices.dismiss(notice.id))) {
      dismissFailedId = notice.id;
      return;
    }
    await rereadPageData(LOG_LABEL);
    await tick();
    cardList?.querySelector<HTMLElement>(`[data-nomination-id="${CSS.escape(nominationId)}"]`)?.focus();
  }

  ////////////////////////////////////////////////////////////////////
  // The button
  ////////////////////////////////////////////////////////////////////

  /** Where the main button leads and what it does. `undefined` while the entity's tasks are not known. */
  const target = $derived(nominationsViewTarget(contestantCtx.taskState, { entryOffered }));

  ////////////////////////////////////////////////////////////////////
  // Styling
  ////////////////////////////////////////////////////////////////////

  // The shaded background sets the cards off from the page, so the overlay is pushed while cards are listed and reverted with them.
  $effect(() => {
    if (viewState === 'listed') return pageStyles.push({ drawer: { background: 'bg-base-200' } });
  });
</script>

<MainContent
  title={t('contestantApp.nominations.title')}
  data-testid="contestant-nominations"
  data-nominations-state={viewState}
  data-nominations-locked={lockReason ? 'true' : 'false'}
  data-nominations-editable={entryOffered ? 'true' : 'false'}>
  {#snippet note()}
    {#if lockReason}
      <NotEditableNote reason={lockReason} data-testid="contestant-nominations-locked-note" />
    {/if}
  {/snippet}

  <!-- What a confirmed delete came to. Both regions are always rendered, so that a message put into one is announced. -->
  <div
    role="alert"
    data-testid="contestant-nominations-delete-message"
    data-outcome={deleteOutcome && deleteOutcome !== 'deleted' ? deleteOutcome : undefined}>
    {#if deleteOutcome === 'answersLocked' && lockReason}
      <p class="sr-only">{t('contestantApp.common.nominationsNotEditableAnswersLocked')}</p>
    {:else if deleteOutcome === 'answersLocked'}
      <NotEditableNote reason="nominationsAnswersLocked" class="mb-lg" />
    {:else if deleteOutcome === 'nominationsLocked' && lockReason}
      <p class="sr-only">{t('contestantApp.common.nominationsNotEditable')}</p>
    {:else if deleteOutcome === 'nominationsLocked'}
      <NotEditableNote reason="nominationsLocked" class="mb-lg" />
    {:else if deleteOutcome && deleteOutcome !== 'deleted'}
      <ErrorMessage inline message={t(NOMINATION_REFUSAL_MESSAGE[deleteOutcome])} class="mb-lg" />
    {/if}
  </div>
  <div role="status" data-testid="contestant-nominations-deleted">
    {#if deleteOutcome === 'deleted'}
      <p class="mb-lg text-center">{t('contestantApp.nominations.deleted')}</p>
    {/if}
  </div>

  {#if viewState === 'listed' && nominations}
    {#if notices.failed === 'load'}
      <p class="mb-lg text-warning text-center" data-testid="contestant-nominations-notices-load-failed">
        {t('contestantApp.nominations.parentNotice.loadFailed')}
      </p>
    {/if}
    <p class="text-center">
      {t(
        entryOffered
          ? `contestantApp.nominations.descriptionEditable.${textType}`
          : `contestantApp.nominations.description.${textType}`
      )}
    </p>
    <ul
      class="mt-lg gap-lg flex list-none flex-col self-stretch pl-0"
      role="list"
      bind:this={cardList}
      data-testid="contestant-nominations-list">
      {#each nominations as nomination (nomination.id)}
        {@const parentNotice = parentNoticeOf(notices.current, nomination.id)}
        <li>
          <NominationCard
            title={nomination.electionName}
            titleTestId="nomination-election"
            rows={rowsOf(nomination)}
            data-testid="contestant-nomination"
            data-nomination-id={nomination.id}
            data-confirmed={nomination.confirmed ? 'true' : 'false'}
            tabindex={-1}>
            {#if parentNotice}
              {@const sentence = parentNoticeSentence(parentNotice, nomination, textType)}
              <div
                class="bg-base-200 p-md mt-md gap-sm flex flex-col rounded-md"
                data-testid="nomination-parent-notice">
                <p>{t(sentence.key, sentence.values)}</p>
                {#if parentNotice.reason}
                  <dl>
                    <dt class="font-bold">{t('contestantApp.nominations.parentNotice.reasonLabel')}</dt>
                    <dd class="wrap-anywhere whitespace-pre-line" data-testid="nomination-parent-notice-reason">
                      {parentNotice.reason}
                    </dd>
                  </dl>
                {/if}
                {#if !contestantCtx.actAs}
                  <Button
                    type="button"
                    text={t('contestantApp.nominations.parentNotice.dismiss')}
                    disabled={!!notices.dismissing}
                    loading={notices.dismissing === parentNotice.id}
                    onclick={() => dismissNotice(nomination.id, parentNotice)}
                    class="self-end"
                    data-testid="nomination-parent-notice-dismiss" />
                {/if}
                {#if dismissFailedId === parentNotice.id}
                  <p role="alert" class="text-error" data-testid="nomination-parent-notice-dismiss-failed">
                    {t('contestantApp.nominations.parentNotice.dismissFailed')}
                  </p>
                {/if}
              </div>
            {/if}
            {#if !nomination.confirmed}
              <p class="small-info mt-md" data-testid="nomination-pending-note">
                {t('contestantApp.nominations.state.pendingInfo')}
              </p>
            {/if}
            {#if actionIds.has(nomination.id)}
              <!-- Delete and Edit share a row where both fit, and stack where they do not; the inline question of Delete takes the whole row in place of both. -->
              <div class="mt-md gap-sm grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))]">
                <div class={confirming === nomination.id ? 'col-span-full' : undefined}>
                  <ButtonWithConfirmation
                    confirmationType="inline"
                    bind:open={() => confirming === nomination.id, (open) => setConfirming(nomination, open)}
                    text={t('contestantApp.nominations.delete')}
                    icon="removeFromList"
                    iconPos="left"
                    color="warning"
                    disabled={deleting}
                    modalTitle={t('contestantApp.nominations.deletePrompt')}
                    confirmLabel={t('contestantApp.nominations.deleteConfirm')}
                    cancelLabel={t('contestantApp.nominations.deleteCancel')}
                    onConfirm={() => confirmDelete(nomination)}
                    data-testid="contestant-nomination-delete" />
                </div>
                {#if confirming !== nomination.id}
                  <Button
                    text={t('contestantApp.nominations.edit')}
                    icon="create"
                    iconPos="left"
                    href={editHref}
                    data-testid="contestant-nomination-edit" />
                {/if}
              </div>
            {/if}
          </NominationCard>
        </li>
      {/each}
    </ul>
    {#if addOffered}
      <Button
        class="mt-lg"
        text={t('contestantApp.nominations.add')}
        icon="addToList"
        iconPos="left"
        href={getRoute.current('ContestantAppNominationElections')}
        data-testid="contestant-nominations-add" />
    {/if}
  {:else if viewState === 'empty' && emptyKind}
    <p class="text-center" data-testid="contestant-nominations-empty" data-empty={emptyKind}>
      {t(`contestantApp.nominations.${EMPTY_SENTENCE[emptyKind]}.${textType}`)}
    </p>
    {#if emptyKind === 'noElection'}
      <ContactSupport class="mt-lg" />
    {/if}
  {/if}

  {#snippet primaryActions()}
    {#if target}
      <Button
        variant="main"
        text={t(BUTTON_LABEL[target.action])}
        href={getRoute.current(target.route)}
        data-testid="contestant-nominations-continue"
        data-action={target.action} />
    {:else}
      <Button variant="main" text={t('common.continue')} loading data-testid="contestant-nominations-continue" />
    {/if}
    {#if target && target.action !== 'return'}
      <Button
        text={t('common.return')}
        href={getRoute.current('ContestantAppEntityHome')}
        data-testid="contestant-nominations-return" />
    {/if}
  {/snippet}
</MainContent>
