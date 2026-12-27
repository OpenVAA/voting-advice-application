import js from '@eslint/js';
import typescriptEslint from '@typescript-eslint/eslint-plugin';
import tsParser from '@typescript-eslint/parser';
import prettier from 'eslint-config-prettier';
import importX from 'eslint-plugin-import-x';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import unusedImports from 'eslint-plugin-unused-imports';
import globals from 'globals';

export default [
  {
    ignores: [
      '**/.DS_Store',
      '**/node_modules',
      '**/build',
      '**/dist',
      'package',
      '**/.env',
      '**/.env.*',
      '!**/.env.example',
      '**/pnpm-lock.yaml',
      '**/package-lock.json',
      '**/yarn.lock',
      '**/$types.d.ts',
      '**/src/lib/paraglide/**',
      '**/*.yaml'
    ]
  },
  js.configs.recommended,
  ...typescriptEslint.configs['flat/recommended'],
  prettier,
  {
    plugins: {
      '@typescript-eslint': typescriptEslint,
      'simple-import-sort': simpleImportSort, // https://github.com/lydell/eslint-plugin-simple-import-sort?tab=readme-ov-file
      'import-x': importX,
      'unused-imports': unusedImports
    },

    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.jest
      },

      parser: tsParser,
      ecmaVersion: 2020,
      sourceType: 'module'
    },

    rules: {
      'no-console': [
        'error',
        {
          allow: ['warn', 'error', 'info']
        }
      ],

      'no-undef': 'off',

      quotes: [
        'error',
        'single',
        {
          avoidEscape: true,
          allowTemplateLiterals: false
        }
      ],

      'no-restricted-syntax': [
        'error',
        {
          selector: 'TSEnumDeclaration',
          message: 'Use const assertion or a string union type instead.'
        },
        // Paired with the subpath-import extension `patterns` entry of `no-restricted-imports`, which sees only static imports and re-exports: this closes the dynamic `import('#…')` form. Edit both or neither.
        {
          selector:
            'ImportExpression[source.value=/^#(lib|types|contestant|layouts)\\/(?!paraglide\\/)(?!(?:[^/]+\\/)*[^/]+\\.(?:ts|svelte)$)/]',
          message:
            "Write a subpath import with its file's extension: #lib/utils/foo.ts, #lib/components/foo/index.ts or #lib/components/foo/Foo.svelte."
        }
      ],

      'func-style': ['error', 'declaration', { allowArrowFunctions: false }],

      '@typescript-eslint/no-duplicate-enum-values': 'off',

      '@typescript-eslint/array-type': [
        'error',
        {
          default: 'generic'
        }
      ],

      '@typescript-eslint/no-explicit-any': [
        'error',
        {
          ignoreRestArgs: true
        }
      ],

      '@typescript-eslint/naming-convention': [
        'error',
        {
          selector: 'typeParameter',
          format: ['PascalCase'],
          custom: {
            regex: '^T[A-Z]',
            match: true
          }
        },
        {
          selector: 'typeAlias',
          format: ['PascalCase']
        }
      ],

      '@typescript-eslint/consistent-type-imports': [
        'error',
        {
          disallowTypeAnnotations: true,
          fixStyle: 'separate-type-imports',
          prefer: 'type-imports'
        }
      ],

      '@typescript-eslint/no-unused-vars': 'off',

      'unused-imports/no-unused-imports': 'error',

      'unused-imports/no-unused-vars': [
        'warn',
        {
          vars: 'all',
          varsIgnorePattern: '^_',
          args: 'after-used',
          argsIgnorePattern: '^_'
        }
      ],

      'no-restricted-imports': [
        'error',
        {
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

      'simple-import-sort/exports': 'error',

      'simple-import-sort/imports': [
        'error',
        {
          groups: [
            [
              '^\\u0000',
              '^node:',
              '^@?\\w',
              '^',
              '^\\./',
              '^\\.\\./',
              '^\\.',
              '^node:.*\\u0000$',
              '^@?\\w.*\\u0000$',
              '^[^.].*\\u0000$',
              '^\\..*\\u0000$'
            ]
          ]
        }
      ],

      'import-x/first': 'error',

      'import-x/newline-after-import': 'error',

      'import-x/no-duplicates': 'error',

      'import-x/consistent-type-specifier-style': ['error', 'prefer-top-level']
    }
  },
  {
    // A deployment's overlay has its own `lib` and no `#` aliases: it imports upstream only through `$extension` and `$extension-server`. This entry replaces the shared one for these files, whose ban on `../../lib` would refuse the overlay's own modules.
    files: ['**/instance/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: '^#', message: 'Import upstream modules from $extension or $extension-server.' }] }
      ]
    }
  }
];

export { tsParser };
