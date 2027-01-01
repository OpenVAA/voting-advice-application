# Phase 364: the setup as steps of Getting started, and picture tools

Status: built 2027-01-01. Source: spike 058, `README.md` § Getting started and § Pictures, and `BUILD-OUTLINE.md` step 5.

## Built

1. Database (migration 00117): `projects.marked_steps text[]` and `mark_project_step(project, step, done)`, for the steps a person marks by hand. Checked by the project's settings right; not a program's request kind.
2. Writer `getMarkedSteps` and `markStep`; server `loadGettingStarted`, `saveSetupStep`, `markStep` (`lib/server/admin/projectSetup.ts`); Commands `saveSetupStep` and `markStep`. `setupOffer` keeps its signature, which a downstream reads.
3. Getting started (`/getting-started`, `lib/admin/setup/components/GettingStarted.svelte`): every step a `FoldSection` in one ordered list, the first one not done open. The setup's questions are its first steps (languages, elections, constituencies, who is nominated), each saved at once by its own form. A step that needs an earlier one says so. A step of another page links there, and the ones nothing can tell are done have "Mark as completed". A button leads to the project file page for an import. `/setup` redirects here.
4. Home: while the setup waits, the main button reads "Set up the project" and the other tools are disabled with the reason, except the settings and the project file.
5. `LanguagesField` (kit): the languages as a list with a radio for the default, used by the languages step.
6. Picture tools on the shared image `Input` (`imageTools`): turn a quarter to the left at one press, and a dialog (`PictureEditor`) to crop and, where asked, take the background away. The edited picture is drawn in the browser (`lib/components/input/picture/picture.ts`), at most 1600 px on its longer side, and posted as the field's file. Not offered for an SVG. Used by the Admin App's `ImageField`, the branding images and the Candidate App's profile: turn and crop for a candidate's portrait, the background too for a party's logo and the branding.

## Left, my choice

- The project settings' languages group keeps its ticks and select; it moves to `LanguagesField` with the other settings controls onto `Input`.
- Only Home closes the other tools while the setup waits; the menu stays open.
- The import is a button to the project file page, not a dialog.

## Checks

- pgTAP `99zq-project-step-marks` 17 passed; schema equivalence EQUAL; migrations frozen guard passes.
- Unit: the whole `yarn test:unit` passes (frontend 24,639). `yarn lint:check` passes; `yarn db:lint:sql` 0 errors.
- Browser: `admin-getting-started` 7 passed, with an accessibility scan of each state; a throwaway test on a candidate's page chose a picture, turned it, cropped it in the dialog, saved it and turned the stored one.
- Found by the browser test: the dialog's buttons submitted the form around the field. Every button of `PictureEditor` and the close button of the shared `Modal` are now `type="button"`, held by `Input.imageTools.svelte.test.ts`.
- Also fixed, found by the full unit run: the interchange fixture had a question with a round its category lacks (refused since phase 362's rule); the project-scoped-queries guard lists `mark_project_step`; `foldSection` is one of the kit's own directories for the markup guard; the posture test reads only the config's top-level `workers`.
