import { default as config } from '@openvaa/shared-config/eslint';

export default [
  ...config,
  {
    // A deployment's overlay has its own `lib` and no `#` aliases: it imports upstream only through `$extension` and `$extension-server`. This entry replaces the shared one for these files, whose ban on `../../lib` would refuse the overlay's own modules.
    files: ['instance/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: '^#', message: 'Import upstream modules from $extension or $extension-server.' }] }
      ]
    }
  }
];
