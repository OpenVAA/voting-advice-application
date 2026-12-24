/**
 * perm-branding-mail data-teardown project.
 *
 * Scoped to PREFIX='e2e-perm-brand-mail-'.
 *
 * `teardownBrandedDataset` empties the `customization` column, removes the project's branding objects and deletes the prefix, because the brand, left in the column or in storage, would paint every later dataset's pages.
 */

import { test as teardown } from '@playwright/test';
import { teardownBrandedDataset } from '../shared/teardownBrandedDataset';

const PREFIX = 'e2e-perm-brand-mail-';

teardown('delete perm-branding-mail dataset and its branding', async () => {
  await teardownBrandedDataset('perm-branding-mail', PREFIX);
});
