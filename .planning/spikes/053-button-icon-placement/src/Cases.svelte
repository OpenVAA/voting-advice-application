<!-- The places of the app where the button is used, with the classes those places have. `edit()` gives the class a page would need with the new button. -->
<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
  import { InfoBadge } from '#lib/components/infoBadge/index.ts';
  import { QuestionActions } from '#lib/components/questions/index.ts';
  import { bed } from './bed.svelte';
  import Case from './Case.svelte';
  import { t } from './stubs/t';

  const nothing = () => {};
  const edit = (side: string, edited: string, now = '') => (side === 'new' && bed.knobs.edits === 'edited' ? edited : now);
</script>

{#snippet field()}<div class="bg-base-300 text-secondary min-h-touch flex grow items-center rounded-lg px-12 text-sm">Search by name</div>{/snippet}

<Case app="voter" title="Main actions of a page" where="intro, elections, questions, no nominations">
  {#snippet children()}
    <div class="flex w-full flex-col items-center">
      <Button variant="main" icon="next" text={t('common.continue')} />
      <Button text={t('common.returnHome')} />
    </div>
  {/snippet}
</Case>

<Case app="voter" title="Question actions" where="QuestionActions, OpinionQuestion" note="Icons above the text stay: neither a start nor an end. This is the one other position that is used.">
  {#snippet children()}<QuestionActions answered separateSkip onNext={nothing} onPrevious={nothing} onDelete={nothing} />{/snippet}
</Case>

<Case app="voter" title="Question actions, tight" where="QuestionActions variant=tight" note="Next must be told to stand at the end of its cell once it is no longer full width.">
  {#snippet children(side)}
    <div class={edit(side, '[&_[data-testid=question-next]]:justify-self-end [&_[data-testid=question-delete]]:justify-self-center')}>
      <QuestionActions variant="tight" answered onNext={nothing} onPrevious={nothing} onDelete={nothing} />
    </div>
  {/snippet}
</Case>

<Case app="voter" title="Read more, skip a category" where="QuestionExtendedInfoButton, category page">
  {#snippet children()}
    <div class="gap-md flex w-full flex-col items-center">
      <Button icon="info" iconPos="left" text={t('common.readMore')} />
      <Button variant="main" text={t('common.continue')} />
      <Button icon="skip" color="secondary" class="justify-center" text={t('questions.category.skip')} />
    </div>
  {/snippet}
</Case>

<Case app="voter" title="Head of the results" where="results layout" note="The text-only button is in a block of its own. As wide as its text it falls to the start of that block, which a page has to undo.">
  {#snippet children(side)}
    <div class="text-center">
      <p>These are your best matches.</p>
      <div class="mt-md mx-auto max-w-sm">
        <ButtonWithConfirmation text={t('common.resetAnswers')} color="warning" modalTitle={t('results.clearAnswers.question')} onConfirm={nothing} class={edit(side, bed.knobs.textOnly === 'fit' ? 'mx-auto' : '')} />
      </div>
    </div>
  {/snippet}
</Case>

<Case app="voter" title="Clear your answers, the dialog" where="ClearAnswersModal, the located layout" note="A column that stretches its buttons. Narrower ones fall to its start, so the column has to centre them.">
  {#snippet children(side)}
    <div class="mx-auto flex w-full max-w-md flex-col {edit(side, 'items-center')}">
      <Button color="warning" text={t('common.resetAnswers')} />
      <Button text={t('common.cancel')} />
    </div>
  {/snippet}
</Case>

<Case app="voter" title="Filters and search" where="EntityListWithControls">
  {#snippet children()}
    <div class="gap-lg flex flex-row-reverse justify-between">
      {@render field()}
      <Button icon="filter" iconPos="left" class="!w-auto" color="warning" text={t('entityFilters.filterButtonLabel')}>
        {#snippet badge()}<InfoBadge text={2} />{/snippet}
      </Button>
    </div>
  {/snippet}
</Case>

<Case app="voter" title="Bookmarks" where="bookmarks page, BookmarksExport">
  {#snippet children()}
    <div class="flex w-full flex-col items-center">
      <Button variant="main" icon="compare" class="mt-lg" text={t('bookmarks.compare.open')} />
      <div class="mt-sm flex flex-wrap justify-center">
        <Button icon="share" iconPos="left" class="w-auto" text={t('bookmarks.export.share')} />
        <Button icon="copy" iconPos="left" class="w-auto" text={t('bookmarks.export.copy')} />
        <Button icon="mail" iconPos="left" class="w-auto" text={t('bookmarks.export.email')} />
      </div>
    </div>
  {/snippet}
</Case>

<Case app="voter" title="Your earlier answers are in use" where="SavedAnswersPopup, a dialog" note="Today the icons of the lower two are at the far end, away from their text.">
  {#snippet children()}
    <div class="mx-auto flex w-full max-w-md flex-col items-center">
      <Button variant="main" icon="results" text={t('questions.savedAnswers.results')} />
      <Button icon="opinion" text={t('questions.savedAnswers.questions')} />
      <Button icon="close" color="warning" text={t('common.resetAnswers')} />
    </div>
  {/snippet}
</Case>

<Case app="voter" title="Save answers, data consent" where="AnswerSavingPage, DataConsent">
  {#snippet children()}
    <div class="gap-lg flex w-full flex-col items-center">
      <div class="flex w-full flex-col items-center">
        <Button variant="main" icon="save" text={t('components.answerSaving.ask.save')} />
        <Button text={t('components.answerSaving.ask.dontSave')} />
      </div>
      <div class="flex w-full flex-col items-center">
        <Button variant="main" icon="check" iconPos="left" disabled text={t('privacy.dataConsentLabel.granted')} />
        <Button color="warning" text={t('privacy.dataConsentLabel.denied')} />
      </div>
    </div>
  {/snippet}
</Case>

<Case app="voter" title="Top bar" where="VoterTopBarActions" wide>
  {#snippet children()}
    <div class="flex items-center justify-end">
      <Button variant="icon" icon="feedback" text="Feedback" />
      <Button variant="icon" icon="help" text="Help" />
      <Button variant="responsive-icon" icon="results" text={t('results.title.results')} />
    </div>
  {/snippet}
</Case>

<Case app="contestant" title="Tasks of the home page" where="contestant home" note="In a list the buttons stay at the start, so their icons make a column. In the centre they would not.">
  {#snippet children()}
    <ol class="soft-min-w-sm m-0 list-none pl-0">
      <li><Button icon="check" iconPos="left" text={t('contestantApp.home.preview')} /></li>
      <li>
        <Button icon="profile" iconPos="left" text="Fill in your basic information">{#snippet badge()}<InfoBadge text={3} />{/snippet}</Button>
      </li>
      <li><Button icon="opinion" iconPos="left" text="Answer the questions on your opinions" /></li>
      <li><Button icon="locked" iconPos="left" disabled text="Preview your profile" /></li>
    </ol>
    <div class="mt-lg flex w-full flex-col items-center">
      <Button variant="main" icon="next" text={t('common.continue')} />
      <Button icon="logout" color="warning" text={t('common.logout')} />
    </div>
  {/snippet}
</Case>

<Case app="contestant" title="A nomination" where="nominations page">
  {#snippet children()}
    <div class="gap-sm grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))]">
      <div><ButtonWithConfirmation text={t('contestantApp.nominations.delete')} icon="removeFromList" iconPos="left" color="warning" modalTitle={t('contestantApp.nominations.deletePrompt')} onConfirm={nothing} /></div>
      <Button text={t('contestantApp.nominations.edit')} icon="create" iconPos="left" />
    </div>
    <Button class="mt-lg" text={t('contestantApp.nominations.add')} icon="addToList" iconPos="left" />
  {/snippet}
</Case>

<Case app="contestant" title="Back to all questions" where="contestant questions and settings, prominent">
  {#snippet children()}
    <div class="flex w-full flex-col items-center gap-8">
      <Button variant="prominent" icon="previous" iconPos="left" text="Return to all questions" />
      <Button variant="prominent" text="Show all questions" />
    </div>
  {/snippet}
</Case>

<Case app="contestant" title="Sign-in" where="login pages, text only">
  {#snippet children()}
    <div class="flex w-full flex-col items-center">
      <Button variant="main" text="Sign in" />
      <Button text={t('common.account.forgotPassword')} />
      <Button text={t('contestantApp.help.title')} />
      <Button text={t('contestantApp.common.voterApp')} />
    </div>
  {/snippet}
</Case>

<Case app="admin" title="Home page of the Admin App" where="admin home" wide>
  {#snippet children()}
    <section class="gap-sm flex flex-col">
      <Button icon="settings" iconPos="left" text="Settings" />
      <Button icon="opinion" iconPos="left" text="Questions" />
      <Button icon="candidates" iconPos="left" text="Candidates and parties" />
    </section>
  {/snippet}
</Case>

<Case app="admin" title="Tools of the questions page" where="admin questions" wide note="Most of the icons that change side are here and in Branding: they have no position today, and get the end by default.">
  {#snippet children()}
    <div class="gap-sm flex flex-wrap items-center">
      <Button variant="main" icon="create" class="w-auto" text={t('adminApp.questions.actions.addCategory')} />
      <Button icon="upload" class="w-auto" text={t('adminApp.import.actions.import')} />
      <Button icon="download" class="w-auto" text={t('adminApp.import.actions.export')} />
      <Button icon="sort" class="w-auto" text={t('adminApp.questions.actions.reorder')} />
    </div>
    <div class="mt-md gap-sm flex flex-wrap items-center">
      <Button icon="hide" color="secondary" class="w-auto" text={t('adminApp.questions.unpublish.question')} />
      <Button icon="trash" color="warning" class="w-auto" text={t('adminApp.questions.delete.question')} />
    </div>
  {/snippet}
</Case>

<Case app="admin" title="Setup and editors" where="admin setup, editors" wide>
  {#snippet children()}
    <div class="gap-md flex flex-col">
      <Button icon="previous" iconPos="left" class="w-auto self-start" text="All questions" />
      <Button icon="next" iconPos="right" class="w-auto self-start" text="Next step" />
      <Button icon="previous" iconPos="left" text="Previous step" />
    </div>
  {/snippet}
</Case>

<Case app="admin" title="Partner logos" where="PartnerLogoList, secondary" wide>
  {#snippet children()}
    <div class="gap-sm flex flex-wrap">
      <Button variant="secondary" icon="moveUp" class="w-auto max-w-full" text="Move up" />
      <Button variant="secondary" icon="moveDown" class="w-auto max-w-full" text="Move down" />
      <ButtonWithConfirmation variant="secondary" icon="trash" color="warning" class="w-auto max-w-full" text="Remove" modalTitle="Remove this logo?" onConfirm={nothing} />
    </div>
  {/snippet}
</Case>

<Case app="admin" title="End of a dialog" where="AdminDialog, FormActions" wide>
  {#snippet children()}
    <div class="flex w-full flex-col items-center">
      <Button variant="main" text="Save" />
      <Button text={t('common.cancel')} />
    </div>
  {/snippet}
</Case>

<Case app="states" title="States and long texts" where="Button">
  {#snippet children()}
    <div class="flex w-full flex-col items-center gap-8">
      <Button variant="main" icon="next" text="Continue to the questions on your own constituency and its candidates" />
      <Button icon="info" text="Read more about how the matches between you and the candidates are worked out" />
      <Button variant="main" loading text="Save" />
      <Button loading text="Save" />
      <Button icon="replay" suffix="(in 12s)" disabled text="Send again" />
      <Button variant="secondary" icon="create" text="Add a line" />
      <Button variant="secondary" text="Add a line" />
    </div>
  {/snippet}
</Case>
