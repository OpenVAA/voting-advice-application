# Components

For the conventions of writing a component, such as property typing and documentation, see the [Code style guide](/developers-guide/contributing/code-style-guide).

## The three component libraries

| Directory                                                                                                                                     | Import from                              | Contents                                                                                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| [`src/lib/components`](https://github.com/OpenVAA/voting-advice-application/tree/main/apps/frontend/src/lib/components)                       | `#lib/components/<dir>/index.ts`         | Base components, such as `Button`, `Modal` or `Expander`. Most of them read no app context.                                     |
| [`src/lib/dynamic-components`](https://github.com/OpenVAA/voting-advice-application/tree/main/apps/frontend/src/lib/dynamic-components)       | `#lib/dynamic-components/<dir>/index.ts` | Components that read the app contexts and the data objects in them, such as `EntityCard`, `EntityDetails` or `QuestionHeading`. |
| [`src/lib/contestant/components`](https://github.com/OpenVAA/voting-advice-application/tree/main/apps/frontend/src/lib/contestant/components) | `#contestant/components/<dir>/index.ts`  | Components for the Contestant App, such as `TermsOfUse` or `RegistrationModeSelector`.                                          |

A component meant for use outside its folder is exported by its directory's `index.ts`, so import that `index.ts`, for example `import { Button } from '#lib/components/button/index.ts';`, never the `.svelte` file. The components the generated list marks internal are parts of another component and are not imported directly.

## Component conventions

All components are Svelte 5 components in runes mode (see [Frontend overview](/developers-guide/frontend/intro)). Taking [`Button`](https://github.com/OpenVAA/voting-advice-application/tree/main/apps/frontend/src/lib/components/button) as the example:

- **Props** are read with a single destructuring of `$props()`, typed by a type file beside the component: `Button.svelte` imports `ButtonProps` from `Button.type.ts`. The props type extends the element's HTML attributes, so a caller can pass any valid attribute, and the component spreads the rest of the props onto its element.
- **Snippets** take the place of slots. Content and named regions are `Snippet` props, rendered with `{@render …}`.
- **Classes** passed by the caller are combined with the component's own with `concatClass(restProps, classes)` from `#lib/utils/components.ts`. Where the two conflict, the caller's class wins.
- **State** uses `$state` and `$derived`. Components read data through the [contexts](/developers-guide/frontend/contexts), not through module-level state, and an ESLint rule bans importing `svelte/store`.
- **Documentation** is an `@component` comment at the top of the `.svelte` file. The component documentation generator reads it, so a component without one is missing from the generated list.

## Dialogs, drawers and the second column

What opens over a page is one of two things:

- **A dialog** asks for a decision before anything else, such as a confirmation or the data consent. Use a component of [`#lib/components/modal`](https://github.com/OpenVAA/voting-advice-application/tree/main/apps/frontend/src/lib/components/modal). It is always over the page.
- **A drawer** shows something to read or use beside the page, such as an entity's details, the voter's answers or the filters. Call `drawerHost.open({ key, title, component, props, onDismiss })` from `#lib/components/modal/drawerHost/index.ts`. The component is rendered below the app's contexts, so it can read them. That call is for a drawer whose state is in the URL, and its opener closes it when the URL does. Prepare any other drawer once, at component init, with `unroutedDrawer('prefix')` from the same module, and open it with its `open({ title, component, props })`: it makes the key, and closes the drawer on navigation and with the component that opened it.

A drawer is over the page on a narrow screen. From 900 px it is a column beside the page, and the page stays in use. The opener does not need to know which, except for these:

- `side: 'start'` puts the column before the page instead of after it. Only one column is open at a time.
- `over: true` opens the drawer on top of the one that is open, which comes back when it closes.
- `drawerHost.hasRoom` tells whether the drawer is a column. Read it to leave out what the page beside the drawer already shows.
- `usePageStyles({ main: { minWidth, maxWidth } })` of the layout context sets the widths, in rem, that a page's content needs beside a column. Where there is less room, the drawer opens over the page.

An app offers drawers when its root layout sets `drawers` on `<Layout>`. The Voter App and the Contestant App do.

## Available components

See the [auto-generated component documentation](/developers-guide/frontend/components/generated).
