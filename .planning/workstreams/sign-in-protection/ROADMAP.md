# Roadmap: OpenVAA

This file is the roadmap of the `sign-in-protection` workstream (branch `claude/project-thread-rjvauz`). Phase numbers are shared across the workstreams; **350 to 359 are reserved for this workstream's v2.29**. 360 to 369 belong to `admin-components`.

## Milestones

- 📋 **v2.29 Sign-in Protection** — Phases 350-356 (planned 2027-01-01, nothing built)

## Phases

- [ ] **Phase 350: Security Notification Mails** — a mail when a password, address or second factor changes
- [ ] **Phase 351: Per-Visitor Rate Limits, Spike** — what Supabase Auth counts by, per caller
- [ ] **Phase 352: Per-Visitor Rate Limits** — every Auth call counted by the visitor's address
- [ ] **Phase 353: Contestants' Second Factor, Rule and Setting** — the setting, the floor and the database rule
- [ ] **Phase 354: Contestants' Second Factor, Screens and Recovery** — the gate, the settings section, an administrator removes a factor
- [ ] **Phase 355: CAPTCHA** — a bot check a deployment can turn on
- [ ] **Phase 356: Close** — documents, the findings register, one full browser run

## Phase Details

### Phase 350: Security Notification Mails
**Goal**: A change to an account's password, address or second factor reaches its owner by mail.
**Depends on**: nothing
**Requirements**: NOTE-01 to NOTE-05
**Success Criteria** (what must be TRUE):
  1. Changing a password in either app puts one mail in Mailpit for that account, in its language, with no sign-in link.
  2. The request the database queues holds a user id and a kind and nothing else (pgTAP reads `net.http_request_queue`).
  3. A call without the platform key is refused; the function's log has one `mail` line and no address.
  4. With a kind's setting off, no request is queued for it.
**Plans**: 350-01 (database and function), 350-02 (texts, settings, documents)

### Phase 351: Per-Visitor Rate Limits, Spike
**Goal**: It is known, by measurement, how each of our callers must call Supabase Auth to be counted per visitor.
**Depends on**: nothing
**Requirements**: RATE-01
**Success Criteria**:
  1. A table of caller × key × header × observed limit, measured locally, with the hosted cases listed for the operator's script.
  2. A recommendation between the two shapes in `351-CONTEXT.md`, with what each costs.
**Plans**: 351-01

### Phase 352: Per-Visitor Rate Limits
**Goal**: One visitor guessing passwords uses up only their own budget.
**Depends on**: 351, and the operator's choice of shape
**Requirements**: RATE-02 to RATE-05
**Success Criteria**:
  1. Thirty-one failed sign-ins from one address are throttled while a sign-in from another address succeeds (targeted browser test with two forwarded addresses).
  2. A request carrying its own `X-Forwarded-For` or `Sb-Forwarded-For` is counted by the address our edge saw.
  3. The module's default limits are the per-visitor ones, and vaa-saas's overrides are named for removal at its next sync.
**Plans**: written after 351

### Phase 353: Contestants' Second Factor, Rule and Setting
**Goal**: The database enforces what a project chose.
**Depends on**: nothing in this milestone; lands after the gate work of `claude/project-thread-iiou70`
**Requirements**: C2F-01 to C2F-03, C2F-07
**Success Criteria**:
  1. pgTAP: under `required`, an aal1 session's entity grant in that project reads and writes nothing it could not as a stranger, and the same account's grant in an `off` project still works.
  2. A project value below the floor behaves as the floor.
  3. An account of a test entity is exempt (helper named by `admin-components` step 8; until it exists the exemption is a stub that answers false).
  4. `get_caller_second_factor` answers per project for the Contestant App.
**Plans**: 353-01

### Phase 354: Contestants' Second Factor, Screens and Recovery
**Goal**: A contestant can meet the requirement, and is not locked out for good by a lost phone.
**Depends on**: 353; `admin-components` step 6 (the shared settings component) and step 3 (the candidate page) for the two places the screens attach
**Requirements**: C2F-04 to C2F-06
**Success Criteria**:
  1. Under `required`, a new contestant sets up an authenticator app before the first protected page, and is asked for the code at each later sign-in.
  2. Under `optional`, the settings component offers it, and nothing is asked of an account without a factor.
  3. An administrator removes a factor from the candidate page's tools; the audit log has the line and the contestant a mail.
  4. The gate and the set-up view pass the axe scan.
**Plans**: 354-01 (gate and settings), 354-02 (removal Command and button)

### Phase 355: CAPTCHA
**Goal**: A deployment under attack can switch a bot check on without a release.
**Depends on**: 352 (the server paths it adds a token to)
**Requirements**: CAP-01 to CAP-05
**Success Criteria**:
  1. With the check on, a direct `POST /auth/v1/token` with the publishable key and no token is refused.
  2. Both apps sign in and ask for a recovery link with the test keys; with the check off, no request goes to the provider and the CSP does not name it.
  3. The code sign-in and the bank sign-in still work with the check on.
**Plans**: 355-01, after a half-day spike inside it on which server calls Supabase exempts

### Phase 356: Close
**Goal**: The milestone is documented and proven.
**Depends on**: 350 to 355
**Requirements**: all
**Success Criteria**:
  1. `security/FINDINGS.md`, `POLICY.md` and `KEYS.md`, the authentication pages of the docs site and the operations guide say what is true now.
  2. One complete full-suite browser run is green.
**Plans**: 356-01
