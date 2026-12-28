import type { AccountsPage } from '@openvaa/app-shared';

/**
 * Whether the caller who read this page of accounts administers one, or the deployment. The Admin App's protected layout and its start page must agree on it: each sends to the other a caller it does not serve.
 */
export function administersAccounts({ may_operate, total }: Pick<AccountsPage, 'may_operate' | 'total'>): boolean {
  return may_operate || total > 0;
}
