# Phase 368: preview links

Step 9 of the Admin App's second round (spike 058). Built 2027-01-02.

## What it delivers

- An administrator or editor makes a preview link on `/admin/try`: a name, and one, seven or thirty days. The address is shown once, with a copy button. The list shows each link's openings and when it runs out, and withdraws it.
- `/preview/<secret>` opens the closed Voter App, with the test candidates and parties, to a visitor with no account, on the device that opened it, until the link runs out. The Preview button says a link let the visitor in.
- Test candidates and parties and preview links are the plan feature `previews`.

## How

- Database: migration `00120_preview_links.sql`, `537-preview-links.sql`; the request hook reads the header `x-openvaa-preview`. See the `database` skill's note of 2027-01-02.
- Frontend: cookie `openvaa-preview`, sent as the header by the server and browser clients (`#lib/preview/preview.ts`, `#lib/supabase`); `readPreview` answers `by: 'link'`; route `routes/preview/[secret]`; writer methods, Commands `createPreviewLink`, `removePreviewLink`; `#lib/server/admin/previewLinks.ts`.

## Choices made here, open to change

- The secret is made in the database and only its hash is kept, so a link cannot be copied again: withdraw it and make a new one.
- At most 10 links a project, 100 openings a link.
- A link visitor's feedback and analytics are stored as anybody's; only the voter session is not counted.
- Making links needs `project.edit_entities`, as test contestants do.
- Test accounts, and Contestant App links for visitors without an account, are not built: an administrator opens the Contestant App by acting as a test contestant.
- A deployment with plans has to add `previews` to the plans that include it.
- The hosted API must allow the request header `x-openvaa-preview` from the browser (CORS); the local stack echoes any asked header.

## Checks

- pgTAP: `99zt-preview-links` 26, whole suite 6,709.
- Unit, lint, a throwaway browser run: see the commit.
