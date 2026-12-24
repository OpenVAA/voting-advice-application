/**
 * perm-content-pages data-teardown project.
 *
 * Scoped to PREFIX='e2e-perm-content-'.
 *
 * `teardownBrandedDataset` empties the `customization` column, removes the project's branding objects and deletes the prefix, because a poster or a page hero left in the column or in storage would show on every later dataset's pages.
 */

import { test as teardown } from '@playwright/test';
import { teardownBrandedDataset } from '../shared/teardownBrandedDataset';

const PREFIX = 'e2e-perm-content-';

teardown('delete perm-content-pages dataset and its branding', async () => {
  await teardownBrandedDataset('perm-content-pages', PREFIX);
});
