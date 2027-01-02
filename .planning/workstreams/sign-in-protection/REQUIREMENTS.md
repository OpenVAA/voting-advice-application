# Requirements: v2.29 Sign-in Protection

Asked by the operator on 2027-01-01, after Supabase's security notice to its customers: plan, in this order, security notification mails, Auth rate limits counted per visitor, a project setting for contestants' second factor, and CAPTCHA. The operator handles the Supabase dashboard items (organization MFA, members, Security Advisor) himself. The evaluation behind the order: https://claude.ai/artifact/EvYSA7pbWrtXSvQUEiZYoR

Base: `akita-ship-wip` at 7b8e613d2. Branch: `claude/project-thread-rjvauz`.

## Security notification mails

- **NOTE-01** A user gets a mail when their password was changed, their address was changed (sent to the old address), or a second factor was added to or removed from their account.
- **NOTE-02** The mail is sent by a mailing Edge Function, asked by the database (`send_email_hook` → `pg_net`), with a platform key compared in constant time. The request carries the user's id and the kind only: never an address, a token or a code.
- **NOTE-03** The mail is in the user's language, carries the project's sender and branding when the account belongs to exactly one project and the deployment's otherwise, says what changed and when, and says what to do if it was not them. It has no link that signs anyone in.
- **NOTE-04** Each kind is a hosted Auth setting (`mailer_notifications_*_enabled`) in `hosted-settings.json` and `config.toml`; one `mail` log line per mail, no address in it.
- **NOTE-05** The mails count against no project's daily mass-mail allowance, and the deployment guide and the privacy details name them.

## Rate limits per visitor

- **RATE-01** A spike measures, on the local stack and on a hosted project, whether Supabase Auth counts sign-in, verification and token refresh per `Sb-Forwarded-For` address for each of our callers, and which key each caller needs.
- **RATE-02** Every call to Supabase Auth made for a visitor (password sign-in, code sign-in, link verification, recovery request, second-factor check made on the server) is counted by the visitor's address.
- **RATE-03** The visitor's address is taken from a header only our own edge can set; a header the visitor sends is never believed.
- **RATE-04** The limits vaa-saas raised (`rate_limit_token_refresh` 600, `rate_limit_verify` 300) go back to values fit for one visitor, set in the module's defaults.
- **RATE-05** No new secret reaches the browser, and the keys table (`security/KEYS.md`) names any new holder of the secret key.

## Contestants' second factor

- **C2F-01** A project setting `access.contestantSecondFactor` with the values `off`, `optional` and `required`.
- **C2F-02** A deployment-wide floor, `private.deployment_settings.contestant_second_factor`, beside `admin_second_factor`. A project's value below the floor is read as the floor.
- **C2F-03** With `required`, the database counts no entity grant of that project in a session that has not given a second factor, except for an account of a test entity. With `optional`, the same holds for an account that has a verified factor.
- **C2F-04** The Contestant App asks for the code (or sets the factor up first) before any protected page, through the gate list and views the Admin App uses.
- **C2F-05** With `optional` or `required`, a contestant can add and remove an authenticator app on the shared settings component; with `required` they cannot be left without one.
- **C2F-06** A project administrator can remove a contestant's second factor, as a Command with an audit line; the contestant is told by mail (NOTE-01) and, with `required`, sets a new one up at the next sign-in.
- **C2F-07** A bank sign-in, a code sign-in and a mailed link each lead to the same gate: none of them stands in for the factor.

## CAPTCHA

- **CAP-01** A deployment can turn on a bot check (Cloudflare Turnstile) for password sign-in and for asking a recovery or sign-in link, in both the Contestant App and the Admin App. Off by default.
- **CAP-02** With it on, Supabase Auth refuses a sign-in without a token, also one made straight against its API with the publishable key.
- **CAP-03** The recovery and sign-in-link requests, which `account-access` serves, check the token themselves.
- **CAP-04** The widget meets WCAG 2.1 AA, is named in the content security policy only when on, and the provider is named on the privacy page as a processor only when on.
- **CAP-05** The E2E suite runs with the provider's always-pass test keys; server-to-server calls that sign nobody in are not blocked.

## Out of scope

Passkeys (experimental in Supabase, one relying party and ten origins at most); bank sign-in counting as a second factor; network restrictions; Supabase dashboard settings.
