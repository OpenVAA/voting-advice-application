# Styling

The frontend uses [Tailwind CSS](https://tailwindcss.com/docs) with the [DaisyUI plugin](https://daisyui.com/components/). There is no Tailwind configuration file: both are configured in CSS, in [`apps/frontend/src/app.css`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/app.css), which `@import`s Tailwind, loads DaisyUI with `@plugin 'daisyui'`, defines the two themes and the `@theme` scales, and sets the global styles. Tailwind runs as a Vite plugin.

### Tailwind classes

The `@theme` block in `app.css` clears Tailwind's default spacing, text size, radius, font and transition scales and replaces them with a restricted set. This keeps the design consistent, and autocomplete shows the allowed values. Spacing has named values, such as `gap-md` or `p-lg`, for the most common sizes, and numeric values, such as `w-40`, for the rest. Text sizes are named, such as `text-md`.

You can still use [arbitrary values](https://tailwindcss.com/docs/adding-custom-styles#using-arbitrary-values) with the bracket notation, for example `w-[21.35px]`. Never build a class name in code, such as `'w-' + size`, unless the whole class string appears in the source: Tailwind only generates the classes it finds in the source files. The colour classes that components build from a colour name are listed in the `@source inline(…)` safelist in `app.css`.

A component's `<style>` block that needs Tailwind's theme uses `@reference` to `src/tailwind-theme.css`, which references `app.css`.

#### Passing classes to components

The components pass any attributes they receive on to their main element. This is most often used to add classes. The component combines them with its own classes with `concatClass`, and where the two conflict, the class you pass wins. See [Components](/developers-guide/frontend/components). Because of Svelte's style scoping, **pass only Tailwind or global classes, never classes defined in a component's `<style>` block**.

### Colors

`app.css` defines two DaisyUI themes with `@plugin 'daisyui/theme'`: `light`, the default, and `dark`, used when the browser prefers a dark colour scheme. Each defines all the basic DaisyUI [colours](https://daisyui.com/docs/colors/) and their `-content` pairs, and `app.css` also sets the per-scheme `--line-color`, `--progress-color` and `--progress-label-color`. The colours work in Tailwind utility classes (`text-primary`, `bg-base-300`) and in DaisyUI component classes (`btn-primary`). The most common light-theme colours are:

|                                                                                                                      | Name              | Use                                                                    |
| -------------------------------------------------------------------------------------------------------------------- | ----------------- | ---------------------------------------------------------------------- |
| <div style="background: #333333; width: 1.5rem; height: 1.5rem;"/>                                                   | `neutral`         | Default colour for text                                                |
| <div style="background: #2546a8; width: 1.5rem; height: 1.5rem;"/>                                                   | `primary`         | For actions and links                                                  |
| <div style="background: #666666; width: 1.5rem; height: 1.5rem;"/>                                                   | `secondary`       | For secondary text and disabled buttons                                |
| <div style="background: #a82525; width: 1.5rem; height: 1.5rem;"/>                                                   | `warning`         | For warnings and actions demanding caution                             |
| <div style="background: #a82525; width: 1.5rem; height: 1.5rem;"/>                                                   | `error`           | For errors                                                             |
| <div style="background: #ffffff; outline: 1px solid #666666; outline-offset: -1px; width: 1.5rem; height: 1.5rem;"/> | `base-100`        | Default background                                                     |
| <div style="background: #e8f6f7; width: 1.5rem; height: 1.5rem;"/>                                                   | `base-200`        | Slightly less prominent shaded background                              |
| <div style="background: #d1ebed; width: 1.5rem; height: 1.5rem;"/>                                                   | `base-300`        | Default prominent background                                           |
| <div style="background: #ffffff; outline: 1px solid #2546a8; outline-offset: -1px; width: 1.5rem; height: 1.5rem;"/> | `primary-content` | Text on `bg-primary`. Each colour has its associated `content` colour. |

The palette is not written by hand. `StaticSettings.colors` gives six brand colours per scheme (`primary`, `secondary`, `accent`, `neutral`, `base-100` and `warning`) and an optional `tint`, and `deriveTheme` in `@openvaa/app-shared` derives every other colour from them: `base-200` and `base-300` are shades of `base-100` at the hue of `tint` (by default `primary`), each `-content` colour is black or white, whichever contrasts more, `base-content` is `neutral`, and `success`, `info` and `error` follow `primary`, `accent` and `warning`. Any derived colour can be pinned with `overrides`. At build time the frontend's instance theme plugin writes the derived palette into `app.css` through one map from palette key to CSS variable, `THEME_VARIABLES`, so the palette is changed in one place, the settings. The frontend also reads the derived theme for the `theme-color` meta tags and as the background when it checks the contrast of the colours of elections, entities and question categories. See [Static settings](/developers-guide/configuration/static-settings).

A project can override this build-time palette at run time with a `theme` stored in its [App customization](/developers-guide/configuration/app-customization#branding). The stored theme goes through the same `deriveTheme` and the same contrast check, and its palette is written into the page head through the same variable map, `THEME_VARIABLES`, so every utility and component class picks it up unchanged.

#### Color contrast

To meet the app's accessibility requirements, text must reach the [WCAG AA colour contrast](https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum.html). `deriveTheme` guarantees it for the palette: it checks every palette against a table of pairs (`THEME_CONTRAST_PAIRS`: text at 4.5:1, controls and edges against `base-100` at 3:1) and, since it never alters a brand colour or an override, rejects a palette that fails one, which fails the build with an error naming the scheme, the pair and the measured ratio. See [Static settings](/developers-guide/configuration/static-settings). The guarantee holds as long as:

- On any of the base backgrounds, for example `bg-base-100`, `bg-base-200` or `bg-base-300`, you use any of the basic text colours.
- On any other background, such as `bg-primary`, you use the matching `content` colour for text, for example `text-primary-content`.

#### Testing the colors

To test all of the app's colours, copy the contents of [`color-test.txt`](/developers-guide/frontend/styling/color-test.txt) into a `+page.svelte` file, open the page and check the colours with the WAVE browser extension. Do this in both the light and the dark mode.

The file is not included in the app as a Svelte file, because Tailwind would then compile all of its colour classes into the app.

### Z-index

For basic content, avoid `z-index` and layer elements by their order instead.

Elements that need a `z-index` use these Tailwind classes:

- `z-10`: the drawer close buttons, the `<Select>` menu, the `<Term>` tooltip, the page header while its "Link copied" message shows, and the sticky row headers and form buttons of the Admin App
- `z-20`: the insertion line shown while questions are dragged in the Admin App
- `z-30`: the [`<Alert>`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/alert/Alert.svelte) component
- `z-40`: not used
- `z-50`: the copy of an item that follows the pointer while it is dragged

The [`<Video>`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/video/Video.svelte) component layers its captions at `z-10` and its buttons at `z-20`. The container of the player is `isolate`, so these levels count only inside it and cover nothing outside the player.

The dialog of the [`<Modal>`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/modal/Modal.svelte) component is placed in the browser's top layer, in front of all other content whatever its `z-index`.

### Default styling

The `@layer base` block in `app.css` sets the styling defaults for the whole app.
