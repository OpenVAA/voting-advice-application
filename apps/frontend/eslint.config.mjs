import { default as sharedConfig } from '@openvaa/shared-config/eslint';
import tsParser from '@typescript-eslint/parser';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import parser from 'svelte-eslint-parser';

/**
 * The adapter-boundary allowlist: the files under `src/**` that the adapter-boundary guard below does not lint (see phase 157).
 *
 * Every entry is named EXPLICITLY rather than implied by a wildcard, so the list says exactly which files may reach Supabase directly. It is a shrinking target rather than a permanent amnesty: an entry comes off it once its file no longer reaches Supabase outside the adapter.
 *
 * GROUP 1 — the boundary's own INSIDE. These are not "leaks" at all; they are what the adapter IS, and they are permanent by construction. A guard that fired here would be broken rather than strict.
 *
 * GROUP 2 — the six grandfathered sites OUTSIDE the boundary, each annotated with its disposition (see phase 158). One is a route file, one the password sign-in action both apps' login routes share, one the server helper sign-outs go through and one the server module that verifies a mailed link; the last two live under `src/` but outside the scope the guard was written for, and are recorded here so the guard does not fail on files it was never meant to cover.
 *
 * GROUP 3 — the auth form actions and callback that must call the request's own cookie-bearing `locals.supabase`, because `DataWriter` has no method for the call.
 */
const ADAPTER_BOUNDARY_ALLOWLIST = [
  // GROUP 1 of 3, the boundary's own inside, permanent by construction.
  // The Supabase adapter itself. Supabase specifics are exactly what this directory is for.
  'src/lib/api/adapters/**',
  // The browser and server Supabase client factories the adapter is built on.
  'src/lib/supabase/**',
  // The selector modules that name the adapter path; they are the seam, not a leak. Each is a per-call factory, so each also READS a client — `locals.supabase` on the server arm, the parent data's client on the universal arm — which is why the whole group belongs here and why no route file that calls a selector needs an entry of its own.
  'src/lib/api/dataProvider.ts',
  'src/lib/api/dataWriter.ts',
  'src/lib/api/adminWriter.ts',
  'src/lib/api/feedbackWriter.ts',
  'src/lib/api/supportWriter.ts',
  // The two other seams that turn a client into something named for its caller: the user a bearer token stands for, and the OAuth server's calls for the programs a user allows.
  'src/lib/api/bearerCaller.ts',
  'src/lib/api/connectedPrograms.ts',

  // GROUP 2 of 3, the six grandfathered sites, each annotated with its disposition (see phase 158). None of them can be taken off the list by an edit of its file alone: the shared password sign-in action is the heart of the login collapse, the mailed-link module needs adapter methods that do not exist, the logout handler would create a route cycle, and the remaining three either hand the cookie-capable client to the adapter or declare and populate it. The six below are a worklist, not an oversight.
  // The verification of a mailed link, which the confirm page's action calls: `auth.verifyOtp`, the refresh after the claim and the local sign-out after a failed one, all needing adapter methods that do not exist on `DataWriter` today.
  'src/lib/server/auth/mailedLink.ts',
  // ONE site, a bare `locals.supabase.auth.signOut()` on the request's own cookie-bearing client. Every sign-out of the Contestant App's protected loads and the confirm page's sign-out of a session it finds go through this helper, so no load or action of those routes needs an entry of its own.
  'src/lib/server/auth/signOutOrFail.ts',
  // The hardest of the six: the password sign-in action of both apps' login routes, which hands `locals.supabase.auth`, the auth surface of the request's own cookie-bearing client, to the password sign-in helper so the session cookies land on the action's response; `DataWriter` has no method that takes its place. The heart of the login collapse (see phase 158).
  'src/lib/server/auth/passwordLoginAction.ts',
  // The easiest of the six, with a caveat: the handler signs out the local session, which `SupabaseDataWriter._logout` already does, but that method `fetch`es THIS route to clear the httpOnly cookies, so moving the call into the writer would create a cycle that has to be broken first.
  'src/routes/api/auth/logout/+server.ts',
  // Outside the scope the guard was written for: this file POPULATES `event.locals.supabase`, which is the structural reason the files above can reach Supabase without importing it.
  'src/hooks.server.ts',
  // Unreachable by this guard on purpose: this file DECLARES `supabase` on the global `App.Locals` interface, which is a type declaration rather than an import or a member access, so the guard should not pretend to reach it.
  'src/app.d.ts',

  // GROUP 3 of 3, the auth form actions and callback that must call the request's own cookie-bearing `locals.supabase`, because `DataWriter` has no method for the call; the session is established on that client, so its cookies reach the browser only through it.
  // Code sign-in: the Contestant App's code sign-in action refreshes the session after the claim and signs it out locally when the grant gate refuses.
  'src/routes/contestant/register/code/sign-in/+page.server.ts',
  // OIDC token verification: the identity provider's callback verifies the token `identity-callback` answers with.
  'src/routes/api/oidc/callback/+server.ts',
  // The callback's call to `identity-callback`, sent with the server secret.
  'src/lib/server/auth/identityCallback.ts',
  // The visit count's call to `voter-session`, sent with the server secret.
  'src/lib/server/voterSession.ts'
];

/**
 * Shared esquery fragments for the parse-posture guard: a parse-failure branch must not degrade to an empty value (see phase 157.1).
 *
 * Do not re-derive these selectors: the evasion fixtures in `src/lib/_guards/eslint-parse-posture-guard.test.ts` exist because the obvious derivations miss them. The same three fragments and the same five compositions are written a second time in `src/lib/_guards/eslint-parse-posture-guard.test.ts`, under the names `FAIL_BRANCH`, `OK_BRANCH` and `EMPTY`; the prefixes below only disambiguate them in this file's namespace.
 *
 * ⚠ THE ESQUERY TRAP, measured and not to be repeated. `[argument.name='undefined']` matches whenever the attribute is JavaScript-`undefined` — it was measured firing at `return {};` in a fixture that contained no `undefined` identifier anywhere, i.e. it over-fires on every empty-object return. Every `undefined` arm below is therefore PAIRED with an argument-type guard, `[argument.type='Identifier'][argument.name='undefined']`. Do not simplify them.
 */
const PARSE_FAIL_BRANCH =
  ':matches(' +
  "IfStatement[test.type='UnaryExpression'][test.operator='!'][test.argument.type='MemberExpression'][test.argument.property.name='success']," +
  "IfStatement[test.type='UnaryExpression'][test.operator='!'][test.argument.type='Identifier'][test.argument.name='success']," +
  "IfStatement[test.type='BinaryExpression'][test.left.property.name='success'][test.right.value=false]," +
  "IfStatement[test.type='BinaryExpression'][test.left.name='success'][test.right.value=false])";

/** The success side of the same guard, used only by the inverted-form selector. */
const PARSE_OK_BRANCH =
  ":matches(IfStatement[test.type='MemberExpression'][test.property.name='success'],IfStatement[test.type='Identifier'][test.name='success'])";

/** The four empty-value argument shapes a degrade branch returns. The `undefined` arm carries its type guard; see the esquery trap above. */
const PARSE_EMPTY_ARGUMENT =
  ":matches([argument.type='ObjectExpression'][argument.properties.length=0]," +
  "[argument.type='ArrayExpression'][argument.elements.length=0]," +
  "[argument.type='Identifier'][argument.name='undefined']," +
  "[argument.type='Literal'][argument.value=null])";

/**
 * The adapter naming convention BOTH adapter-singleton clauses key on (see phase 157.2).
 *
 * Do not re-derive these suffixes: the evasion fixtures in `src/lib/_guards/eslint-adapter-singleton-guard.test.ts` (V5, V5b, V7, D5) exist because the obvious derivations miss them.
 *
 * The same regex body is read off two DIFFERENT attributes below — `callee.name` for a `new` expression, `id.name` for a class declaration — which is what makes the declaration clause a composition of measured fragments rather than an invention.
 */
const ADAPTER_SUFFIXES = '/(Adapter|DataProvider|DataWriter|AdminWriter|FeedbackWriter|SupportWriter)$/';

/**
 * ADAPTER-SINGLETON CLAUSE 1 — a module-scope `new` of an adapter class.
 *
 * ⚠ SIX selectors rather than one, and the count is measured rather than stylistic. A process-shared `new` can be written as a variable declarator, as the default export, as an assignment to a previously declared binding, inside a module-scope object literal, inside a module-scope array literal, or as a STATIC class field — and **no single esquery expression spans them**. Each arm was measured against the fixture × zone matrix of `src/lib/_guards/eslint-adapter-singleton-guard.test.ts`; the last three each fire on exactly their own shape and stay silent on all thirteen others, including the two factory fixtures and the INSTANCE-field fixture. Deleting an arm leaves the guard firing on most shapes and looking healthy while one evasion becomes reachable by nothing.
 *
 * WHAT IS BANNED IS THE SHARED INSTANCE, NOT THE CLASS. The tree holds no module-scope adapter instance, but that leaves the CLASS open — one new module-scope `new` undoes all of it. These six entries are what mechanically says no.
 */
const ADAPTER_MODULE_SCOPE_DECLARATION =
  ':matches(Program > VariableDeclaration, Program > ExportNamedDeclaration > VariableDeclaration)';

/**
 * The callee predicate BOTH the bare and the NAMESPACED construction shapes are read through.
 *
 * `callee.name` is `undefined` for a `MemberExpression` callee, so the predicate also reads `callee.property.name`: that catches `new adapters.SupabaseDataProvider(cfg)`, the shape an idiomatic `import * as adapters from './...'` gives, and stays silent on `new lib.DataRoot()`, because it discriminates on the suffixes of `ADAPTER_SUFFIXES` rather than on the presence of a namespace.
 */
const ADAPTER_CALLEE = `:matches([callee.name=${ADAPTER_SUFFIXES}], [callee.property.name=${ADAPTER_SUFFIXES}])`;

/** The shared opening of every clause-1 message; each entry names its own form after it. `eslint-adapter-singleton-guard.test.ts` disambiguates on this substring, so it must not be re-worded on one entry alone. */
const ADAPTER_SINGLETON_MESSAGE =
  'A module-scope `new` of an adapter class creates a shared instance that every concurrent request rebinds. Export a per-call factory instead — `createDataProvider({ fetch, client })` — so each request owns its adapter.';

const ADAPTER_SINGLETON_INSTANCE = [
  {
    selector: `${ADAPTER_MODULE_SCOPE_DECLARATION} > VariableDeclarator > NewExpression${ADAPTER_CALLEE}`,
    message: `${ADAPTER_SINGLETON_MESSAGE} (Form: a module-scope variable declarator, exported or not.)`
  },
  {
    selector: `Program > ExportDefaultDeclaration > NewExpression${ADAPTER_CALLEE}`,
    message: `${ADAPTER_SINGLETON_MESSAGE} (Form: the default export.)`
  },
  {
    selector: `Program > ExpressionStatement > AssignmentExpression > NewExpression${ADAPTER_CALLEE}`,
    message: `${ADAPTER_SINGLETON_MESSAGE} (Form: assignment to a previously declared module-scope binding.)`
  },
  {
    selector: `${ADAPTER_MODULE_SCOPE_DECLARATION} > VariableDeclarator > ObjectExpression > Property > NewExpression${ADAPTER_CALLEE}`,
    message: `${ADAPTER_SINGLETON_MESSAGE} (Form: a module-scope object literal holding the instance — \`export const clients = { dp: new SupabaseDataProvider(cfg) }\`.)`
  },
  {
    selector: `${ADAPTER_MODULE_SCOPE_DECLARATION} > VariableDeclarator > ArrayExpression > NewExpression${ADAPTER_CALLEE}`,
    message: `${ADAPTER_SINGLETON_MESSAGE} (Form: a module-scope array literal holding the instance — \`export const all = [new SupabaseDataWriter(cfg)]\`.)`
  },
  {
    selector: `ClassBody > PropertyDefinition[static=true] > NewExpression${ADAPTER_CALLEE}`,
    message: `${ADAPTER_SINGLETON_MESSAGE} (Form: a STATIC class field, which is process-shared exactly like a module binding. An INSTANCE field is per-instance and stays silent.)`
  }
];

/**
 * ADAPTER-SINGLETON CLAUSE 2, SCOPED FORM — an `init` member on a class whose OWN NAME ends in an adapter suffix. Spread into ALL THREE blocks.
 *
 * WHY A DECLARATION BAN AND NOT A `.init(` CALL BAN, answered by measurement. `CallExpression[callee.type='MemberExpression'][callee.property.name='init']` was measured FIRING on `userData.init(snapshot.userData)` and `store.init(d)`, two live in-tree sites that have nothing to do with adapters. Shipping the call form would mean shipping two suppression comments at sites the rule was never about, which teaches the next reader that the rule is noise. And keeping only the instance clause leaves one thing open: nothing stops a contributor adding an `init` method to an adapter class, and the instance clause is silent on that. The DECLARATION ban has a permanent target.
 *
 * ⚠ WHY TWO FORMS, AND WHY THE ASYMMETRY BELOW IS NOT A TIDY-UP CANDIDATE. This is the least obvious decision in this file, and it is a MEASUREMENT rather than a taste. Executed against fixtures AND against the real files: the BROAD form (`ADAPTER_INIT_DECLARATION_BROAD`, keyed on the member name alone) fires on the abstract base, on the Supabase mixin's inner class — whose name carries no adapter suffix — AND on the live `init` member of `src/lib/contexts/contestant/entityUserDataState.svelte.ts`, which is a FALSE POSITIVE. This scoped form fires on the abstract base, and is silent on both the store and the mixin's inner class. The abstract base and the store resolve to the SAME effective zone (zone B), so NO BLOCK PLACEMENT CAN SEPARATE THEM. Therefore: the scoped form goes into all three blocks, and the broad form is confined to the adapter tree, where there is no non-adapter class for it to fire on and where it is the only form that reaches the mixin.
 */
const ADAPTER_INIT_DECLARATION_SCOPED = [
  {
    selector:
      `:matches(ClassDeclaration, ClassExpression)[id.name=${ADAPTER_SUFFIXES}]` +
      " > ClassBody > :matches(MethodDefinition, PropertyDefinition)[key.name='init']",
    message:
      "An `init` member on an adapter class reintroduces the two-step construction protocol, and with it the window in which a second request rebinds the first request's client. Take the configuration in the constructor instead — `constructor(config: SupabaseAdapterConfig)`. (Form: a member named `init` on a class whose own name ends in an adapter suffix; this clause ships in every zone.)"
  }
];

/**
 * ADAPTER-SINGLETON CLAUSE 2, BROAD FORM — an `init` member on ANY class body. Spread into the ADAPTER BLOCK ONLY; see the asymmetry note on `ADAPTER_INIT_DECLARATION_SCOPED` above for the measurement that confines it there.
 *
 * Do not re-derive this selector: the evasion fixtures in `src/lib/_guards/eslint-adapter-singleton-guard.test.ts` exist because the obvious derivations miss them. It covers five declaration shapes — the method, the arrow property, the async method, the mixin's inner class and the private-named `#init`.
 */
const ADAPTER_INIT_DECLARATION_BROAD = [
  {
    selector: "ClassBody > :matches(MethodDefinition, PropertyDefinition)[key.name='init']",
    message:
      "An `init` member on an adapter class reintroduces the two-step construction protocol, and with it the window in which a second request rebinds the first request's client. Take the configuration in the constructor instead — `constructor(config: SupabaseAdapterConfig)`. (Form: any member named `init` in a class body under `src/lib/api/adapters/**`, where every class is an adapter; this clause is confined to the adapter tree because the same selector was measured firing on a live non-adapter store method outside it.)"
  }
];

/*
 * ⚠ WHAT THE ADAPTER-SINGLETON GUARD CANNOT SEE — stated here, in the guard's own file, so a green `lint:check` is NEVER read as a proof that the defect class is closed by construction, as the parse-posture guard's block further down does for that guard.
 *
 * FIVE forms are NOT caught. The namespaced callee, the container literal and the static class field are caught by the arms above; the five below are not. An understated list is worse than none, so the count is stated as what it is rather than as what is tidy.
 *
 * 1. LAZY MODULE-LEVEL MEMOIZATION. `let c; export function get() { c ??= new SupabaseDataProvider(); return c; }` — the `new` sits syntactically INSIDE a function, so no module-scope selector reaches it, and the shared-ness lives in the module-scope `let`, which esquery cannot correlate with the construction. MEASURED SILENT.
 * 2. A RENAMED CLASS. `export const dp = new Foo();` — every clause keys on a NAMING CONVENTION, so a future adapter class whose name ends in none of the `ADAPTER_SUFFIXES` evades them entirely. MEASURED SILENT.
 * 3. OUTSIDE THE ADAPTER TREE, A CONFIGURATION MEMBER ON A NON-ADAPTER-NAMED CLASS. `class Thing { init(c) {} }` under `src/lib/contexts/**` or `src/routes/**` is not caught, because only the SCOPED declaration form ships there and it keys on the class's own name. That is deliberate and measured — the broad form was observed firing on the live `init` member of `src/lib/contexts/contestant/entityUserDataState.svelte.ts`, a store that has nothing to do with adapters — but it IS a hole and it is named rather than papered over.
 * 4. A CONTAINER NESTED MORE THAN ONE LEVEL, OR ONE THAT IS NOT A LITERAL. The two container arms above are CHILD combinators by design: `export const c = { a: { dp: new SupabaseDataProvider() } }` and `export const c = new Map([['dp', new SupabaseDataProvider()]])` both evade them. A descendant combinator would span every nesting depth but was rejected on measurement — it also fires on `export const createDataProvider = (c) => new SupabaseDataProvider(c)`, the factory shape this whole phase moves the tree TO, and a guard that fires on the remedy teaches the next reader that the rule is noise.
 * 5. A STATIC ACCESSOR RATHER THAN A STATIC FIELD. `static get dp() { return (this.#c ??= new SupabaseDataProvider()); }` is form 1 wearing a class; the `new` is inside a function body and the sharing lives in the static private field.
 *
 * THE BACKSTOP is `src/lib/api/adapters/supabase/supabaseAdapter.concurrency.test.ts`, the concurrency negative control. A shared adapter instance cannot pass that spec's interleaving assertions, whichever form wrote it: request A would still resume to read back request B's tag. A lint guard locks the MEASURED SHAPE against reopening; the concurrency spec is what actually says the contamination stopped.
 */
export default [
  ...sharedConfig,
  ...svelte.configs.prettier,
  {
    ignores: [
      'ios/*',
      'android/*',
      '**/.DS_Store',
      '**/node_modules',
      'build',
      '.svelte-kit',
      'package',
      '**/.env',
      '**/.env.*',
      '!**/.env.example',
      '**/pnpm-lock.yaml',
      '**/package-lock.json',
      '**/yarn.lock',
      'src/app.html',
      'src/error.html',
      // Frozen Svelte-5 migration fixtures: kept as regression tests but intentionally not held to production lint standards.
      '**/_spikes-*/**',
      // Verbatim third-party inlang plugin builds, pinned by SHA-256 in i18n-plugins/PROVENANCE.json.
      'i18n-plugins/**'
    ]
  },
  {
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.jest
      },

      parser: tsParser,
      ecmaVersion: 2020,
      sourceType: 'module',

      parserOptions: {
        extraFileExtensions: ['.svelte']
      }
    },

    settings: {
      'svelte/typescript': true
    }
  },
  {
    files: ['**/*.svelte'],

    languageOptions: {
      parser: parser,
      ecmaVersion: 5,
      sourceType: 'script',

      parserOptions: {
        parser: '@typescript-eslint/parser'
      }
    }
  },
  // Ban `svelte/store` so any reintroduction of the store seam fails
  // `yarn lint:check`. The glob spans the whole `src/**` tree at five extensions —
  // `.ts`, `.js`, `.mjs`, `.cjs` and `.svelte`. Narrowing either the tree or the extension list reopens the hole: a live static store import in a `.js` file under `src/lib/components` passes an otherwise-identical gate untouched.
  // The `.cjs` reach covers an ESM `import` in a `.cjs` file; the CommonJS `require('svelte/store')` form is closed by `@typescript-eslint/no-require-imports`, not by this block, and `eslint-store-guard.test.ts` asserts it.
  // Flat config REPLACES (does not merge) the `no-restricted-imports` array for in-scope files, so the two inherited `patterns` bans of shared-config/eslint.config.mjs, deep-relative `lib` and the subpath-import extension, are re-included VERBATIM here. Omitting either would silently drop that ban for these files, because the replacement is total rather than additive.
  {
    files: ['src/**/*.{ts,js,mjs,cjs,svelte}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'svelte/store',
              message:
                'svelte/store is banned in migrated contexts and routes. Use $state/$derived rune handles exposing `current` instead.'
            }
          ],
          patterns: [
            {
              regex: '^(\\.\\./){2,}lib(/|$)',
              message:
                'Use the #lib alias instead of deep relative imports. Example: import X from "#lib/components/Foo.ts".'
            },
            {
              regex: '^#(lib|types|contestant|layouts)/(?!paraglide/)(?!(?:[^/]+/)*[^/]+\\.(?:ts|svelte)$)',
              message:
                "Write a subpath import with its file's extension: #lib/utils/foo.ts, #lib/components/foo/index.ts or #lib/components/foo/Foo.svelte."
            }
          ]
        }
      ],
      // Paired with the `no-restricted-imports` `paths` entry above: together they form ONE ban on `svelte/store`. `no-restricted-imports` sees only static `ImportDeclaration` nodes, so the dynamic `import('svelte/store')` form is closed here. Edit both or neither.
      // Flat config REPLACES this array too — it does not merge it. The two inherited entries of shared-config/eslint.config.mjs, the TS-enum ban and the dynamic subpath-import extension ban, are therefore re-included VERBATIM below, selector and message byte-identical.
      // Dropping either would silently delete that ban for every file under
      // `apps/frontend/src/**` AND produce zero errors, because the frontend
      // contains no enums and no extensionless dynamic subpath import today — so only the standing regressions in `eslint-adapter-singleton-guard.test.ts` would catch it.
      'no-restricted-syntax': [
        'error',
        {
          selector: 'TSEnumDeclaration',
          message: 'Use const assertion or a string union type instead.'
        },
        {
          selector: "ImportExpression[source.value='svelte/store']",
          message: 'svelte/store is banned. Use $state/$derived rune handles exposing `current` instead.'
        },
        {
          selector:
            'ImportExpression[source.value=/^#(lib|types|contestant|layouts)\\/(?!paraglide\\/)(?!(?:[^/]+\\/)*[^/]+\\.(?:ts|svelte)$)/]',
          message:
            "Write a subpath import with its file's extension: #lib/utils/foo.ts, #lib/components/foo/index.ts or #lib/components/foo/Foo.svelte."
        },
        // The adapter-singleton guard, SPREAD rather than appended as a fourth block; see the note above the constants. Zone A, as `eslint-adapter-singleton-guard.test.ts` names the zones, resolves to this block's array: its own 3 entries, then the guard's six instance arms and its scoped declaration arm.
        ...ADAPTER_SINGLETON_INSTANCE,
        ...ADAPTER_INIT_DECLARATION_SCOPED
      ]
    }
  },
  // The component library guard: only the Admin App's kit imports the library, so that it stays out of the voter's download and every page uses the kit's styling and accessibility.
  // It uses the typescript-eslint rule of the same shape, because a second `no-restricted-imports` block would replace the arrays above for these files. A dynamic `import()` is not seen here; `scripts/check-voter-bundle.mjs` reads the build.
  {
    files: ['src/**/*.{ts,js,mjs,cjs,svelte}'],
    ignores: ['src/lib/admin/components/**'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(bits-ui|@internationalized/date)(/|$)',
              message:
                'Only the kit in `#lib/admin/components` imports the component library. Use a kit component, or add one there.'
            }
          ]
        }
      ]
    }
  },
  {
    files: ['src/lib/admin/components/**/*.{ts,js,mjs,cjs,svelte}'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'bits-ui',
              importNames: ['Dialog', 'AlertDialog'],
              message:
                'Use `AdminDialog` or `ConfirmDialog`: the view-transition gate and the modal stack see only a native `<dialog>`.'
            }
          ]
        }
      ]
    }
  },
  // The adapter-boundary guard: outside the adapter, no file reaches Supabase directly (see phase 157).
  //
  // This block is ONE ban expressed as a PAIR of rules, exactly as the `svelte/store` guard above is, and for the same structural reason. `no-restricted-imports` inspects `ImportDeclaration` nodes only, so the import half alone misses most leaks: the leakage is `event.locals.supabase` — a `MemberExpression`, which that rule cannot see — and a file that reads it need not import Supabase at all. Edit both rules together or neither.
  //
  // FLAT-CONFIG REPLACE, measured rather than reasoned, for BOTH `no-restricted-imports` and `no-restricted-syntax`: when two config objects match the same file and both set a rule, the LATER object's options array replaces the earlier one's ENTIRELY, and the replacement is per-file rather than global. A strict-subset glob does not let both configs apply. Therefore all SIX entries inherited from the block above are re-included here BYTE-IDENTICALLY: the `svelte/store` `paths` entry, the deep-relative-`lib` and subpath-import-extension `patterns` entries, the `TSEnumDeclaration` selector and the two `ImportExpression` selectors, `svelte/store` and the subpath-import extension. Dropping any of them would delete that ban for every guarded file WHILE PRODUCING ZERO ERRORS, which is why `eslint-adapter-boundary-guard.test.ts` carries a standing regression case per inherited entry.
  //
  // SCOPE. The `files` glob is the same `src/**` tree as the block above, minus `ADAPTER_BOUNDARY_ALLOWLIST`. Scoping is the whole mitigation for the member-expression selector, which fires on ANY `.supabase` access — including `this.supabase` inside the adapter, which is what the adapter is FOR. The allowlist is declared and annotated at the top of this file.
  {
    files: ['src/**/*.{ts,js,mjs,cjs,svelte}'],
    ignores: ADAPTER_BOUNDARY_ALLOWLIST,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'svelte/store',
              message:
                'svelte/store is banned in migrated contexts and routes. Use $state/$derived rune handles exposing `current` instead.'
            }
          ],
          patterns: [
            {
              regex: '^(\\.\\./){2,}lib(/|$)',
              message:
                'Use the #lib alias instead of deep relative imports. Example: import X from "#lib/components/Foo.ts".'
            },
            {
              regex: '^#(lib|types|contestant|layouts)/(?!paraglide/)(?!(?:[^/]+/)*[^/]+\\.(?:ts|svelte)$)',
              message:
                "Write a subpath import with its file's extension: #lib/utils/foo.ts, #lib/components/foo/index.ts or #lib/components/foo/Foo.svelte."
            },
            {
              regex: '^@supabase/',
              message:
                'Supabase packages are banned outside the adapter. Call through the `#lib/api/dataProvider.ts` or `#lib/api/dataWriter.ts` interface instead.'
            },
            {
              regex: '^#lib/(supabase|api/adapters)(/|$)',
              message:
                'The Supabase adapter and its client factories must not be imported directly. Use the `#lib/api/{dataProvider,dataWriter,feedbackWriter}.ts` selectors instead.'
            }
          ]
        }
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'TSEnumDeclaration',
          message: 'Use const assertion or a string union type instead.'
        },
        {
          selector: "ImportExpression[source.value='svelte/store']",
          message: 'svelte/store is banned. Use $state/$derived rune handles exposing `current` instead.'
        },
        {
          selector:
            'ImportExpression[source.value=/^#(lib|types|contestant|layouts)\\/(?!paraglide\\/)(?!(?:[^/]+\\/)*[^/]+\\.(?:ts|svelte)$)/]',
          message:
            "Write a subpath import with its file's extension: #lib/utils/foo.ts, #lib/components/foo/index.ts or #lib/components/foo/Foo.svelte."
        },
        {
          selector: "MemberExpression[property.name='supabase']",
          message:
            'A `.supabase` access reaches through the adapter boundary. Call through the `dataProvider` or `dataWriter` interface instead.'
        },
        {
          selector: "ObjectPattern > Property[key.name='supabase']",
          message:
            'Destructuring `supabase` reaches through the adapter boundary. Call through the `dataProvider` or `dataWriter` interface instead.'
        },
        // The adapter-singleton guard, SPREAD rather than appended as a fourth block; see the note above the constants. Zone B resolves to this block's array, and it is the zone that holds BOTH the abstract base and the live contestant user-data store — which is exactly why only the scoped declaration form is here: its own 5 entries, then the guard's six instance arms and its scoped declaration arm.
        ...ADAPTER_SINGLETON_INSTANCE,
        ...ADAPTER_INIT_DECLARATION_SCOPED
      ]
    }
  },
  // The parse-posture guard: a parse-failure branch returns a `ParseOutcome`, never an empty value (see phase 157.1).
  //
  // WHAT IS BANNED IS THE SHAPE, NOT A LIBRARY CALL. Banning a call would miss a NEW schema; banning strictness would miss a permissive schema carrying the same degrade branch. No boundary schema carries such a branch today, but that leaves the CLASS open — one new helper written in that shape undoes all of it. These five entries are what mechanically says no.
  //
  // ⚠ FLAT-CONFIG REPLACE, measured rather than reasoned — the same trap the two blocks above document, and the reason the first three entries below look like duplication. Without the three entries below, the per-file replacement drops the enum, dynamic store-import and dynamic subpath-import extension bans for every adapter file silently. The entries are therefore re-included BYTE-IDENTICALLY from their sources — `TSEnumDeclaration` and the subpath-import extension `ImportExpression` from `packages/shared-config/eslint.config.mjs`, the dynamic `svelte/store` `ImportExpression` from the `src/**` store-guard block above — selector and message text alike.
  // A future editor who tidies this duplication away reopens the hole. Do not. The detectors are the standing regressions in `src/lib/_guards/eslint-parse-posture-guard.test.ts` for the enum and `svelte/store` entries, and zone C of the standing regressions in `src/lib/_guards/eslint-adapter-singleton-guard.test.ts`, which probe all three, the dynamic subpath-import entry among them.
  //
  // ⚠ The sibling IMPORT-restriction rule that the `svelte/store` guard above pairs with its syntax ban is DELIBERATELY NOT SET in this object. Leaving a rule entirely unset means no replacement occurs for it and its inherited array survives untouched for adapter files; setting it to an empty array is NOT the same thing and would delete those bans.
  //
  // NO `ignores` KEY, on purpose. `ADAPTER_BOUNDARY_ALLOWLIST` above EXEMPTS `src/lib/api/adapters/**`, which is this guard's ENTIRE SCOPE. Copying that list here would invert the intent and produce a guard that never fires.
  //
  // SCOPE is the adapter tree at the same FIVE extensions the store guard uses, whose own comment records that narrowing either the tree or the extension list reopens the hole. There are no `.svelte` files under the adapter today, which is the argument FOR including that extension rather than against it.
  //
  // WHAT THIS GUARD CANNOT SEE, stated honestly so a green lint is not mistaken for a proof the class is closed by construction. A `return EMPTY;` naming a module-level empty constant is caught by the LAST entry only, because that entry keys on the absence of an `issues`/`error` identifier rather than on the returned literal. A `return degradeToEmpty();` whose helper returns `{}`, a `try { … } catch { return {}; }` around a `.parse()`, and a `.catch(() => ({}))` on a promise are caught by NOTHING: esquery matching is purely syntactic and cannot follow a value across a function boundary or out of a catch clause. If `.parse()` ever appears at this boundary — it does not today — a sixth entry for the catch form is the follow-up.
  {
    files: ['src/lib/api/adapters/**/*.{ts,js,mjs,cjs,svelte}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        // Re-included byte-identically; see the FLAT-CONFIG REPLACE note above. Entry 1 of 3.
        {
          selector: 'TSEnumDeclaration',
          message: 'Use const assertion or a string union type instead.'
        },
        // Re-included byte-identically; see the FLAT-CONFIG REPLACE note above. Entry 2 of 3.
        {
          selector: "ImportExpression[source.value='svelte/store']",
          message: 'svelte/store is banned. Use $state/$derived rune handles exposing `current` instead.'
        },
        // Re-included byte-identically; see the FLAT-CONFIG REPLACE note above. Entry 3 of 3.
        {
          selector:
            'ImportExpression[source.value=/^#(lib|types|contestant|layouts)\\/(?!paraglide\\/)(?!(?:[^/]+\\/)*[^/]+\\.(?:ts|svelte)$)/]',
          message:
            "Write a subpath import with its file's extension: #lib/utils/foo.ts, #lib/components/foo/index.ts or #lib/components/foo/Foo.svelte."
        },
        {
          selector: `${PARSE_FAIL_BRANCH} :matches(ReturnStatement${PARSE_EMPTY_ARGUMENT}, ReturnStatement:not([argument]))`,
          message:
            'A parse-failure branch must not return an empty value. Return a `ParseOutcome` instead — `parseMalformed(issues, value)` from `utils/parseOutcome` — so that malformed stays distinguishable from absent.'
        },
        {
          selector:
            ":matches(ConditionalExpression[test.type='MemberExpression'][test.property.name='success'], ConditionalExpression[test.type='Identifier'][test.name='success'])" +
            ":matches([alternate.type='ObjectExpression'][alternate.properties.length=0], [alternate.type='ArrayExpression'][alternate.elements.length=0])",
          message:
            'A `.success` conditional must not fall back to an empty literal. Return a `ParseOutcome` instead; an `undefined` alternate inside a wider outcome is the partial-preserve shape and is allowed.'
        },
        {
          selector:
            "LogicalExpression[operator='??'][left.callee.name=/^parse[A-Z]/]" +
            ":matches([right.type='ObjectExpression'][right.properties.length=0], [right.type='ArrayExpression'][right.elements.length=0], [right.type='Literal'][right.value=null])",
          message:
            'A `parse*` call must not fall back to an empty literal. Branch on the `ParseOutcome` `status` instead — coalescing it discards the distinction the outcome type exists to carry.'
        },
        {
          selector: `${PARSE_OK_BRANCH}:not([alternate]) + :matches(ReturnStatement${PARSE_EMPTY_ARGUMENT})`,
          message:
            'An inverted `.success` branch must not fall through to an empty return. Return a `ParseOutcome` from BOTH branches — inverting the guard does not change what the empty value means.'
        },
        {
          selector: `${PARSE_FAIL_BRANCH} ReturnStatement:not(:has(Identifier[name=/^(issues|error)$/]))`,
          message:
            'A parse-failure return must carry `issues` (or `error`). Return a `ParseOutcome` — `parseMalformed(issues, value)` — so the caller can tell a refused value from an absent one.'
        },
        // The adapter-singleton guard, SPREAD rather than appended as a fourth block; see the note above the constants. This is THE ADAPTER BLOCK — the only one whose glob is the adapter tree — so it is the only block that carries the BROAD declaration form: its own 8 entries, then the guard's six instance arms, its scoped declaration arm and its broad one.
        ...ADAPTER_SINGLETON_INSTANCE,
        ...ADAPTER_INIT_DECLARATION_SCOPED,
        ...ADAPTER_INIT_DECLARATION_BROAD
      ]
    }
  }
];
