/**
 * Static --help output for `yarn workspace @openvaa/dev-seed load-accounts`.
 *
 * Listed subcommands and flags stay in sync with the parseArgs options of `packages/dev-seed/src/cli/load-accounts.ts`.
 */

export const LOAD_ACCOUNTS_USAGE = `Usage: yarn workspace @openvaa/dev-seed load-accounts <subcommand> [options]

The accounts and the clean-up of the election-scale load test. The \`load\`
template seeds candidates; this tool gives them accounts, removes the accounts
and the load project afterwards, and reads back that nothing is left.

Subcommands:
  ensure-project   Create the load project row, attach it to the default
                   account, open it to voters and give it an empty settings
                   row. Refuses the default and the E2E project. Prints
                   project_ensured=<id>.
  create           Give --count of the project's load_ candidates, from
                   --offset in external-id order, one confirmed Auth user each
                   (<prefix><NNNN>@<domain>, password from
                   LOAD_CANDIDATE_PASSWORD), the editor grant on the candidate
                   and an accepted terms of use. A user whose grant or terms
                   row fails is deleted again and the run fails. Writes the
                   accounts file (--out, mode 0600, outside the repository):
                   the project, election, constituency and question ids and one
                   { email, entityId } per account, never a password. Prints
                   accounts_created=<n> and out=<path>.
  teardown         Page through every Auth user and delete those whose address
                   is <prefix><NNNN>@<domain> (--prefix, digits only, then
                   --email-domain, which teardown requires), with their grants
                   and terms rows. A user under the prefix at another domain is
                   kept. Prints accounts_removed=<n>.
  drop-project     Delete the project's settings row and its project row; the
                   project's content rows go with it. Refuses the default and
                   the E2E project always. Prints settings_dropped=<n> and
                   project_dropped=<n>.
  verify-clean     Read back the users <prefix><NNNN>@<domain> (--email-domain
                   required, as for teardown), the project's load_
                   candidates and its project row. Prints clean_users=,
                   clean_candidates= and clean_project=, and exits 1 unless all
                   are 0. With --served-project the project row is not read
                   (clean_project=skipped).

Options:
      --project-id <uuid>     The load project. Required by every subcommand
                              but teardown, and by every subcommand on a
                              non-local host.
      --count <n>             create: how many accounts.
      --offset <n>            create: the first candidate and address index.
                              [default: 0]
      --prefix <str>          Address prefix, at least 8 characters.
                              [default: load-207-]
      --email-domain <str>    Address domain; never openvaa.test. create
                              defaults to example.org; teardown and
                              verify-clean require it.
      --out <path>            create: the accounts file. Must not exist and
                              must lie outside the repository.
      --link-tokens           create: also mint one sign-in link token per
                              account through the Auth Admin API (no mail is
                              sent), stored as tokenHash and linkType.
      --served-project        The project is one a deployment serves: create
                              and teardown accept the default or E2E project,
                              and verify-clean does not read the project row.
      --concurrency <n>       Account writes at once, 1 to 8. [default: 4]
      --allow-remote          Required for a non-local host, with
                              --confirm-ref.
      --confirm-ref <ref>     Required for a non-local host: the URL must be
                              https://<ref>.supabase.co and <ref> must equal
                              both this value and the staging project_ref in
                              infra/envs/staging/supabase/terraform.tfvars.
                              Every other host is refused.
  -h, --help                  Show this help and exit.

Environment:
  SUPABASE_URL                Supabase URL; falls back to PUBLIC_SUPABASE_URL.
  SUPABASE_SECRET_KEY         Secret key (service_role); never committed.
  LOAD_CANDIDATE_PASSWORD     create: the password every account gets. Set it
                              in the shell only; it is never written or
                              printed.
  DEV_SEED_ALLOW_REMOTE       Is not honoured by load-accounts: a non-local
                              host needs --allow-remote and --confirm-ref.
  The repo-root \`.env\` is loaded at startup; variables exported in the shell
  win over it.
`;
