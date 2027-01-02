# Frontend overview

The frontend is the `@openvaa/frontend` workspace in [`apps/frontend`](https://github.com/OpenVAA/voting-advice-application/tree/main/apps/frontend). It is one SvelteKit application that serves three apps: the Voter App, the Contestant App and the Admin App.

## Stack

- **SvelteKit**, built into a Node server with `@sveltejs/adapter-node`.
- **Svelte 5 with runes.** [`kit.config.js`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/kit.config.js), the options of the `sveltekit()` Vite plugin, sets `runes: true` in `compilerOptions`, and its `dynamicCompileOptions` returns `runes: true` for every file whose path does not include `node_modules`. Every component and `.svelte.ts` module in the app is therefore compiled in runes mode: props come from `$props()`, state from `$state` and `$derived`, and content is passed as snippets. See [Components](/developers-guide/frontend/components).
- **Tailwind CSS and DaisyUI**, both configured in `src/app.css`. See [Styling](/developers-guide/frontend/styling).
- **Paraglide** for localization, compiled by its Vite plugin. See [Localization](/developers-guide/localization/intro).
- **Supabase** as the backend, reached through `@supabase/ssr` clients. See [Data API and adapters](/developers-guide/frontend/data-api-and-adapters).
- **Vitest** for unit tests.

The exact versions are in the workspace's [`package.json`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/package.json) and in the catalog in [`.yarnrc.yml`](https://github.com/OpenVAA/voting-advice-application/blob/main/.yarnrc.yml).

SvelteKit reads its environment from the repo-root `.env`, because `env.dir` in `kit.config.js`, the options of the `sveltekit()` Vite plugin, points there. See [Environment variables](/developers-guide/configuration/environmental-variables).

## Path aliases

The `imports` field of the workspace's `package.json` declares four subpath imports, each taking a path with its file extension:

| Import          | Directory            |
| --------------- | -------------------- |
| `#lib/*`        | `src/lib`            |
| `#types/*`      | `src/lib/types`      |
| `#contestant/*` | `src/lib/contestant` |
| `#layouts/*`    | `src/lib/layouts`    |

Everything else in `src/lib` is imported through `#lib`, for example `#lib/contexts/voter/index.ts` or `#lib/routes/index.ts`.

## Key directories

In `apps/frontend/src/lib`:

- `api/`: the data API that layouts, pages and contexts use. It holds the data provider, the data, admin, feedback and support writers, and their adapters. See [Data API and adapters](/developers-guide/frontend/data-api-and-adapters).
- `server/`: code that only runs on the server: the Admin App's job features, authentication helpers and the private constants.
- `supabase/`: the Supabase client factories: `createSupabaseServerClient`, `createSupabaseBrowserClient`, `createSupabaseAnonClient` and the client for Admin App jobs.
- `contexts/`: the Svelte contexts through which components read data and state. See [Contexts](/developers-guide/frontend/contexts).
- `components/`, `dynamic-components/` and `contestant/components/`: the three component libraries. See [Components](/developers-guide/frontend/components).
- `layouts/`: the app shell (`Layout`, `Header`, `MainContent` and the rest), imported from `#layouts/main/index.ts`.
- `routes/`: the route keys, the route builder and the app gates, imported from `#lib/routes/index.ts`. See [Routing](/developers-guide/frontend/routing).
- `i18n/`: the `t()` wrapper and the runtime translation overrides. See [Localization](/developers-guide/localization/intro).
- `paraglide/`: the compiled Paraglide messages and runtime. This directory is generated and is not committed.
- `auth/`, `admin/`, `cookies/`, `types/` and `utils/`: authentication helpers, Admin App components and utilities, cookie helpers, shared types and general utilities.

Elsewhere in `apps/frontend`:

- `src/routes/`: the SvelteKit routes.
- `src/hooks.server.ts`, `src/hooks.ts` and `src/hooks.client.ts`: the SvelteKit hooks.
- `src/app.css`: the Tailwind and DaisyUI configuration and the global styles.
- `messages/`, `project.inlang/`, `i18n-plugins/` and `paraglide.options.ts`: the message catalogue, the Paraglide configuration and the inlang plugins it loads, committed as verbatim upstream builds pinned in `i18n-plugins/PROVENANCE.json`. See [Upgrading the inlang plugins](/developers-guide/localization/translations-and-overrides#upgrading-the-inlang-plugins).

## Request hooks

[`hooks.server.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/hooks.server.ts) runs these handlers in sequence on every request. The order matters: the project the host serves is known before the session is read, and a project named in the path before the locale and the gate are decided.

1. `bodySizeHandle` answers 413 to a request body over 512 KiB or of undeclared length, except for the Commands marked `large`: the Admin App's imports and uploads of images and fonts, and the Contestant App's saves of answers and properties, which may carry an image.
2. `inFlightHandle` counts the requests being handled, for the line the server logs as it exits.
3. `projectResolutionHandle` sets `event.locals.projectId` and `event.locals.hostClass`, or refuses a host that does not serve the route. See [The project](/developers-guide/frontend/data-api-and-adapters#the-project).
4. `supabaseHandle` creates a Supabase server client for the request, with cookie-based auth. It puts the client on `event.locals` together with `safeGetSession`, which verifies the access token once per request.
5. `logoutDeadlineHandle` signs out a request whose logout countdown ran out while no page was open to finish it.
6. `namedProjectHandle` admits the project named in an Admin App path on the central host. See [The Admin App on the central host](/developers-guide/frontend/data-api-and-adapters#the-admin-app-on-the-central-host).
7. `projectLocalesHandle` resolves the project's default and offered locales and puts them on `event.locals.localeRouting`. See [Locale resolution](/developers-guide/localization/locale-resolution#no-locale-route-segment).
8. `localePrefixRedirectHandle` redirects a locale prefix the project does not serve to the unprefixed address. See [One address per locale](/developers-guide/localization/locale-resolution#one-address-per-locale).
9. `paraglideHandle` runs Paraglide's middleware, sets `event.locals.currentLocale`, and fills the `%lang%`, `%projectId%`, `%defaultLocale%` and `%locales%` placeholders in `app.html`.
10. `appGateHandle` matches the route id against the app gates in `#lib/routes/index.ts`. It redirects a signed-in user away from a gated app's entry routes (the Admin App's login page; the Contestant App's login, sign-in, registration and code screens and its identity provider's error screen), and a user without a session away from the app's `(protected)` routes. It is a session gate, not a role gate: each app's protected layout decides whether the user may use the app.

[`hooks.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/hooks.ts) defines `reroute`, which removes the locale from the URL with Paraglide's `deLocalizeUrl`. This is why no route has a locale segment. See [Locale resolution](/developers-guide/localization/locale-resolution).

Both `hooks.server.ts` and `hooks.client.ts` also set the shared logger's level from `PUBLIC_LOG_LEVEL`.

`hooks.client.ts` also reports browser errors to the server's log: its `init` installs the client error reporter, which listens for uncaught errors and unhandled rejections, and its `handleError` reports an unexpected error of status 500 or above. See [Client errors](/developers-guide/deployment/operations#client-errors).

## The three apps

| App            | Route root               | Routes with an extra condition                                                                         |
| -------------- | ------------------------ | ------------------------------------------------------------------------------------------------------ |
| Voter App      | `src/routes/(voters)/`   | `(voters)/(located)/` shows the steps of the selection until elections and constituencies are selected |
| Contestant App | `src/routes/contestant/` | `contestant/(protected)/` needs a signed-in session                                                    |
| Admin App      | `src/routes/admin/`      | `admin/[[project=uuid]]/(protected)/` needs a signed-in session                                        |
| Server routes  | `src/routes/api/`        | Each endpoint makes its own checks                                                                     |

See [Routing](/developers-guide/frontend/routing), the Contestant App pages, starting with [Invitation](/developers-guide/contestant-app/invitation), and the [Admin app](/developers-guide/admin-app).

## Workspace scripts

From the repo root, `yarn dev` starts the whole development stack. See [Running the development environment](/developers-guide/development/running-the-development-environment). The frontend's own scripts are:

- `yarn workspace @openvaa/frontend dev`: the Vite dev server only.
- `yarn workspace @openvaa/frontend build`: a production build into `build/`.
- `yarn workspace @openvaa/frontend check`: `svelte-check`, failing on warnings.
- `yarn workspace @openvaa/frontend test:unit`: the Vitest unit tests.
- `yarn workspace @openvaa/frontend paraglide:compile`: compiles the messages into `src/lib/paraglide/` without a build.

## Frontend pages

- [Routing](/developers-guide/frontend/routing)
- [Contexts](/developers-guide/frontend/contexts)
- [View controllers](/developers-guide/frontend/view-controllers)
- [Commands](/developers-guide/frontend/commands)
- [Short ids in addresses](/developers-guide/frontend/short-ids)
- [Data API and adapters](/developers-guide/frontend/data-api-and-adapters)
- [Components](/developers-guide/frontend/components)
- [Styling](/developers-guide/frontend/styling)
