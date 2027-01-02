/**
 * Central testId constants for all E2E tests.
 *
 * Every `data-testid` attribute used in the application must be defined here.
 * Tests import from this file to ensure testId strings are consistent between the Svelte components and Playwright locators.
 *
 * Structure: `testIds.<app>.<page>.<element>`, with kebab-case values. A routed page's root is `page`, a gate view's root is `container`.
 */
export const testIds = {
  contestant: {
    // The status line under a field whose text is saved as it is typed. Carries data-status="idle" | "saving" | "saved" | "failed" | "changed".
    autosaveStatus: 'contestant-autosave-status',
    // The button after the status line while it says "changed": the write was refused because the entity was changed elsewhere, and the button saves the text again.
    autosaveSaveAgain: 'contestant-autosave-save-again',
    save: {
      // The message of a save refused because the entity was changed elsewhere since it was read, on the profile and both questions pages.
      changed: 'contestant-save-changed'
    },
    login: {
      // The login screen's root. Carries data-register-offered and data-answers-locked, each "true" | "false".
      page: 'contestant-login',
      // The login screen's entry that leads to the sign-in screen.
      signInLink: 'login-sign-in-link',
      // The login screen's entry that signs in with the identity provider. Rendered only while the provider's mode is served for an entity type.
      identityProviderSignIn: 'login-identity-provider-sign-in',
      // The message under the login screen's title. Carries data-reason="loginFailed" | "authError".
      notice: 'login-notice',
      // The two links under the login screen's entries: the help page and the voter app.
      helpLink: 'login-help-link',
      voterAppLink: 'login-voter-app-link',
      // The sign-in screen's root. Carries data-sign-in-state="idle" | "submitting" | "failed".
      signInPage: 'contestant-sign-in',
      email: 'login-email',
      submit: 'login-submit',
      // The message of a refused sign-in. On the sign-in screen it carries data-status, the status the refusal was answered with.
      errorMessage: 'login-errorMessage',
      // The error of the sign-in form's email field, and of its password field.
      emailError: 'login-email-error',
      passwordError: 'login-password-error',
      // The sign-in screen's link to the forgot-password page.
      forgotPasswordLink: 'login-forgot-password-link',
      // The sign-in screen's link for a user without a password, which leads to the forgot-password page too. Absent where neither the email nor the identity-provider mode is allowed.
      noPasswordYetLink: 'login-no-password-yet-link',
      // The sign-in screen's way back to the login screen.
      return: 'login-return',
      // The sentence that says answers are locked, on the login screen and on the sign-in screen. Rendered only while they are.
      answersLockedInfo: 'login-answers-locked-info',
      // The login screen's entry that leads to the registration screen. Rendered only where a registration mode is listed.
      registerLink: 'login-register-link'
    },
    common: {
      // The note a page shows while answers are locked, on the four pages that show it: an entity's home, its profile, its questions list and the page of one question. Carries data-reason="answersLocked".
      answersLockedWarning: 'contestant-answers-locked-warning',
      // The ContactSupport button, wherever the block is rendered. Scope it inside the host page's own marker when a page could hold two.
      contactSupport: 'contestant-contact-support'
    },
    entitySelection: {
      // Wrapper of every group on the profile selection screen. Rendered by that screen alone: the reach marker of its axe entries.
      list: 'contestant-entity-selection-list',
      // One <section> per entity type; carries data-entity-type="candidate" | "organization".
      group: 'contestant-entity-selection-group',
      // The <h2> of a group; present only when both types are listed.
      groupHeading: 'contestant-entity-selection-group-heading'
    },
    actAs: {
      // The banner an administrator sees on every page of an entity they act as.
      banner: 'contestant-act-as-banner',
      // The banner's line naming the lock that holds for the entity's own users; carries data-lock="locked" | "nominationsLocked" | "closed".
      lock: 'contestant-act-as-lock',
      // The banner's link back to the entity's page in the Admin App.
      exit: 'contestant-act-as-exit'
    },
    nothingToEdit: {
      // The MainContent of the view shown to a signed-in user with nothing to edit.
      container: 'contestant-nothing-to-edit',
      // The <dd> holding the signed-in email.
      email: 'contestant-nothing-to-edit-email',
      // The view's own LogoutButton.
      logout: 'contestant-nothing-to-edit-logout',
      // The view's link to the settings page.
      settingsLink: 'contestant-nothing-to-edit-settings'
    },
    profile: {
      submit: 'profile-submit',
      // imageUpload is the image <Input>'s outermost container (its containerProps testid), and it doubles as the PARENT HANDLE for that Input's error message: the portrait-upload error is addressed as `shared.inputError` chained inside this id, so no element exists on the page purely to be selected. There is deliberately no profile-scoped error id here — the shared one plus this container is the whole contract.
      imageUpload: 'profile-image-upload',
      // The Trash beside the thumbnail, in the image field's row, which clears the entity's image.
      imageRemove: 'profile-image-remove',
      // testids supporting the contestantProfilePage fixture. Placement:
      //  - infoItem: per-question wrapper around each editable info question in the contestantCtx.infoQuestions loop (un-keyed; fixture filters by label text).
      infoItem: 'contestant-profile-info-item',
      // Each category's <section> of the editable info questions, named by its heading through aria-labelledby, and that <h3>. Rendered only while the questions span two or more categories.
      infoCategory: 'contestant-profile-info-category',
      infoCategoryHeading: 'contestant-profile-info-category-heading',
      // The identity <section>. Carries data-entity-type="candidate" | "organization", data-name-state="editable" | "locked-confirmed" | "locked-answers" and data-entity-loaded="true" | "false".
      identity: 'contestant-profile-identity',
      // The sentence that says whether the name can be changed. Absent in the locked-answers state.
      nameNote: 'contestant-profile-name-note',
      // The two person-name <input>s of a candidate.
      firstName: 'profile-first-name',
      lastName: 'profile-last-name',
      // The outermost containers of an organization's two multilingual fields. Rendered for an organization alone: `name` is the reach marker of the organization profile scans.
      name: 'profile-name',
      shortName: 'profile-short-name',
      // The colour field's outermost container (its containerProps testid) and its hex <input>. Rendered for an organization alone. The field's error message is addressed as `shared.inputError` chained inside `color`.
      color: 'profile-color',
      colorHex: 'profile-color-hex',
      // The always-present alert region above the Save button. Carries data-outcome="failed" | "name-refused" while it holds a message.
      saveMessage: 'profile-save-message',
      // The sentence above the Save button, shown while a field holds an entry it refused, that names the field. It describes the Save button, which is then marked unavailable but stays focusable.
      saveReason: 'profile-save-reason',
      // The two buttons that leave the page: one discards the edits, the other is shown when there is nothing to save.
      cancel: 'profile-cancel',
      return: 'profile-return'
    },
    home: {
      statusMessage: 'contestant-home-status',
      logout: 'contestant-home-logout',
      // The <ol> of task rows. Carries data-task-state="pending" | "ready".
      tasks: 'contestant-home-tasks',
      // Each <li> of that list. Carries data-task="nomination" | "profile" | "questions" and data-status="complete" | "incomplete" | "blocked" | "pending".
      task: 'contestant-home-task',
      // The badge of a task row whose task is incomplete: the count of what is left, or a mark when there is nothing to count. Hidden from assistive technology.
      taskBadge: 'contestant-home-task-badge',
      // The three task buttons and the preview entry. The preview carries data-preview="open" | "closed".
      nomination: 'contestant-home-nomination',
      profile: 'contestant-home-profile',
      questions: 'contestant-home-questions',
      preview: 'contestant-home-preview',
      // The main action. Carries data-next-step="nomination" | "profile" | "questions" | "preview"; absent while the task state is pending.
      continue: 'contestant-home-continue',
      // The sentence that says why an entry is closed. Carries data-reason="noNomination" | "previewNotReady". Absent when nothing is closed.
      closedReason: 'contestant-home-closed-reason',
      // The tip shown once every task is complete.
      tip: 'contestant-home-tip',
      // The <li> of the email task: the first row of the task list, a Button that leads to the settings page (an <a> with the role `button`), whose label names the address awaiting its confirmation link. Absent unless the account's address is pending.
      emailPending: 'contestant-home-email-pending',
      // Switch profile, at the top of the home: a link to the app root. Absent unless the user edits several entities.
      switchProfile: 'contestant-home-switch-profile'
    },
    nominations: {
      // The nominations page. Carries data-nominations-state="listed" | "empty", data-nominations-locked="true" | "false" for whether the note is shown, and data-nominations-editable="true" | "false" for whether the page offers an entry to the editor.
      page: 'contestant-nominations',
      // The list of the entity's nominations.
      list: 'contestant-nominations-list',
      // One nomination's card. Carries data-confirmed="true" | "false".
      card: 'contestant-nomination',
      // The <dd>s of a card: read with a text assertion.
      election: 'nomination-election',
      constituency: 'nomination-constituency',
      parent: 'nomination-parent',
      electionSymbol: 'nomination-election-symbol',
      state: 'nomination-state',
      // The note under a card whose nomination is not confirmed.
      pendingNote: 'nomination-pending-note',
      // The empty-state sentence. Rendered only for a list known to be empty. Carries data-empty="define" | "locked" | "noElection".
      empty: 'contestant-nominations-empty',
      // The note shown while nominations cannot be edited. Carries data-reason="nominationsLocked" | "nominationsAnswersLocked".
      lockedNote: 'contestant-nominations-locked-note',
      // The page's one main button. Carries data-action="continue" | "return" | "define".
      continue: 'contestant-nominations-continue',
      // The link back to the entity's home, after a main button that leads elsewhere.
      return: 'contestant-nominations-return',
      // A card's Edit and Delete, on a card the editor manages while nominations can be edited.
      cardEdit: 'contestant-nomination-edit',
      cardDelete: 'contestant-nomination-delete',
      // The question a card asks after Delete, and its two buttons.
      deletePrompt: 'contestant-nomination-delete-prompt',
      deleteConfirm: 'contestant-nomination-delete-confirm',
      deleteCancel: 'contestant-nomination-delete-cancel',
      // What a confirmed delete came to: the alert of a refused one, which carries data-outcome, and the status of a done one.
      deleteMessage: 'contestant-nominations-delete-message',
      deleted: 'contestant-nominations-deleted',
      // The link to the editor's entry below the cards, while another nomination can be added.
      add: 'contestant-nominations-add',
      // The line under the parent value of a card whose parent is a name the user typed.
      requestedParent: 'nomination-requested-parent'
    },
    nominationEditor: {
      // The three pages.
      electionsPage: 'contestant-nomination-elections',
      electionsList: 'contestant-nomination-elections-list',
      // The sentence under the group while no election is chosen.
      electionsHint: 'contestant-nomination-elections-hint',
      electionsContinue: 'contestant-nomination-elections-continue',
      constituenciesPage: 'contestant-nomination-constituencies',
      constituenciesList: 'contestant-nomination-constituencies-list',
      // The section that stands in for a selector where the entity holds several nominations in one election.
      constituenciesKept: 'contestant-nomination-constituencies-kept',
      // The sentence shown when the chosen constituency holds no election the entity can stand in.
      constituenciesNoElection: 'contestant-nomination-constituencies-no-election',
      constituenciesContinue: 'contestant-nomination-constituencies-continue',
      // The details page. Carries data-editor-state="loading" | "ready" | "saving" | "error".
      detailsPage: 'contestant-nomination-details',
      changeSelection: 'contestant-nomination-change-selection',
      cards: 'contestant-nomination-details-list',
      // One card. Carries data-card-state="kept" | "new" | "removed", data-confirmed and data-moved, each "true" | "false".
      card: 'nomination-editor-card',
      cardElection: 'nomination-editor-election',
      cardConstituency: 'nomination-editor-constituency',
      cardPreviousConstituency: 'nomination-editor-previous-constituency',
      cardState: 'nomination-editor-state',
      confirmedNote: 'nomination-editor-confirmed-note',
      // Shown in place of the card's fields and Remove when confirmed nominations stand under the nomination.
      lockedNote: 'nomination-editor-locked-note',
      newNote: 'nomination-editor-new-note',
      // The symbol field's container, and its control.
      symbol: 'nomination-editor-symbol',
      symbolInput: 'nomination-editor-symbol-input',
      // The parent group of a card: the selector's root, under the id the page gives it.
      parent: 'nomination-editor-parent',
      // The name field of "Other": its container, and its control.
      other: 'nomination-editor-other',
      otherInput: 'nomination-editor-other-input',
      otherError: 'nomination-editor-other-error',
      remove: 'nomination-editor-remove',
      keep: 'nomination-editor-keep',
      removedNote: 'nomination-editor-removed-note',
      // The alert above the main button. Carries data-outcome="invalid" | "changed" | "hasCandidates" | "tooManyPending" | "failed".
      saveMessage: 'contestant-nomination-save-message',
      // The main button of the details page. Carries data-action="continue" | "return".
      submit: 'contestant-nomination-submit',
      // Cancel, on every step.
      cancel: 'contestant-nomination-cancel',
      // The status region of the election and constituency steps that says what a save the details step could not store came to, after its re-read forwarded the user there.
      forwardedMessage: 'contestant-nomination-forwarded-message'
    },
    questions: {
      card: 'contestant-questions-card',
      // The link in a card's heading to the question's own page.
      cardLink: 'contestant-questions-card-link',
      list: 'contestant-questions-list',
      start: 'contestant-questions-start',
      // The overview's shortcut to the next unanswered question, shown while some but not all are answered.
      continue: 'contestant-questions-continue',
      // The answer input of the single-question page; the questions list's inputs carry `cardAnswer`, so that a locator of the one never finds the other.
      answerInput: 'contestant-questions-answer',
      cardAnswer: 'contestant-questions-card-answer',
      commentInput: 'contestant-questions-comment',
      // The questions list's single-row open-answer field, shown while a question's open answer holds no text; typing into it turns it into `commentInput`.
      commentCompact: 'contestant-questions-comment-compact',
      saveButton: 'contestant-questions-save',
      // The sentence beside the Save button that says why it is disabled: the question is unanswered, or a multiple-choice selection is outside its limits.
      saveReason: 'contestant-questions-save-reason',
      // testids supporting the contestant fixture library's strict locator surface. Placement:
      //  - categoryExpander: questions overview <Expander> wrapper (un-keyed, filtered by hasText per category in fixture).
      //  - hero: figure inside the {#snippet hero()} block on the question page (parity with voter-questions-hero).
      //  - intro: the empty-state intro <div> shown when no answers exist.
      categoryExpander: 'contestant-questions-category-expander',
      hero: 'contestant-questions-hero',
      intro: 'contestant-questions-intro',
      // The neutral page of an entity with no opinion questions, and its one button.
      none: 'contestant-questions-none',
      noneReturn: 'contestant-questions-none-return'
    },
    secondFactor: {
      // The second-factor view shown in place of a page while the session owes the factor the project asks of its contestants.
      gate: 'contestant-second-factor-gate'
    },
    settings: {
      newPassword: 'settings-new-password',
      // The password confirmation input's id is `shared.account.passwordSetter.confirm`, which PasswordSetter.svelte sets itself.
      updateButton: 'settings-update-password',
      currentPassword: 'settings-current-password',
      currentPasswordError: 'settings-current-password-error',
      // The code form shown in place of the password fields while the session owes the account's second factor.
      passwordSecondFactor: 'settings-password-second-factor',
      // The status region that says the password was changed.
      passwordUpdated: 'settings-password-updated',
      // Deleting the account: the button that asks, and the one that deletes.
      deleteAccountStart: 'settings-delete-account',
      deleteAccountConfirm: 'settings-delete-account-confirm',
      // The locked control holding the account's address, or the pending address while it awaits its link.
      email: 'settings-email',
      // "Send again" for a pending address, the count at the end of its label and its polite status region.
      emailPendingResend: 'settings-email-pending-resend',
      emailPendingCountdown: 'settings-email-pending-countdown',
      emailPendingStatus: 'settings-email-pending-status',
      // "Use another email address": shows the address fields and the save button in its place.
      emailPendingChange: 'settings-email-pending-change',
      // The button that saves another address, and the alert of a save that failed for a reason other than the address.
      emailSave: 'settings-email-save',
      emailError: 'settings-email-error',
      // The page's way back to the app's root.
      return: 'settings-return'
    },
    preview: {
      container: 'contestant-preview-container',
      // The "shown beside its candidates as" line. Rendered for an organization alone: the reach marker of the organization preview scan.
      tag: 'contestant-preview-tag'
    },
    nav: {
      home: 'contestant-nav-home',
      profile: 'contestant-nav-profile',
      questions: 'contestant-nav-questions',
      settings: 'contestant-nav-settings',
      preview: 'contestant-nav-preview',
      nominations: 'contestant-nav-nominations',
      // The reason line under the menu's closed items. Carries the data-reason values of the home's closed-reason sentence.
      closedReason: 'contestant-nav-closed-reason',
      // The entity group's <section>; its heading names the selected entity.
      entityGroup: 'contestant-nav-entity-group',
      // The item that returns to the profile selection screen; rendered only for a user with several profiles.
      switchEntity: 'contestant-nav-switch-entity'
    },
    forgotPassword: {
      // The forgot-password page's root.
      page: 'contestant-forgot-password'
    },
    register: {
      // The registration screen's root. Carries data-modes (the listed modes, space-separated, in order), data-mode-selected and data-register-state="idle" | "checking".
      page: 'contestant-register',
      // One mode's option block, its radio and its open panel. Each carries data-mode.
      modeOption: 'register-mode-option',
      modeInput: 'register-mode-input',
      modePanel: 'register-mode-panel',
      // The error of the group of modes, shown when none is chosen.
      modesError: 'register-modes-error',
      // The identity provider's panel: a form whose Continue starts the provider's flow. Carries data-entity-types (the types it registers, space-separated, in order).
      identityProviderForm: 'register-identity-provider-form',
      // The group that asks which entity type to register, shown when the panel registers several; each of its radios, which carries data-entity-type; and its error, shown after Continue with none chosen.
      entityTypes: 'register-entity-types',
      entityTypeInput: 'register-entity-type-input',
      entityTypesError: 'register-entity-types-error',
      // The email control of the email mode's panel, and its error.
      email: 'register-email',
      emailError: 'register-email-error',
      // The code control and the registration screen's main button.
      code: 'register-code',
      submit: 'register-submit',
      // The error of the code field. Carries data-reason="required" | "unconfirmed".
      codeError: 'register-code-error',
      // The registration screen's link to the sign-in screen, and its way back to the login screen.
      loginLink: 'register-login-link',
      return: 'register-return',
      // The notice the registration screen shows a browser that has confirmed an address: its root, its links to the login and the forgot-password screens, and its Dismiss.
      registeredNotice: 'contestant-register-registered-notice',
      registeredNoticeLogin: 'contestant-register-registered-notice-login',
      registeredNoticeForgotPassword: 'contestant-register-registered-notice-forgot-password',
      registeredNoticeDismiss: 'contestant-register-registered-notice-dismiss',
      // The screen that asks for the address a valid code is registered with: its root, main button and way back.
      emailEntryPage: 'contestant-register-email',
      emailEntrySubmit: 'register-email-submit',
      emailEntryReturn: 'register-email-return',
      // The screen that signs in the holder of a used code: its root and main button. The root carries data-sign-in-state="idle" | "submitting" | "failed".
      signInPage: 'contestant-register-sign-in',
      signInSubmit: 'register-sign-in-submit',
      // That screen's refusal, its password field's error and its link to the forgot-password page.
      signInError: 'register-sign-in-error',
      signInPasswordError: 'register-sign-in-password-error',
      signInForgotPasswordLink: 'register-sign-in-forgot-password-link',
      // That screen's link for a user without a password, to the forgot-password page, and its way back. The link is absent where neither the email nor the identity-provider mode is allowed.
      signInNoPasswordYetLink: 'register-sign-in-no-password-yet-link',
      signInReturn: 'register-sign-in-return'
    },
    emailSent: {
      // The "email sent" screen's root. Carries data-wording="signIn" | "recovery" | "code", data-address="shown" | "none" and data-resend="waiting" | "ready".
      page: 'contestant-email-sent'
    },
    setPasswordGate: {
      // The set-password view's root. Carries data-set-password-state="idle" | "saving" | "failed".
      container: 'contestant-set-password-gate'
    },
    identityProviderError: {
      // The identity provider's error screen. Carries data-error-class="cancelled" | "retry" | "noRetry" | "noAccount".
      page: 'contestant-identity-provider-error',
      // The class's sentence.
      message: 'identity-provider-error-message',
      // The link to the registration page with the provider's option open, rendered while that mode is listed, and the way back to the login screen.
      tryAgain: 'identity-provider-error-try-again',
      return: 'identity-provider-error-return',
      // The sentence of the classes trying again may cure, whose own words open the support form.
      support: 'contestant-identity-provider-error-support'
    },
    identityProviderGate: {
      // The identity provider's view, shown in place of a protected page. Carries data-variant="new" | "returning", data-address-state="none" | "pending" | "proved", data-asks (space-separated: "email", "name"; '' with no form) and data-gate-state="idle" | "saving" | "failed".
      container: 'contestant-identity-provider-gate',
      // The variant's sentence, and the address shown with its label when there is nothing to ask.
      lead: 'identity-provider-gate-lead',
      address: 'identity-provider-gate-address',
      // The party's name and abbreviation fields, and the name's error.
      name: 'identity-provider-gate-name',
      nameError: 'identity-provider-gate-name-error',
      shortName: 'identity-provider-gate-short-name',
      // The button that mails the link again, the count of its wait at the end of its label, and the polite status region.
      resend: 'identity-provider-gate-resend',
      countdown: 'identity-provider-gate-countdown',
      status: 'identity-provider-gate-status',
      // The button that gives another address in place of the pending one.
      changeAddress: 'identity-provider-gate-change-address',
      // The main button, the message of a failed save, and the button that signs the user out.
      submit: 'identity-provider-gate-submit',
      error: 'identity-provider-gate-error',
      logout: 'identity-provider-gate-logout'
    },
    passwordReset: {
      // The password-reset page's root.
      page: 'contestant-password-reset'
    },
    terms: {
      checkbox: 'terms-checkbox',
      // The advance button of the terms-of-use view. It lives in the view itself (lib/contestant/gates/TermsOfUseGate.svelte), inside its {#snippet primaryActions()} block — NOT inside TermsOfUseForm.svelte, which renders only the checkbox.
      submit: 'terms-of-use-submit',
      // The box by which the user opts out of the collection of usage data (lib/contestant/components/termsOfUse/TrackingOptOut.svelte). The view renders it after the form, only while there is a consent choice to make.
      trackingOptOut: 'terms-tracking-opt-out'
    },
    help: {
      home: 'contestant-help-home'
    },
    privacy: {
      home: 'contestant-privacy-home'
    }
  },
  admin: {
    login: {
      // The login page's two links to the forgot-password page, each carrying the typed address when there is one.
      forgotPassword: 'admin-login-forgot-password',
      noPasswordYet: 'admin-login-no-password-yet',
      // The message the login page shows above its submit button: a sign-out the user did not make on the page, a link that could not be used or a refused sign-in. Rendered inside an always-present assertive live region.
      notice: 'admin-login-notice'
    },
    start: {
      // The page that creates an account's first project: its root, the form's name and address fields and its submit button.
      page: 'admin-start',
      name: 'admin-start-name',
      subdomain: 'admin-start-subdomain',
      create: 'admin-start-create'
    },
    secondFactor: {
      // The second-factor view shown in place of a protected page: its root, the secret a set-up shows as text, the button that confirms a code and the code field's error.
      gate: 'admin-second-factor-gate',
      // The view the password-reset page shows in place of its form while the session owes the factor.
      passwordReset: 'password-reset-second-factor',
      secret: 'second-factor-secret',
      submit: 'second-factor-submit',
      error: 'second-factor-error'
    },
    forgotPassword: {
      // The forgot-password page's root.
      page: 'admin-forgot-password'
    },
    emailSent: {
      // The "email sent" page's root, with the attributes of `contestant.emailSent.page`.
      page: 'admin-email-sent'
    },
    passwordReset: {
      // The password-reset page's root.
      page: 'admin-password-reset'
    },
    setPasswordGate: {
      // The Admin App's set-password view's root. Carries data-set-password-state="idle" | "saving" | "failed".
      container: 'admin-set-password-gate'
    },
    branding: {
      // The branding page's polite live region, visually hidden, which announces each save's notice or refusal. A visible copy stands above the Save it concerns.
      status: 'branding-status',
      // The Colours group's section, rendered once the editor's data has loaded.
      colors: 'branding-colors',
      // The alert naming the stored members that do not validate, which blocks the Save of every group they lie outside of.
      invalidStored: 'branding-invalid-stored',
      // The alert shown when a save was refused because the branding changed elsewhere since the page loaded.
      changed: 'branding-changed',
      // The font form's family name, its Regular and Bold file inputs and its stylesheet address.
      fontFamily: 'branding-font-family',
      fontFileRegular: 'branding-font-file-regular',
      fontFileBold: 'branding-font-file-bold',
      fontStylesheet: 'branding-font-stylesheet',
      // An image slot's image input of each variant, on the input's container.
      imageFile: { light: 'branding-image-file-light', dark: 'branding-image-file-dark' },
      // A poster slot's multilingual alt-text input, on the input's container.
      imageAlt: 'branding-image-alt',
      // The `<details>` disclosure of a slot's per-locale replacement images, in every slot but the favicon.
      imageLocales: 'branding-image-locales',
      // What the test id of a locale's image input begins with, on the input's container: `<prefix>-<code>-light` or `<prefix>-<code>-dark`.
      imageLocaleFilePrefix: 'branding-image-file-locale',
      // The Partner logos group (PartnerLogoList.svelte, PartnerLogoForm.svelte).
      partnerLogos: {
        // The group's section.
        section: 'branding-partner-logos',
        // The ordered list of the stored entries, and the note shown instead when there is none.
        list: 'branding-partner-logos-list',
        empty: 'branding-partner-logos-empty',
        // One entry's `<li>`. Carries data-partner-id, the stored entry's id.
        entry: 'branding-partner-logo',
        // An entry's Edit, Move up, Move down and Remove buttons; Move up is absent on the first entry and Move down on the last. Remove asks inline, its confirm carrying `-confirm`.
        edit: 'branding-partner-logo-edit',
        up: 'branding-partner-logo-up',
        down: 'branding-partner-logo-down',
        remove: 'branding-partner-logo-remove',
        removeConfirm: 'branding-partner-logo-remove-confirm',
        // Add a partner logo, below the list; disabled at the limit.
        add: 'branding-partner-logo-add',
        // The open form's save `<form>`, which is not visible, and its Save and Cancel buttons.
        form: 'branding-partner-logo-form',
        save: 'branding-partner-logo-save',
        cancel: 'branding-partner-logo-cancel',
        // The open form's image inputs, on each input's container: the light and dark logo and a Finnish replacement inside the locale disclosure.
        file: {
          light: 'branding-partner-logo-file-light',
          dark: 'branding-partner-logo-file-dark',
          fiLight: 'branding-partner-logo-file-locale-fi-light'
        },
        // The `<details>` disclosure holding the per-locale replacement images.
        locales: 'branding-partner-logo-locales',
        // The open form's multilingual alt text and its link, on each input's container.
        alt: 'branding-partner-logo-alt',
        href: 'branding-partner-logo-href'
      }
    },
    // The notice that the project is suspended, on the home page and in the settings.
    suspended: 'admin-suspended',
    // The notice that the project's plan leaves a feature out, followed by `-<feature>`.
    planNotice: 'plan-notice',
    support: {
      // The switch for the mails of new tickets.
      optIn: 'admin-support-opt-in',
      // The count of tickets that pass the filters, in a polite live region.
      total: 'admin-support-total',
      // The search field.
      search: 'admin-support-search-input',
      // One row of the table of tickets.
      row: 'admin-support-row',
      // A row's disclosure of the message and the details, which carries data-ticket-id, and what it shows.
      details: 'admin-support-details',
      message: 'admin-support-message',
      reply: 'admin-support-reply',
      signedIn: 'admin-support-signed-in',
      entity: 'admin-support-entity',
      context: 'admin-support-context',
      // A row's cell of the column named, as `admin-support-cell-<column>`.
      cellPrefix: 'admin-support-cell',
      // The bar of bulk actions and its resolve button.
      bulk: 'admin-support-bulk',
      bulkResolve: 'admin-support-bulk-resolve',
      bulkDelete: 'admin-support-bulk-delete',
      // The report of the last action, in a polite live region.
      status: 'admin-support-status',
      // The empty state of a page past the last, and its link to the first page.
      outOfRange: 'admin-support-out-of-range',
      firstPage: 'admin-support-first-page'
    }
  },
  auth: {
    confirm: {
      // The confirm page's root, between a mailed link and its verification. Carries data-type, the link's type.
      page: 'auth-confirm-page',
      // The button that posts the form and verifies the link.
      continue: 'auth-confirm-continue',
      // The link back to the signed-in account's app. Rendered only while the browser is signed in.
      cancel: 'auth-confirm-cancel',
      // The sentence that says the browser is signed in and that continuing signs it out. Rendered only while it is.
      signedIn: 'auth-confirm-signed-in'
    }
  },
  voter: {
    // The consent prompt's `<dialog>` (DataConsentPopup.svelte), the content anchor of its axe scan in voter-prefs-tracking.spec.ts.
    consentPrompt: 'voter-consent-prompt',
    home: {
      startButton: 'voter-home-start',
      // stable page-content load anchor on the home `MainContent` root <div> (apps/frontend/src/routes/(voters)/+page.svelte). Unlike `startButton` (an action that is HIDDEN on the maintenance page of a closed project), this anchor confirms "the home page content loaded" so `voterHomePage.expectPageVisible()` checks page-load, not action presence.
      page: 'voter-home',
      // The front page's links to Info and About, below the steps.
      infoLink: 'voter-home-info-link',
      aboutLink: 'voter-home-about-link',
      // The `<ol>` of the steps the voter will take (IntroSteps), shown with `frontPage.showSteps` once election data has loaded.
      steps: 'voter-home-steps',
      // The partner logo strip's `<ul>` (PartnerLogoStrip.svelte) and each of its `<li>` items.
      partnerLogos: 'voter-home-partner-logos',
      partnerLogo: 'voter-home-partner-logo'
    },
    elections: {
      list: 'voter-elections-list',
      selector: 'election-selector',
      label: 'election-selector-option-label',
      option: 'election-selector-option',
      // The "No candidates yet" note below an election that has no nominations, which is listed disabled.
      optionUnavailable: 'election-selector-option-unavailable',
      // One election's row: its checkbox, label and notes.
      optionRow: 'election-selector-option-row',
      // The few-nominations warning below an election, shown when `elections.fewNominationsWarning` applies to the picker.
      optionWarning: 'election-selector-option-warning',
      continue: 'voter-elections-continue',
      continueReason: 'voter-elections-continue-reason'
    },
    constituencies: {
      list: 'voter-constituencies-list',
      selector: 'constituency-selector',
      continue: 'voter-constituencies-continue',
      // The status region of the few-nominations warnings, rendered while `elections.fewNominationsWarning` applies to the picker, and each warning in it.
      fewNominations: 'voter-constituencies-few-nominations',
      fewNominationsWarning: 'voter-constituencies-few-nominations-warning'
    },
    // Shown by (voters)/(located)/+layout.svelte when one or more selected elections lacks any nomination in the selected constituency — opens automatically on first /questions or /results entry after the layout's nomination-availability check settles.
    missingNominationsModal: 'voter-missing-nominations-modal',
    intro: {
      startButton: 'voter-intro-start',
      // stable page-content load anchor on the intro `MainContent` root <div> (apps/frontend/src/routes/(voters)/intro/+page.svelte). Confirms the intro page content loaded, independent of the action button.
      page: 'voter-intro',
      // The `<ol>` of the steps on /intro (IntroSteps), the same list the front page shows.
      steps: 'voter-intro-steps',
      // The hero in the page's hero figure (PageHero), which carries data-hero-type. Absent for a video hero, which plays in the layout's player, and for none.
      hero: 'voter-intro-hero',
      // The intro text, rendered as Markdown above the steps.
      ingress: 'voter-intro-ingress'
    },
    answerSaving: {
      // The two answers to whether the voter's answers are saved on the device, on the page before the questions and in the popup.
      save: 'voter-answer-saving-save',
      dontSave: 'voter-answer-saving-dont-save',
      popup: 'voter-answer-saving-popup'
    },
    questions: {
      answerOption: 'question-choice',
      // The group of the choices where answers are shown; where a question is answered the group is `answerInput`.
      answerChoices: 'question-choices',
      // The line that joins the choices of a scale.
      answerLine: 'question-choices-line',
      heading: 'voter-questions-heading',
      // The question's number among all questions, in the heading; beside a category tag only while `questions.showQuestionNumber` is on.
      headingNumber: 'question-heading-number',
      // The opinion question's input on the question page; a ranking question's ranking input carries it on its group.
      answerInput: 'voter-questions-input',
      // The importance control above the answer options, rendered while `matching.questionWeights` offers options.
      weight: 'voter-questions-weight',
      // The live top results above the question (ResultsPreview.svelte), rendered while `questions.resultsPreview` is on. The toggle is always there; the list and its items while the preview is open and enough questions are answered, the placeholder while it is open and too few are.
      preview: 'voter-questions-preview',
      previewToggle: 'voter-questions-preview-toggle',
      previewList: 'voter-questions-preview-list',
      // One row of the list: rank, avatar, chip and score.
      previewItem: 'voter-questions-preview-item',
      // The row's button, which opens the entity's details.
      previewChip: 'voter-questions-preview-chip',
      previewPlaceholder: 'voter-questions-preview-placeholder',
      // The unrouted entity drawer a chip opens, named by the questions layout so it differs from `voter.results.drawer`.
      previewDrawer: 'voter-questions-preview-drawer',
      nextButton: 'question-next',
      previousButton: 'question-previous',
      // Question-input locators, used by the answerNumberScale / answerMultiChoice fixtures, the MultipleText round-trip and the voter-journey answer walk. Values match the component-side data-testid strings:
      //  - numberSlider / numberValue: NumberScaleInput.svelte native range + live value label.
      //  - multipleText*: parts/MultipleTextPart.svelte row-list add/remove/reorder controls, candidate info-question input. One row field renders per displayed locale, so the row count still equals the row-list length while translations are hidden.
      //  - choiceHelper: QuestionChoices.svelte multi-select helper text (select-range / select-exact) rendered outside the choice grid.
      numberSlider: 'question-number-slider',
      numberValue: 'question-number-value',
      // NumberScaleInput.svelte root <div> (both answer + display modes). Scopes the dual-marker display-mode readout inside an entity-detail opinion block.
      numberScaleInput: 'number-scale-input',
      // The answers marked on the line in NumberScaleInput.svelte, and the list of their values under it, rendered when there are others to compare with.
      numberScaleVoterMarker: 'number-scale-voter-marker',
      numberScaleEntityMarker: 'number-scale-entity-marker',
      numberScaleValues: 'number-scale-values',
      multipleTextRow: 'multiple-text-row',
      multipleTextAdd: 'multiple-text-add',
      multipleTextRemove: 'multiple-text-remove',
      multipleTextMoveUp: 'multiple-text-move-up',
      multipleTextMoveDown: 'multiple-text-move-down',
      choiceHelper: 'question-choice-helper',
      categoryIntro: 'voter-questions-category-intro',
      categoryList: 'voter-questions-category-list',
      categoryCheckbox: 'voter-questions-category-checkbox',
      startButton: 'voter-questions-start',
      categoryStart: 'voter-questions-category-start',
      categorySkip: 'voter-questions-category-skip',
      // hero + info testids on the voter question page + the question-category intro page.
      hero: 'voter-questions-hero',
      categoryHero: 'voter-questions-category-hero',
      infoButton: 'voter-questions-info-button',
      // The question's arguments inside that expander (QuestionBasicInfo.svelte), rendered while `questions.showArgumentsInBasicInfo` is on.
      basicInfoArguments: 'question-basic-info-arguments',
      // Extended-info / arguments / terms surface (consumed by the expectInfoMode / expectInfoSections / expectArguments readers).
      //  - popupInfoButton: the <Button> on QuestionExtendedInfoButton.svelte that opens the interactiveInfo modal/drawer (popup mode). Renders only when appSettings.questions.interactiveInfo.enabled && !customData.video.
      //  - popupInfoModal: the modal/drawer body (QuestionExtendedInfo root rendered inside the Drawer) so expectInfoMode(q,'popup') can assert the open modal.
      //  - infoSection: per-customData.infoSections section (keyed by index) on QuestionExtendedInfo.svelte so expectInfoSections([...]) can enumerate.
      //  - argumentsExpander: the collapsible Arguments block wrapper on QuestionExtendedInfo.svelte (sibling to the per-index infoSection blocks). Its content (the per-group blocks) mounts only when expanded, so expectArguments expands it before reading the group.
      //  - termsExpander: the collapsible Terms block wrapper on QuestionExtendedInfo.svelte, beside the Arguments block. Its definition list mounts only when expanded.
      //  - argumentGroup: per-argument group on QuestionArguments.svelte. For categorical questions the group is keyed by choiceId (mirrors the keyed feedback-rating-{value} pattern); non-categorical groups fall back to the argument type. So expectArguments(q,type) can target a group.
      //  - termTrigger: the in-text <Term> trigger span (QuestionHeading.svelte) and
      //  - termPopup: its definition popup (Term.svelte) — so the voter journey can hover/read the term affordance + definition.
      popupInfoButton: 'voter-questions-popup-info-button',
      popupInfoModal: 'voter-questions-popup-info-modal',
      infoSection: 'voter-questions-info-section',
      argumentsExpander: 'voter-questions-arguments',
      termsExpander: 'voter-questions-terms',
      argumentGroup: 'voter-questions-argument-group',
      termTrigger: 'voter-questions-term-trigger',
      termPopup: 'voter-questions-term-popup'
    },
    results: {
      list: 'voter-results-list',
      // The results list's OUTER container — the node ABOVE the deliberate `{#key}` remount in the results leaf `+page.svelte`. `list` beside it sits on `EntityListWithControls`, which that `{#key}` remounts ON PURPOSE when the `election:entityType` scope tuple changes, so per-scope filter UI state is discarded. A did-not-remount (node-identity) assertion across an ENTITY-TAB SWITCH must therefore target THIS id; aiming it at `list` produces a test that fails for a correct reason and then gets "fixed" by weakening it. For the entity open/close case `list` is the right node — nothing keys on the `entity`/`id` params.
      listContainer: 'voter-results-list-container',
      noNominationsWarning: 'voter-results-no-nominations-warning',
      // The few-nominations warning above the list, shown when `elections.fewNominationsWarning` applies to the results and to the tab in view.
      fewNominationsWarning: 'voter-results-few-nominations-warning',
      card: 'entity-card',
      cardTitle: 'entity-card-title',
      // The card's type label, e.g. "candidate" or "party"; rendered only by a card that shows its type.
      cardType: 'entity-card-type',
      // The link or button a clickable card or card header is wrapped in.
      cardAction: 'entity-card-action',
      candidateSection: 'voter-results-candidate-section',
      partySection: 'voter-results-party-section',
      allianceSection: 'voter-results-alliance-section',
      entityTabs: 'voter-results-entity-tabs',
      ingress: 'voter-results-ingress',
      // The tip to bookmark at the end of the ingress, while `bookmarks.enabled` is on.
      bookmarkHint: 'voter-results-bookmark-hint',
      // Opens the answers for editing; shown while the voter has answers.
      editAnswers: 'voter-results-edit-answers',
      // In its place while `answerEditing.inResults` is off.
      clearAnswers: 'voter-results-clear-answers',
      // The results page's hero, under the same rule as `voter.intro.hero`.
      hero: 'voter-results-hero',
      electionAccordion: 'voter-results-election-select',
      // The plain name, and the info text below it, of the election shown when a project has several elections and only one of the voter's has nominations. They stand where the accordion otherwise is.
      electionName: 'voter-results-election-name',
      electionInfo: 'voter-results-election-info',
      // testids for the resultsPage / entityFilters / entityDetails fixture surface.
      listControls: 'entity-list-controls',
      listSearch: 'entity-list-search',
      listWithControls: 'entity-list-with-controls',
      filterButton: 'entity-list-filter',
      entityDetails: 'entity-details',
      infoItem: 'info-item',
      // MatchScore.svelte list-card callout (the "<n>%" readout in the card header). Distinct from `scoreGauge` (`score-gauge`), which only renders inside the entity-details SubMatches drawer. Read scoped to a single org card to assert the exact per-mode organization score.
      matchScore: 'match-score',
      scoreGauge: 'score-gauge',
      subMatches: 'sub-matches',
      electionSymbol: 'election-symbol',
      filterRow: 'entity-filter-row',
      filterOption: 'entity-filter-option',
      filterNumericMin: 'entity-filter-numeric-min',
      filterNumericMax: 'entity-filter-numeric-max',
      cardSubcard: 'entity-card-subcard',
      // The single select-all/none toggle button on EnumeratedEntityFilter.svelte.
      // Renders only `{#if values.length > 3}` and its label flips selectAll/unselectAll via `allSelected` — it is ONE toggle, not two buttons. The entityFilters fixture clicks it to select-all when not-all-selected and to select-none when all-selected.
      filterSelectAllToggle: 'entity-filter-select-all-toggle'
    },
    // Changing answers, in the results and in an entity's opinions.
    voterTools: {
      answerEditor: 'answer-editor',
      // Switches the editor in the drawer between one question and all.
      grip: 'answer-editor-grip',
      topMatches: 'answer-editor-top-matches',
      unansweredOnly: 'answer-editor-unanswered',
      searchQuestions: 'answer-editor-search',
      // The live region of a text filter, inside the filter's own element.
      searchStatus: 'text-filter-status',
      clearAnswers: 'answer-editor-clear',
      // In the dialog that asks whether to clear the answers. Each place that opens the dialog has its own, so hidden ones can be in the document beside the open one.
      clearAnswersConfirm: 'voter-clear-answers-confirm',
      questionEdit: 'opinion-question-edit',
      questionDone: 'opinion-question-done',
      questionPin: 'opinion-question-pin',
      // In the comparison and in the opinions of an entity.
      questionOrder: 'question-order',
      // An item of that menu: `Menu.svelte` builds the id from the item's own.
      orderByDistance: 'menu-item-distance'
    },
    bookmarks: {
      button: 'entity-bookmark',
      link: 'voter-banner-bookmarks',
      list: 'bookmarks-list',
      compareLink: 'bookmarks-compare-link',
      compareEntity: 'bookmarks-compare-entity',
      compareClose: 'bookmarks-compare-close',
      compareScores: 'entity-scores-table',
      exportOpen: 'bookmarks-export-open',
      copy: 'bookmarks-copy',
      exportStatus: 'bookmarks-export-status',
      // In the question whether to clear the answers, while there are bookmarks.
      clearWithAnswers: 'clear-bookmarks-option',
      resultsLink: 'voter-results-bookmarks',
      addOpen: 'bookmarks-add-open',
      addDialog: 'bookmarks-add',
      addStatus: 'bookmarks-add-status',
      addDone: 'bookmarks-add-done',
      compareAdd: 'bookmarks-compare-add',
      clear: 'bookmarks-clear',
      clearConfirm: 'bookmarks-clear-confirm'
    },
    // The dialog that tells a returning voter of the answers saved in the browser.
    savedAnswers: {
      dialog: 'saved-answers',
      results: 'saved-answers-results'
    },
    entityDetail: {
      container: 'voter-entity-detail',
      infoTab: 'voter-entity-detail-info',
      opinionsTab: 'voter-entity-detail-opinions',
      childrenTab: 'voter-entity-detail-children',
      // Wraps a single opinion-question display block by OpinionQuestion.svelte (its text, an optional missing-answer notice and its answers).
      // Consumed by the entityDetails fixture's expectQuestionDisplay.
      opinionQuestion: 'opinion-question',
      opinionsSearch: 'entity-opinions-search',
      opinionsStatus: 'entity-opinions-status',
      // The voter's weight of a question shown by OpinionQuestion.svelte, rendered only for a weight other than the default.
      opinionWeight: 'opinion-question-weight',
      // The marker with the entity's initials inside the choice it picked in QuestionChoices.svelte.
      // Used by the voter-journey classifyVoterEntityRows helper.
      entitySelectedAnswer: 'entity-selected-answer',
      // testid on the QuestionOpenAnswer wrapper rendered by OpinionQuestion.svelte when the candidate has authored info AND customData.allowOpen is not false. Used by the perm-disable-allow-open voter-side assertion to verify Q1 info visible / Q2 info hidden.
      opinionOpenAnswer: 'opinion-question-open-answer'
    },
    nav: {
      resultsLink: 'voter-nav-results',
      bookmarksLink: 'voter-nav-bookmarks',
      // The switch for whether the answers are saved on the device.
      answerSaving: 'voter-nav-answer-saving'
    },
    about: {
      content: 'voter-about-content',
      returnButton: 'voter-about-return',
      // Dedicated testid on the about.organizationMatching disclosure block on the About page (rendered only when matching.organizationMatching !== 'none').
      // Tighter than the coarse voter-about-content anchor, so a spec can assert the org-matching disclosure specifically.
      organizationMatching: 'voter-about-organization-matching',
      // The page's hero, under the same rule as `voter.intro.hero`.
      hero: 'voter-about-hero',
      // The link to the source code, shown while `about.showSource` is on.
      sourceLink: 'voter-about-source-link'
    },
    info: {
      content: 'voter-info-content',
      returnButton: 'voter-info-return',
      // Data-dependent anchor on the info page's `{#each ctx.dataRoot.elections}` election region (apps/frontend/src/routes/(voters)/info/+page.svelte).
      // Distinct from the static `voter-info-content` {@html} div — this region is EMPTY when dataRoot.elections is stale, so it is the correct cold-entry regression anchor.
      electionList: 'voter-info-election-list',
      // The page's hero, under the same rule as `voter.intro.hero`.
      hero: 'voter-info-hero'
    },
    privacy: {
      content: 'voter-privacy-content',
      returnButton: 'voter-privacy-return',
      // Who is responsible for the data, rendered when the settings name them.
      controller: 'privacy-details-controller',
      // The paragraphs that name the tab's test condition and its research tracking id, each rendered while the tab has one.
      testCondition: 'voter-privacy-test-condition',
      trackingId: 'voter-privacy-tracking-id'
    },
    // The text of the page shown in place of the questions and results once the project has had all the visits it may have.
    full: 'voter-app-full',
    nominations: {
      list: 'voter-nominations-list',
      controls: 'voter-nominations-controls'
    },
    banner: {
      results: 'voter-banner-results'
    }
  },
  shared: {
    support: {
      // The support form, in its dialog, on the Help page and on the error page.
      form: 'support-form',
      // The category select, whose options' values are the categories.
      category: 'support-category',
      message: 'support-message',
      replyEmail: 'support-reply-email',
      submit: 'support-submit',
      retry: 'support-retry',
      // The sent state's status line, which holds the reference.
      reference: 'support-reference',
      // The block shown when the form cannot file, around the send fallback.
      error: 'support-error',
      // The error page's disclosure, which mounts the form when it opens.
      errorPage: 'error-support',
      // The send fallback: its root, its Copy button, its email link and the sentence saying the email holds only the message's beginning.
      fallback: 'send-fallback',
      fallbackCopy: 'send-fallback-copy',
      fallbackMailto: 'send-fallback-mailto',
      fallbackTruncated: 'send-fallback-truncated'
    },
    // The inner ids of the account screens both the Contestant App and the Admin App render. Each screen's root id is in the app's own group.
    account: {
      forgotPassword: {
        email: 'forgot-password-email',
        submit: 'forgot-password-submit',
        // The error of the page's email field.
        emailError: 'forgot-password-email-error',
        // The page's way back to where sign-in is.
        return: 'forgot-password-return'
      },
      emailSent: {
        // The screen's body: its sentences, the support sentence and "Send again".
        panel: 'email-sent-panel',
        // The screen's first sentence, which says that the email was sent.
        intro: 'email-sent-intro',
        // The sentence whose own words open the support form.
        support: 'email-sent-support',
        // The address the request was made for, where one was typed: the bold text inside the first sentence.
        address: 'email-sent-address',
        // The button that repeats the request, and the count of the wait at the end of its label.
        resend: 'email-sent-resend',
        countdown: 'email-sent-countdown',
        // The polite status region.
        status: 'email-sent-status',
        // The sentence shown when this tab asked for the same address, or with the same code, before the wait had passed.
        askedAgain: 'email-sent-asked-again',
        // The link to the screen that asked for the address, and the way back.
        changeAddress: 'email-sent-change-address',
        return: 'email-sent-return'
      },
      passwordReset: {
        // The account's address, and the message of a failed save. The page's main button is the password setter's `password.submit`.
        email: 'password-reset-email',
        error: 'password-reset-error'
      },
      setPasswordGate: {
        // The account's address, the message of a failed save, and the button that signs the user out.
        email: 'set-password-email',
        error: 'set-password-error',
        logout: 'set-password-logout'
      },
      // The two fields of the email-entry component, the address and its confirmation, each with its error.
      emailEntry: {
        email: 'email-entry-email',
        confirmation: 'email-entry-confirmation',
        emailError: 'email-entry-email-error',
        confirmationError: 'email-entry-confirmation-error'
      },
      password: {
        field: 'password-field',
        // The button of the password kind of `Input` that shows and hides the typed text.
        toggle: 'password-field-toggle',
        /** A shared test id for reset and register password setters */
        submit: 'set-password-submit'
      },
      passwordSetter: {
        password: 'password-setter-password',
        confirm: 'password-setter-confirmation',
        // The error of the password field, and of its confirmation.
        passwordError: 'password-setter-password-error',
        confirmationError: 'password-setter-confirmation-error'
      }
    },
    errorMessage: 'error-message',
    maintenancePage: 'maintenance-page',
    loading: 'loading-indicator',
    questionActions: 'question-actions',
    questionDelete: 'question-delete',
    // The ranking input (RankingInput.svelte) and the read-only displays RankingDisplay.svelte and RankingCompare.svelte of a ranking (preferenceOrder) question.
    ranking: {
      // The input's list of ranked rows, and each row's choice label and drag handle.
      list: 'ranking-list',
      rankedLabel: 'ranked-label',
      dragHandle: 'drag-handle',
      // The choices not yet ranked; each is a button.
      pool: 'ranking-pool',
      // RankingDisplay's ordered list.
      display: 'ranking-display',
      // RankingCompare's table of an entity's and the voter's rankings, and its rank rows.
      compare: 'ranking-compare',
      compareRow: 'ranking-compare-row',
      // A RankingCompare cell whose rank both sides share.
      compareShared: 'ranking-compare-shared',
      // RankingDisplay's choice labels.
      displayLabel: 'ranking-display-label',
      // RankingDisplay's line naming the choices left unranked.
      displayUnranked: 'ranking-display-unranked',
      // RankingCompare's choice labels.
      compareLabel: 'ranking-compare-label',
      // The labels of the ranking's two ends, set by the question's `rangeLabels`: above and below the input's list, and the first and last row of RankingCompare's table.
      rangeTop: 'ranking-range-top',
      rangeBottom: 'ranking-range-bottom',
      compareRangeTop: 'ranking-compare-range-top',
      compareRangeBottom: 'ranking-compare-range-bottom'
    },
    navigation: {
      menu: 'nav-menu',
      menuItem: 'nav-menu-item',
      // Locale-independent open-menu anchor on the Header menu-toggle button (Header.svelte). Used by the voterNav fixture to open the drawer in any UI locale (the English-only /open menu/i regex fails on /fi).
      menuToggle: 'nav-menu-toggle'
    },
    // testids supporting the langSelectorFixture + multilingualTextFieldFixture function-fixtures.
    //  - langSelector: on the LanguageSelection.svelte NavGroup, gates on `locales.current.length > 1`. Absent when single-locale.
    //  - multilingualToggle: on the Input.svelte translation-toggle Button, gates on `multilingual && locales.length > 1`. Absent when `customData.disableMultilingual=true` OR single-locale.
    langSelector: 'lang-selector',
    multilingualToggle: 'multilingual-toggle',
    // testid on the inline ErrorMessage in Input.svelte. Shared across every input type, so selecting it page-wide is only safe when exactly one Input can be in error at that moment; otherwise chain it inside the owning Input's containerProps testid. Consumed unscoped by the contestant-journey invalidUrl step (single Input in error there) and chained inside `contestant.profile.imageUpload` by the contestantProfilePage fixture's portrait-upload assertion, where sibling Inputs can also carry errors.
    inputError: 'input-error',
    // The select-multiple input's selected rows: the label of each selected option, the Move up and Move down buttons of an ordered choice, the note shown in the combobox's place once nothing more can be added, and the assertive live region that announces an addition, a removal or a move.
    inputOptionSelected: 'input-option-selected',
    inputOptionMoveUp: 'input-option-move-up',
    inputOptionMoveDown: 'input-option-move-down',
    inputOptionStatus: 'input-option-status',
    inputOptionEnd: 'input-option-end',
    // testid on the button of Input's image kind that opens the file dialog. Shared across every image Input, so chain it inside the owning Input's containerProps testid.
    inputImageUpload: 'input-image-upload',
    // testid on the hidden file input of Input's image kind, which shares its label with the button. Chain it inside the owning Input's containerProps testid.
    inputImageFile: 'input-image-file',
    // testid on the preview of Input's image kind, shown while it holds an image. Chain it inside the owning Input's containerProps testid.
    inputImagePreview: 'input-image-preview',
    // testid on the button around that preview, which opens the image large in a dialog. Chain it inside the owning Input's containerProps testid.
    inputImageOpen: 'input-image-open',
    // testids of the image editor of Input's image kind: the button that opens it, its dialog, and, for a logo alone, the switch that takes the background away and the one that also takes away enclosed areas, shown while the first is on. Chain them inside the owning Input's containerProps testid.
    inputImageEdit: 'input-image-edit',
    inputImageEditor: 'input-image-editor',
    inputImageEditorBackground: 'input-image-editor-background',
    inputImageEditorEnclosed: 'input-image-editor-enclosed',
    // testid on the root <span> of ElectionTag.svelte. Consumed by perm-hide-election-tags spec to assert absence when elections.showElectionTags=false.
    electionTag: 'election-tag',
    // testid on the root <span> of CategoryTag.svelte. Consumed by perm-hide-category-tags spec to assert absence when questions.showCategoryTags=false.
    categoryTag: 'category-tag',
    // testids on the feedback + help Buttons in Banner.svelte. Consumed by perm-header-show-feedback + perm-header-show-help specs to assert visibility when header.showFeedback / header.showHelp is true.
    header: {
      feedback: 'header-feedback',
      help: 'header-help',
      // The Log out button in Banner.svelte, shown to a signed-in user of the Contestant App or the Admin App. Consumed by the headerLogout fixture.
      logout: 'header-logout',
      // The share button of ShareAction.svelte, shown on Voter App pages while `header.showShare` is on, and the polite status beside it that announces a copied link.
      share: 'header-share',
      shareStatus: 'header-share-status'
    },
    entitySelector: {
      // The group. Carries data-selected-kind="entity" | "none" | "other" | "unlisted" | "".
      root: 'entity-selector',
      // One option's row. Carries data-option-kind="entity" | "none" | "other" | "unlisted" and data-option-value.
      option: 'entity-selector-option',
      optionInput: 'entity-selector-option-input',
      // What a row shows beside its radio: the entity's card or the plain name, then any hint.
      optionContent: 'entity-selector-option-content',
      optionHint: 'entity-selector-option-hint',
      // The line shown when no entity is listed.
      empty: 'entity-selector-empty',
      error: 'entity-selector-error'
    },
    // Used in image-type Hero and necessary because the img tag cannot be located by role due to empty alt text
    image: 'image-img',
    // Generic Video component root <div> testid (Video.svelte). Shared between the voter + contestant apps. The element stays attached across questions: its `hidden` class applies only before the first load().
    video: 'video',
    // The main Layout's `@container` wrapper around the Video. It hides the player by collapsing to `max-height: 0` and turning `inert`, so expectVideo(false) asserts on it rather than on the Video root.
    videoContainer: 'video-container',
    // The play control over the video (VideoPlayButton).
    videoPlayButton: 'video-play-button',
    // The control that pauses and resumes the waiting loop (VideoLoopToggle).
    videoLoopToggle: 'video-loop-toggle',
    // The waiting-loop <video> element in Video.
    videoLoop: 'video-loop',
    // The app-drawn caption overlay (VideoCaptions), its top and bottom stacks and each cue block in them.
    videoCaptions: 'video-captions',
    videoCaptionsTop: 'video-captions-top',
    videoCaptionsBottom: 'video-captions-bottom',
    videoCaptionCue: 'video-caption-cue',
    // The settings button in the video controls (VideoControls) and the settings dialog it opens (VideoSettings).
    videoSettingsButton: 'video-settings-button',
    videoSettings: 'video-settings',
    // The fullscreen button in the video controls (VideoControls).
    videoFullscreenButton: 'video-fullscreen-button',
    // The seek slider in the video controls (VideoControls).
    videoSeek: 'video-seek',
    // The transcript region (Video), shown in place of the video.
    videoTranscript: 'video-transcript',
    // The panel shown over a video that does not play (Video).
    videoError: 'video-error',
    // Distinct root testids on the results feedback + survey popups (FeedbackPopup / SurveyPopup Alert roots). Distinct so the dismiss-and-reload helper can assert each popup's dismiss-persistence independently.
    feedbackPopup: 'feedback-popup',
    surveyPopup: 'survey-popup',
    // Root <div> testid on SurveyBanner.svelte — the survey prompt rendered on the frontpage / entityDetails surfaces when survey.showIn includes that surface.
    // Consumed by the perm-show-feedback-survey showIn-surface audit.
    surveyBanner: 'survey-banner',
    // The link of SurveyButton.svelte to the survey.
    surveyButton: 'survey-button'
  }
} as const;
