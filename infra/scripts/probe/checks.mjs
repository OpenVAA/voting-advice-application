/**
 * The probe's check registry. Each check has a stable name, names the one source it reads, and compares what that source served with the expected values read from tracked files. `run` returns `{ pass: true }` or `{ pass: false, finding }`.
 *
 * A check may also hold `runHost`, which runs once for each host the public source was given, in the order given, and returns a verdict of the same shape, or `null` when it has nothing to say of that host. A check with `runHost` and no `run` is a host check alone: it gives no result when no host is given. Each host's result is named by the check and the host, and its line follows the check's own.
 *
 * A finding is one line of prose an operator can paste into a tracked record, so it passes `pasteSafe`: no `=`, no `@`, no run of 32 or more hexadecimal digits and no secret word directly followed by `:` or `=`. A finding names a number or a boolean as it is, a string in quotes when it is short, is written in a plain alphabet of letters, digits, spaces and `._:/*,+-` and passes the screen, and any other value by its JSON type alone. Of a field that holds an address, a user name or a credential a finding names the field and never a value. Every comparison is aware of the JSON type: a string `"true"` served for the boolean `true` is a finding.
 *
 * The checks run, and their lines print, in the order of `CHECKS`. `keyModelNote` formats the key model the management source reads; that note is not a check and never changes a verdict.
 *
 * This module has no side effect on import.
 */

/** @type {Array<{ name: string, source: string, run?: (expected: object, responses: object) => { pass: true } | { pass: false, finding: string }, runHost?: (expected: object, responses: object, host: object) => { pass: true } | { pass: false, finding: string } | null }>} */
export const CHECKS = [
  /** The served `max_rows` is a number equal to `api.max_rows` of the JSON and to the frontend's `SUPABASE_PAGE_SIZE`. */
  {
    name: 'api.max-rows',
    source: 'management',
    run(expected, responses) {
      const { json, pageSize } = expected.maxRows;
      if (json !== pageSize)
        return {
          pass: false,
          finding: `hosted-settings.json sets max_rows ${json} but SUPABASE_PAGE_SIZE is ${pageSize}, so no served value can agree with both`
        };
      const served = responses.management.postgrest.max_rows;
      if (typeof served !== 'number')
        return {
          pass: false,
          finding: `the served max_rows is ${jsonType(served)}, not the number ${json} that hosted-settings.json and SUPABASE_PAGE_SIZE give`
        };
      if (served !== json)
        return {
          pass: false,
          finding: `the served max_rows is ${served}, not the ${json} that hosted-settings.json and SUPABASE_PAGE_SIZE give`
        };
      return { pass: true };
    }
  },
  /** With the root's `enable_access_token_hook` on, the hook's enabled flag and URI are the JSON's `auth_hook`; with it off, the flag is false. */
  {
    name: 'auth.access-token-hook',
    source: 'management',
    run(expected, responses) {
      return hookCheck(
        expected.hooks.accessToken,
        'enable_access_token_hook',
        'hook_custom_access_token_enabled',
        expected.authHook,
        responses.management.auth
      );
    }
  },
  /** The same for the send-email hook, `enable_send_email_hook` and `auth_send_email_hook`. */
  {
    name: 'auth.send-email-hook',
    source: 'management',
    run(expected, responses) {
      return hookCheck(
        expected.hooks.sendEmail,
        'enable_send_email_hook',
        'hook_send_email_enabled',
        expected.authSendEmailHook,
        responses.management.auth
      );
    }
  },
  /** `site_url` is the root's `public_origin`. */
  {
    name: 'auth.site-url',
    source: 'management',
    run(expected, responses) {
      return verdict([
        compare('site_url', responses.management.auth.site_url, expected.publicOrigin, "the root's public_origin")
      ]);
    }
  },
  /** `uri_allow_list` is exactly the string the module builds: the origin, and then `https://*.<tenant_zone>` when the root sets a tenant zone, each followed by each of the JSON's `redirect_callback_paths`, joined by commas, in order and without spaces. */
  {
    name: 'auth.redirects',
    source: 'management',
    run(expected, responses) {
      return redirectCheck(expected, responses.management.auth.uri_allow_list);
    }
  },
  /** `disable_signup` is the JSON's. */
  {
    name: 'auth.signup-closed',
    source: 'management',
    run(expected, responses) {
      const served = responses.management.auth.disable_signup;
      return verdict([compare('disable_signup', served, expected.auth.disable_signup, JSON_FILE)]);
    }
  },
  /** `mailer_autoconfirm` is the JSON's. */
  {
    name: 'auth.email-confirm',
    source: 'management',
    run(expected, responses) {
      const served = responses.management.auth.mailer_autoconfirm;
      return verdict([compare('mailer_autoconfirm', served, expected.auth.mailer_autoconfirm, JSON_FILE)]);
    }
  },
  /** While the root's `enable_send_email_hook` is off: host, port, sender address and sender name are the root's `smtp` object, and an SMTP user name is set; a root without an `smtp` object fails it. While the hook is on, the hook takes the mail and the module sends no SMTP settings, so whatever the project stores passes. */
  {
    name: 'auth.smtp',
    source: 'management',
    run(expected, responses) {
      return smtpCheck(expected, responses.management.auth);
    }
  },
  /** `oauth_server_enabled` and `oauth_server_allow_dynamic_registration` are `enabled` and `allow_dynamic_registration` of `[auth.oauth_server]` in config.toml. */
  {
    name: 'auth.oauth-server',
    source: 'management',
    run(expected, responses) {
      const served = responses.management.auth;
      function origin(key) {
        return `config.toml [auth.oauth_server] ${key}`;
      }
      return verdict([
        compare('oauth_server_enabled', served.oauth_server_enabled, expected.oauthServer.enabled, origin('enabled')),
        compare(
          'oauth_server_allow_dynamic_registration',
          served.oauth_server_allow_dynamic_registration,
          expected.oauthServer.allow_dynamic_registration,
          origin('allow_dynamic_registration')
        )
      ]);
    }
  },
  /** Every other key of the JSON's `auth` group is served with its JSON value. */
  {
    name: 'auth.other-settings',
    source: 'management',
    run(expected, responses) {
      const served = responses.management.auth;
      return verdict(
        Object.keys(expected.auth)
          .filter((key) => !AUTH_KEYS_CHECKED_ALONE.includes(key))
          .map((key) => compare(key, served[key], expected.auth[key], JSON_FILE))
      );
    }
  },
  /** `db_schema` and `db_extra_search_path` are the JSON's. */
  {
    name: 'api.schemas',
    source: 'management',
    run(expected, responses) {
      const served = responses.management.postgrest;
      return verdict(
        ['db_schema', 'db_extra_search_path'].map((key) => compare(key, served[key], expected.api[key], JSON_FILE))
      );
    }
  },
  /** The deployed slugs are exactly the function directories of the repository (a directory under apps/supabase/supabase/functions/ holding an index.ts), each one ACTIVE. A slug beyond them, such as a temporary function left behind, fails it. Slugs are compared as sets and named in sorted order. */
  {
    name: 'functions.deployed',
    source: 'management',
    run(expected, responses) {
      return deployedCheck(expected, responses.management.functions);
    }
  },
  /** Each of those functions that is deployed serves the `verify_jwt` its `[functions.<slug>]` table of config.toml declares, `true` when it declares none. */
  {
    name: 'functions.verify-jwt',
    source: 'management',
    run(expected, responses) {
      return verifyJwtCheck(expected, responses.management.functions);
    }
  },
  /** The anon `/auth/v1/settings` serves `disable_signup` and `mailer_autoconfirm` as the JSON's. */
  {
    name: 'auth.public-settings',
    source: 'public',
    run(expected, responses) {
      const served = responses.public.settings;
      return verdict(AUTH_KEYS_CHECKED_ALONE.map((key) => compare(key, served[key], expected.auth[key], JSON_FILE)));
    }
  },
  /** Each host given answers a project through `project_for_host`, asked with the publishable key. A host that answers `null` fails as answering no project, and a lookup that is refused or answers neither a project id nor `null` fails as not read. The line names the host and never the project. */
  {
    name: 'hosts.project',
    source: 'public',
    runHost(expected, responses, host) {
      if (host.answer === 'project') return { pass: true };
      if (host.answer === 'none') return { pass: false, finding: 'answers no project' };
      return { pass: false, finding: `not read (${host.reason})` };
    }
  },
  /** One anon read of the nominations of the root's `public_project_id` returns them all: `Content-Range` is `0-(N-1)/N`, the body holds N rows, and N is more than 1000, the hosted default page. A range that stops short is a truncation; an unsatisfied range with a total of 0 means no row is readable, so the project may be closed for voters or hold no nominations. The same read is made of the project of each host given that answers one, and judged the same way; a host that answers no project gets no line here. */
  {
    name: 'rows.read-whole',
    source: 'public',
    run(expected, responses) {
      return readWholeCheck(responses.public.rows, "the root's public_project_id");
    },
    runHost(expected, responses, host) {
      if (host.answer !== 'project') return null;
      if (host.rows.error !== undefined) return { pass: false, finding: `not read (${host.rows.error})` };
      return readWholeCheck(host.rows, "the host's project");
    }
  },
  /** `account-access` answers a `check-code` with 200 and a status, and `contestant-admin` answers a GET with 405 and its own method-not-allowed body: each function, not the gateway, answered. */
  {
    name: 'functions.served',
    source: 'public',
    run(expected, responses) {
      const served = responses.public.functions;
      return verdict([
        answerClause('account-access', served.accountAccess, 200, 'status-object'),
        answerClause('contestant-admin', served.contestantAdmin, 405, 'method-not-allowed')
      ]);
    }
  },
  /** Called with no `apikey` and no `Authorization`, as the identity provider's browser redirect arrives, `identity-callback` answers a GET with 400 and its own `{"result":"bad_request"}`, so the gateway demands no JWT, and a POST of `{}` without the frontend server's credential header with 401 and its own `{"result":"refused"}`, so an unverified caller is refused with a fixed body and no detail. */
  {
    name: 'functions.identity-callback-unverified',
    source: 'public',
    run(expected, responses) {
      const served = responses.public.functions;
      return verdict([
        answerClause(
          'identity-callback, called by GET with no key,',
          served.identityCallbackGet,
          400,
          'bad-request-result'
        ),
        answerClause(
          'identity-callback, called by POST of an empty object with no key,',
          served.identityCallbackPost,
          401,
          'refused-result'
        )
      ]);
    }
  },
  /** The served bucket ids are exactly the `[storage.buckets.<id>]` tables of config.toml, each with its `public` flag. The bucket list is read from the Management API. */
  {
    name: 'storage.buckets',
    source: 'management',
    run(expected, responses) {
      return bucketsCheck(expected, responses.management.buckets);
    }
  },
  /** The names of the policies on `storage.objects` are exactly the ones the schema files create. Each missing policy is named, and a served policy no schema file creates is named as unexpected. The names are read from the catalog, so a bucket that is served while its policies are gone fails here rather than in `storage.buckets`. */
  {
    name: 'storage.policies',
    source: 'catalog',
    run(expected, responses) {
      return storagePoliciesCheck(expected, responses.catalog.storagePolicies);
    }
  },
  /** The functions the JSON's two hook URIs name exist, as `<schema>.<name>(jsonb)`. */
  {
    name: 'db.hook-functions',
    source: 'catalog',
    run(expected, responses) {
      const served = responses.catalog.hooks;
      return verdict(
        expected.hookFunctions.map((signature) =>
          served[signature] === true ? null : `${signature} is not in the database`
        )
      );
    }
  },
  /** The `statement_timeout` of `anon` is the one the last `ALTER ROLE anon` of the migrations sets. */
  {
    name: 'db.anon-timeout',
    source: 'catalog',
    run(expected, responses) {
      return anonTimeoutCheck(expected, responses.catalog.anonConfig);
    }
  },
  /** The server's major version is `[db] major_version` of config.toml. */
  {
    name: 'db.postgres-major',
    source: 'catalog',
    run(expected, responses) {
      return verdict([
        compare(
          'the server major version',
          responses.catalog.major,
          expected.postgresMajor,
          'config.toml [db] major_version'
        )
      ]);
    }
  },
  /** The tenant zone the database stores, from which each new project's subdomain is built, is `tenant_zone` of the root's `terraform.tfvars`, or both are unset. */
  {
    name: 'db.tenant-zone',
    source: 'catalog',
    run(expected, responses) {
      return verdict([
        compare(
          'tenant_zone of private.deployment_settings',
          responses.catalog.tenantZone,
          expected.tenantZone,
          'tenant_zone of terraform.tfvars; bootstrap-deployment.sql stores it from BOOTSTRAP_TENANT_ZONE'
        )
      ]);
    }
  },
  /** `infra/scripts/check-seed.sql` exits 0: no seed user, no local address, no demo key and a cleanup key that can delete. Its finding classes are named; its exit 2, or any status but 0 and 3, is could-not-run. */
  {
    name: 'no-seed',
    source: 'catalog',
    run(expected, responses) {
      return noSeedCheck(responses.catalog.seed);
    }
  }
];

/** The keys of the JSON `auth` group that a check of their own compares. */
const AUTH_KEYS_CHECKED_ALONE = ['disable_signup', 'mailer_autoconfirm'];

/**
 * Runs the given checks, every registered check by default.
 *
 * @param expected - The expected values `readExpected` read.
 * @param responses - What the sources served, by source name; it must hold every source the checks read.
 * @param checks - The entries of `CHECKS` to run, in registry order.
 * @returns `[{ name, host?, pass, finding }]` in registry order, each check's own result first and then one per host its `runHost` judges, in the order of `responses.public.hosts`; `host` names that host. `finding` is `null` for a check that passes. A finding that does not pass `pasteSafe` is replaced by a fixed line that does.
 */
export function runChecks(expected, responses, checks = CHECKS) {
  const hosts = responses.public?.hosts ?? [];
  return checks.flatMap(({ name, run, runHost }) => {
    const results = run === undefined ? [] : [result(name, undefined, run(expected, responses))];
    if (runHost !== undefined)
      for (const host of hosts) {
        const judged = runHost(expected, responses, host);
        if (judged !== null) results.push(result(name, host.host, judged));
      }
    return results;
  });
}

/** One check's result, with its finding screened. */
function result(name, host, judged) {
  const named = host === undefined ? { name } : { name, host };
  if (judged.pass) return { ...named, pass: true, finding: null };
  const finding = typeof judged.finding === 'string' && pasteSafe(judged.finding) ? judged.finding : WITHHELD;
  return { ...named, pass: false, finding };
}

/**
 * The line a result prints: `PASS <name>` or `FAIL <name>: <finding>`, with the host after the name for a host's result. A line that fails `pasteSafe` is replaced by a fixed line that names the check alone.
 *
 * @param result - One result of `runChecks`.
 */
export function checkLine({ name, host, pass, finding }) {
  const subject = host === undefined ? name : `${name} ${host}`;
  const line = pass ? `PASS ${subject}` : `FAIL ${subject}: ${finding}`;
  return pasteSafe(line) ? line : `FAIL ${name}: ${LINE_WITHHELD}`;
}

const LINE_WITHHELD = 'the line was withheld because it fails the paste screen';

const WITHHELD = 'the finding was withheld because it fails the paste screen';

/**
 * The one line that reports the key model, printed after the check lines.
 *
 * @param keys - The key model the management source read: `{ issued, issuedError?, legacy, legacyError? }`.
 * @returns `NOTE key-model: issued <type/name, ...>; legacy keys <enabled|disabled|endpoint gone>`, with `not read
 *   (<reason>)` in place of a part whose read failed. A line that fails `pasteSafe` is replaced by a fixed line.
 */
export function keyModelNote(keys) {
  const issued =
    keys.issued === null
      ? `issued not read (${keys.issuedError})`
      : `issued ${keys.issued.length === 0 ? 'none' : keys.issued.map(keyLabel).sort().join(', ')}`;
  const legacy =
    keys.legacy === null
      ? `legacy keys not read (${keys.legacyError})`
      : `legacy keys ${keys.legacy === 'gone' ? 'endpoint gone' : keys.legacy}`;
  const line = `NOTE key-model: ${issued}; ${legacy}`;
  return pasteSafe(line) ? line : NOTE_WITHHELD;
}

/** A key's type or name as the note names it, in a plain alphabet. */
function plainLabel(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(value) ? value : '(unnamed)';
}

/** An issued key as the note names it: its type and its name. */
function keyLabel({ type, name }) {
  return `${plainLabel(type)}/${plainLabel(name)}`;
}

const NOTE_WITHHELD = 'NOTE key-model: withheld because it fails the paste screen';

const SECRET_WORD_LABEL =
  /(?:^|[^A-Za-z])(?:secrets?|password|passwd|pass|pwd|tokens?|keys?|credentials?|bearer|authorization)[:=]/i;

/**
 * Whether one output line may be pasted into a tracked record.
 *
 * @param line - A line the probe prints.
 */
export function pasteSafe(line) {
  return !/[=@]/.test(line) && !/[0-9A-Fa-f]{32,}/.test(line) && !SECRET_WORD_LABEL.test(line);
}

/** The JSON type of a served value, for a finding that must not print the value itself. */
function jsonType(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'an array';
  if (typeof value === 'object') return 'an object';
  if (typeof value === 'string') return 'a string';
  if (typeof value === 'boolean') return 'a boolean';
  return typeof value;
}

const PLAIN_TEXT = /^[A-Za-z0-9 ._:/*,+-]{0,160}$/;

/** A value as a finding may name it. */
function show(value) {
  if (value === undefined) return 'absent';
  if (value === null || typeof value === 'boolean' || typeof value === 'number') return String(value);
  if (typeof value === 'string')
    return PLAIN_TEXT.test(value) && pasteSafe(value) ? `"${value}"` : `a string of ${value.length} characters`;
  return jsonType(value);
}

/** A value as a finding may name it, with its JSON type in front. */
function typed(value) {
  if (value === undefined || value === null) return show(value);
  if (typeof value === 'object') return jsonType(value);
  return `the ${typeof value} ${show(value)}`;
}

/** Equality of two JSON values that holds only when their JSON types agree. */
function sameJson(a, b) {
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return a === b;
  return Array.isArray(a) === Array.isArray(b) && JSON.stringify(a) === JSON.stringify(b);
}

function sameType(a, b) {
  return a === undefined || b === undefined ? a === b : jsonType(a) === jsonType(b);
}

/**
 * One served field compared with its expected value.
 *
 * @param field - The served field's name.
 * @param origin - Where the expected value is set, as the finding says it.
 * @returns `null` when the values agree, else one clause of a finding.
 */
function compare(field, served, expected, origin) {
  if (sameJson(served, expected)) return null;
  return sameType(served, expected)
    ? `${field} is ${show(served)}, expected ${show(expected)} from ${origin}`
    : `${field} is ${typed(served)}, expected ${typed(expected)} from ${origin}`;
}

/** As `compare`, for a field whose values a finding must not name. */
function compareHidden(field, served, expected, origin) {
  if (sameJson(served, expected)) return null;
  return sameType(served, expected)
    ? `${field} differs from ${origin}`
    : `${field} is ${jsonType(served)}, expected ${jsonType(expected)} from ${origin}`;
}

/** The verdict of a check from its clauses, of which each non-null one is a fault. */
function verdict(clauses) {
  const faults = clauses.filter((c) => c !== null);
  return faults.length === 0 ? { pass: true } : { pass: false, finding: faults.join('; ') };
}

const JSON_FILE = 'hosted-settings.json';

/** The served state of one hook against the root's switch and the JSON group the module sends while it is on. */
function hookCheck(switchedOn, switchName, enabledField, group, served) {
  if (!switchedOn) return verdict([compare(enabledField, served[enabledField], false, `the root's ${switchName}`)]);
  return verdict(Object.keys(group).map((key) => compare(key, served[key], group[key], JSON_FILE)));
}

/** The origins a sign-in link may redirect to, in the order the module sends them: the public origin, then any one label under the tenant zone when the root sets one. */
function redirectOrigins(expected) {
  return expected.tenantZone === null
    ? [expected.publicOrigin]
    : [expected.publicOrigin, `https://*.${expected.tenantZone}`];
}

/** The served redirect allow list against the exact string the module builds: each redirect origin followed by each path, origin by origin. */
function redirectCheck(expected, served) {
  const built = redirectOrigins(expected).flatMap((origin) => expected.redirectPaths.map((p) => `${origin}${p}`));
  const want = built.join(',');
  if (served === want) return { pass: true };
  const list = 'the list the module builds from public_origin, tenant_zone and redirect_callback_paths';
  if (typeof served !== 'string')
    return { pass: false, finding: `uri_allow_list is ${typed(served)}, expected ${list}` };
  const entries = served.split(',');
  if (entries.length !== built.length) {
    const count = `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`;
    return { pass: false, finding: `uri_allow_list holds ${count}, expected the ${built.length} of ${list}` };
  }
  const trimmed = entries.map((e) => e.trim());
  if (trimmed.join(',') === want) return { pass: false, finding: `uri_allow_list differs in spacing from ${list}` };
  if ([...trimmed].sort().join(',') === [...built].sort().join(','))
    return { pass: false, finding: `uri_allow_list holds the entries of ${list} in another order` };
  const index = built.findIndex((entry, i) => entry !== trimmed[i]);
  return {
    pass: false,
    finding: `entry ${index + 1} of uri_allow_list is ${show(trimmed[index])}, expected ${show(built[index])} from ${list}`
  };
}

/** The served SMTP settings against the root's smtp object while the send-email hook is off; the sender address and name are compared unnamed. */
function smtpCheck(expected, served) {
  if (expected.hooks.sendEmail) return { pass: true };
  if (expected.smtp === null)
    return {
      pass: false,
      finding:
        "the root declares no smtp object, so the module sends no SMTP settings and the auth service's own mail has no sender"
    };
  function origin(attribute) {
    return `the root's smtp.${attribute}`;
  }
  return verdict([
    compare('smtp_host', served.smtp_host, expected.smtp.host, origin('host')),
    compare('smtp_port', served.smtp_port, expected.smtp.port, origin('port')),
    compareHidden('smtp_admin_email', served.smtp_admin_email, expected.smtp.admin_email, origin('admin_email')),
    compareHidden('smtp_sender_name', served.smtp_sender_name, expected.smtp.sender_name, origin('sender_name')),
    served.smtp_user_present === true
      ? null
      : 'smtp_user is not set, so the auth service cannot sign in to the SMTP server'
  ]);
}

/** A function slug as a finding may name it. */
function showSlug(slug) {
  return typeof slug === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(slug) ? slug : `a slug that is ${show(slug)}`;
}

/** The served functions against the directories of the repository: the same set of slugs, each one ACTIVE. */
function deployedCheck(expected, served) {
  if (!Array.isArray(served))
    return { pass: false, finding: `the functions list is ${jsonType(served)}, not an array` };
  const want = expected.functions.map((f) => f.slug);
  const servedSlugs = served.map((entry) => entry.slug);
  const missing = want.filter((slug) => !servedSlugs.includes(slug));
  const unexpected = [...new Set(servedSlugs.filter((slug) => !want.includes(slug)).map(showSlug))].sort();
  const inactive = want.flatMap((slug) => {
    const entry = served.find((e) => e.slug === slug);
    return entry === undefined || entry.status === 'ACTIVE' ? [] : [`${slug} is ${show(entry.status)}, not ACTIVE`];
  });
  return verdict([
    missing.length === 0 ? null : `not deployed: ${missing.join(', ')}`,
    unexpected.length === 0 ? null : `deployed but without a directory in the repository: ${unexpected.join(', ')}`,
    ...inactive
  ]);
}

/** The served `verify_jwt` of each function of the repository that is served, against what config.toml declares. */
function verifyJwtCheck(expected, served) {
  if (!Array.isArray(served))
    return { pass: false, finding: `the functions list is ${jsonType(served)}, not an array` };
  return verdict(
    expected.functions.map(({ slug, verifyJwt }) => {
      const entry = served.find((e) => e.slug === slug);
      return entry === undefined ? null : compare(`verify_jwt of ${slug}`, entry.verify_jwt, verifyJwt, 'config.toml');
    })
  );
}

/** The hosted API's default page: a read that returns more rows than this shows the page limit was raised. */
const HOSTED_DEFAULT_PAGE_LIMIT = 1000;

const CONTENT_RANGE = /^(\d+)-(\d+)\/(\d+)$/;
const UNSATISFIED_RANGE = /^\*\/(\d+)$/;

/** The nominations read against the whole of the project's nominations, which must number more than a default page. `subject` names the project as a finding names it. */
function readWholeCheck(served, subject) {
  const { status, contentRange, rows } = served;
  if (status !== 200 && status !== 206)
    return { pass: false, finding: `the nominations read answered ${status}, so no row was read` };
  const range = typeof contentRange === 'string' ? CONTENT_RANGE.exec(contentRange) : null;
  const empty = typeof contentRange === 'string' ? UNSATISFIED_RANGE.exec(contentRange) : null;
  if (empty !== null && Number(empty[1]) === 0)
    return {
      pass: false,
      finding: `no nominations of ${subject} are readable with the publishable key (Content-Range */0): the project may be closed for voters, or hold no nominations`
    };
  if (range === null)
    return {
      pass: false,
      finding: `the nominations read gave Content-Range ${show(contentRange ?? undefined)}, not a range with the total of rows`
    };
  const [first, last, total] = range.slice(1).map(Number);
  if (first !== 0 || last !== total - 1)
    return {
      pass: false,
      finding: `the nominations read returned rows ${first}-${last} of ${total} (Content-Range ${contentRange}): ${last - first + 1} of ${total} rows, truncated by a page limit`
    };
  if (rows !== total)
    return {
      pass: false,
      finding: `the nominations read gave Content-Range ${contentRange}, but its body holds ${rows === null ? 'no array of rows' : `${rows} rows`}`
    };
  if (total <= HOSTED_DEFAULT_PAGE_LIMIT)
    return {
      pass: false,
      finding: `the nominations read returned all ${total} rows, but more than ${HOSTED_DEFAULT_PAGE_LIMIT} are needed to show a read past the hosted default page of ${HOSTED_DEFAULT_PAGE_LIMIT}`
    };
  return { pass: true };
}

/** The names the findings give the kinds of body a function's answer can hold. */
const BODY_NAMES = {
  'method-not-allowed': 'its own method-not-allowed body',
  'internal-server-error': 'its own internal-server-error body',
  'bad-request-result': 'its own bad_request result',
  'refused-result': 'its own refused result',
  'status-object': 'a body with a status',
  other: 'another body than the function writes',
  'not-json': 'a body that is not JSON'
};

/** One call of a function against the status and the kind of body the function itself answers with. */
function answerClause(call, served, status, kind) {
  if (served.status === status && served.kind === kind) return null;
  return `${call} answered ${served.status} with ${BODY_NAMES[served.kind] ?? 'an unknown body'}, expected ${status} with ${BODY_NAMES[kind]}`;
}

/** A bucket id as a finding may name it. */
function showBucket(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : `a bucket whose id is ${show(id)}`;
}

/** The served buckets against the tables of config.toml: the same set of ids, each with its `public` flag. */
function bucketsCheck(expected, served) {
  if (!Array.isArray(served)) return { pass: false, finding: `the bucket list is ${jsonType(served)}, not an array` };
  const want = expected.buckets.map((b) => b.id);
  const servedIds = served.map((b) => b.id);
  const missing = want.filter((id) => !servedIds.includes(id));
  const unexpected = [...new Set(servedIds.filter((id) => !want.includes(id)).map(showBucket))].sort();
  return verdict([
    missing.length === 0 ? null : `not served: ${missing.join(', ')}`,
    unexpected.length === 0 ? null : `served but not declared in config.toml: ${unexpected.join(', ')}`,
    ...expected.buckets.map(({ id, public: isPublic }) => {
      const entry = served.find((b) => b.id === id);
      return entry === undefined ? null : compare(`public of ${id}`, entry.public, isPublic, 'config.toml');
    })
  ]);
}

/** A policy name as a finding may name it: an identifier as it is, other plain text in quotes, anything else by its length. */
function showPolicy(name) {
  if (/^[A-Za-z0-9_-]{1,63}$/.test(name)) return name;
  if (/^[A-Za-z0-9 ._-]{1,63}$/.test(name) && pasteSafe(name)) return `"${name}"`;
  return `a policy whose name is a string of ${name.length} characters`;
}

/** The served `storage.objects` policy names against the ones the schema files create. */
function storagePoliciesCheck(expected, served) {
  const servedNames = new Set(served);
  const wanted = new Set(expected.storagePolicies);
  const missing = expected.storagePolicies.filter((name) => !servedNames.has(name)).map(showPolicy);
  const unexpected = [...new Set(served.filter((name) => !wanted.has(name)))].sort().map(showPolicy);
  return verdict([
    missing.length === 0 ? null : `missing: ${missing.join(', ')}`,
    unexpected.length === 0 ? null : `unexpected, created by no schema file: ${unexpected.join(', ')}`
  ]);
}

const ANON_TIMEOUT_ORIGIN = 'the last ALTER ROLE anon of the migrations';

/** The `statement_timeout` of `anon` the catalog serves against the one the migrations set. */
function anonTimeoutCheck(expected, anonConfig) {
  const settings = Array.isArray(anonConfig) ? anonConfig : [];
  const timeouts = settings.filter((e) => typeof e === 'string' && e.startsWith('statement_timeout='));
  if (timeouts.length === 0)
    return {
      pass: false,
      finding: `the anon role sets no statement_timeout, expected ${show(expected.anonTimeout)} from ${ANON_TIMEOUT_ORIGIN}`
    };
  const served = timeouts.at(-1).slice('statement_timeout='.length);
  if (served === expected.anonTimeout) return { pass: true };
  return {
    pass: false,
    finding: `the anon role's statement_timeout is ${show(served)}, expected ${show(expected.anonTimeout)} from ${ANON_TIMEOUT_ORIGIN}`
  };
}

/** The seed check's verdict, naming only its finding classes. */
function noSeedCheck(seed) {
  if (seed.clean) return { pass: true };
  if (seed.classes.length === 0)
    return { pass: false, finding: 'check-seed reported a finding of no class the probe knows' };
  return {
    pass: false,
    finding: `check-seed reported ${seed.classes.length} finding(s) of the local seed: ${seed.classes.join(', ')}`
  };
}
