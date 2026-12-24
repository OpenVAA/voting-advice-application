/**
 * perm-branding data-teardown project.
 *
 * Scoped to PREFIX='e2e-perm-branding-'.
 *
 * `teardownBrandedDataset` empties the `customization` column, removes the project's branding objects and deletes the prefix, because a brand left in the column or in storage would paint every later dataset's pages.
 */

import { test as teardown } from '@playwright/test';
import { teardownBrandedDataset } from '../shared/teardownBrandedDataset';

const PREFIX = 'e2e-perm-branding-';

teardown('delete perm-branding dataset and its branding', async () => {
  await teardownBrandedDataset('perm-branding', PREFIX);
});
