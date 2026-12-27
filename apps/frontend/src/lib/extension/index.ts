/**
 * `$extension`: the client-safe public import surface of the downstream contract. A downstream's overlay files import upstream code from here and from `$extension-server` only. This module re-exports; it holds no logic.
 */

export type * from './types';

/** Translates an upstream key or a key of the downstream's own `ext.` namespace. */
export { t } from './translate';

/** The locales a project may offer; `t` names one by the key `lang.<code>`. */
export { locales as supportedLocales } from '#lib/i18n/index.ts';
/** The locale the page is shown in, to format a date or a number with. */
export { getLocale } from '#lib/i18n/index.ts';
/** The feature keywords a project may have. */
export { FEATURE_KEYWORDS } from '@openvaa/app-shared';
/** The numbers a plan can limit and the features it can leave out. */
export { PLAN_FEATURES, PLAN_LIMITS } from '@openvaa/app-shared';

/** The Admin App page frame: a `<main>` with the page's heading and content. */
export { AdminPage, type AdminPageProps } from '#lib/admin/components/page/index.ts';
/** The Admin App table and its column definition. */
export { type AdminColumn, AdminTable, type AdminTableProps } from '#lib/admin/components/table/index.ts';
/** The Admin App table's pagination control. */
export { Pagination, type PaginationProps } from '#lib/admin/components/table/index.ts';
/** The Admin App status banner. */
export { StatusBanner, type StatusBannerProps } from '#lib/admin/components/statusBanner/index.ts';
/** The Admin App empty-state message. */
export { EmptyState, type EmptyStateProps } from '#lib/admin/components/emptyState/index.ts';
/** The Admin App labelled form field. */
export { FormField, type FormFieldProps } from '#lib/admin/components/formField/index.ts';
/** The Admin App field for a project's subdomain, which suggests one and says while typing whether it is free. */
export { SubdomainField, type SubdomainFieldProps } from '#lib/admin/components/subdomainField/index.ts';
/** The Admin App dialog and its confirmation variant. */
export {
  AdminDialog,
  type AdminDialogProps,
  ConfirmDialog,
  type ConfirmDialogProps
} from '#lib/admin/components/dialog/index.ts';
/** The shared button. */
export { Button, type ButtonProps } from '#lib/components/button/index.ts';
/** The shared input. */
export { Input, type InputProps } from '#lib/components/input/index.ts';
/** The shared select. */
export { Select, type SelectProps } from '#lib/components/select/index.ts';
/** The shared icon and the names it draws. */
export { Icon, type IconName, type IconProps } from '#lib/components/icon/index.ts';
/** The shared loading indicator. */
export { Loading, type LoadingProps } from '#lib/components/loading/index.ts';
