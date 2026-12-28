/**
 * The parts of the downstream contract guard, as functions the guard and its gate test share.
 *
 * - The surface: the lines describing every contract surface, generated from the code (the reserved names of
 *   `apps/frontend/extensionContract.js`, and the exports, component props and named writer methods of the two
 *   public modules, printed by the TypeScript compiler), and the lines the contract page documents between its two
 *   markers. The two sets must be equal.
 * - The reservations: the names upstream keeps free for a downstream. They hold only in upstream: a downstream
 *   checkout tracks exactly those paths, so it is recognised by its own marker and skipped.
 * - The overlay's imports: in a downstream checkout, every import of its `instance/admin/` is one the contract allows.
 */

import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { refusedImports } from './overlayImports.mjs';
import { trackedFiles } from './text-guard.mjs';

/** The contract page, relative to the repository root. */
export const CONTRACT_PAGE =
  'apps/docs/src/routes/(content)/developers-guide/configuration/downstream-contract/+page.md';

/** The marker lines around the documented block. */
export const BLOCK_BEGIN = '<!-- downstream-contract:begin -->';
export const BLOCK_END = '<!-- downstream-contract:end -->';

/** The file a downstream checkout tracks and upstream never does. */
export const DOWNSTREAM_MARKER = '.github/upstream.conf';

/** The line printed instead of the reservations in a downstream checkout. */
export const RESERVATIONS_SKIPPED = 'downstream_contract: reservations skipped (downstream checkout)';

const FRONTEND = 'apps/frontend';
const CONTRACT_MODULE = `${FRONTEND}/extensionContract.js`;
/** The configuration `svelte-kit sync` generates, which the frontend's `tsconfig.json` extends. */
export const GENERATED_TSCONFIG = `${FRONTEND}/node_modules/$app/tsconfig.json`;

/** The writer methods the contract holds stable. */
const NAMED_WRITER_METHODS = [
  'addProjectSubdomain',
  'createAccount',
  'createProject',
  'deleteAccountInvitation',
  'deleteInvitation',
  'deletePlan',
  'deleteProject',
  'getNominatedTypes',
  'getProjectEntitlements',
  'getProjectSettings',
  'getQuestionAnswerCounts',
  'getSubdomainAvailability',
  'inviteAccountAdmin',
  'inviteProjectMember',
  'listAccountPeople',
  'listAccounts',
  'listCollectionRows',
  'listPendingTasksAcross',
  'listPlans',
  'listProjectHistory',
  'listProjectNews',
  'listProjectPeople',
  'listProjectsOverview',
  'listProjectTemplates',
  'listQuestionsAndCategories',
  'listSupportTicketsAcross',
  'mailAdminInvitation',
  'removeProjectHost',
  'renameAccount',
  'renameProject',
  'resumeAccount',
  'resumeProject',
  'revokeAccountAdmin',
  'revokeGrant',
  'savePlan',
  'setAccountLimits',
  'setPrimaryProjectHost',
  'setProjectExtras',
  'setProjectFeatures',
  'setProjectPlan',
  'setProjectStatus',
  'setUpAccount',
  'suspendAccount',
  'suspendProject',
  'withdrawProjectTemplate'
];
/** The exported object types whose members are guarded besides every `*Props`, `*Query` and `*Options` type. */
const NAMED_MEMBER_TYPES = ['AccountLimits', 'AdminNavEntry', 'EntityImportResult', 'ProjectChoice'];

/** The exact paths of a downstream's own files, which upstream never tracks. */
const RESERVED_EXACT = [
  '.github/README.md',
  DOWNSTREAM_MARKER,
  'scripts/sync-upstream.sh',
  'scripts/check-downstream-paths.sh'
];
/** The path patterns of a downstream's own files, which upstream never tracks. */
const RESERVED_PATTERNS = [
  { pattern: /^scripts\/tests\/downstream[^/]*\.ts$/, rule: 'scripts/tests/downstream*.ts' },
  { pattern: /^\.claude\/rules\/[^/]+\.md$/, rule: '.claude/rules/*.md' },
  { pattern: /^\.github\/workflows\/downstream-[^/]+\.yml$/, rule: '.github/workflows/downstream-*.yml' }
];

/**
 * @typedef {(absolutePath: string) => string | undefined} ReadOverride
 * Answers the text of a file for a read the generator makes, or `undefined` to read it from disk.
 */

/**
 * Run every part of the guard.
 * @param {{
 *   repoRoot: string,
 *   surfaceRoot?: string,
 *   readFile?: ReadOverride,
 *   shapeLines?: ReadonlyArray<string>
 * }} options - `repoRoot` is the checkout whose reservations, or whose overlay's imports, are checked; `surfaceRoot`
 *   (default `repoRoot`) the one whose code and contract page are compared; `shapeLines` replaces the generated lines
 *   when the caller has them.
 * @returns {Promise<{ code: 0 | 1, out: Array<string> }>}
 */
export async function runGuard({ repoRoot, surfaceRoot = repoRoot, readFile, shapeLines }) {
  const out = [];
  let generated;
  let documented;
  try {
    generated = shapeLines ?? (await contractShapeLines({ repoRoot: surfaceRoot, readFile }));
    const page = path.join(surfaceRoot, CONTRACT_PAGE);
    documented = readDocumentedLines(read(page, readFile));
  } catch (e) {
    return { code: 1, out: [`downstream_contract: ${e instanceof Error ? e.message : String(e)}`] };
  }
  const findings = surfaceFindings(generated, documented);
  const surfaceChanged = findings.length > 0;
  const tracked = trackedFiles({ repoRoot });
  const downstream = isDownstreamCheckout(tracked);
  const constants = await contractConstants(surfaceRoot, readFile);
  if (downstream) out.push(RESERVATIONS_SKIPPED);
  findings.push(
    ...(downstream ? overlayImportFindings : reservationFindings)({ repoRoot, trackedFiles: tracked, constants })
  );
  out.push(...findings.map((finding) => `downstream_contract: ${finding}`));
  if (findings.length > 0) {
    const remedy = surfaceChanged
      ? `A changed surface is a documented change: update ${CONTRACT_PAGE} (\`node scripts/assert-downstream-contract.mjs --print\` prints the block).`
      : downstream
        ? `An overlay file imports only the public modules, the framework and the overlay's own files; see ${CONTRACT_PAGE}.`
        : `Upstream keeps these names free for a downstream; see ${CONTRACT_PAGE}.`;
    out.push(`downstream_contract: ${findings.length} finding(s). ${remedy}`);
    return { code: 1, out };
  }
  out.push(`downstream_contract: ${generated.length} surface line(s) match ${CONTRACT_PAGE}.`);
  return { code: 0, out };
}

/**
 * Every line describing the contract's surfaces, generated from the code, sorted and deduplicated.
 *
 * Refuses, naming the file, when the configuration `svelte-kit sync` generates is missing, and refuses when the two
 * public modules do not type-check, because a type the compiler could not resolve would print as `any`.
 * @param {{ repoRoot: string, readFile?: ReadOverride }} options - The repository root, and an override of the files
 *   read, so that a change can be planted in memory.
 * @returns {Promise<Array<string>>}
 */
export async function contractShapeLines({ repoRoot, readFile }) {
  const constants = await contractConstants(repoRoot, readFile);
  const lines = Object.entries(constants).map(([name, value]) => `constant ${name} = ${JSON.stringify(value)}`);

  const generated = path.join(repoRoot, GENERATED_TSCONFIG);
  if (!existsSync(generated))
    throw new Error(
      `${GENERATED_TSCONFIG} is missing. It is generated by \`svelte-kit sync\`; run \`yarn typecheck\` (as \`yarn lint:check\` does before this guard) and run the guard again.`
    );

  const ts = /** @type {typeof import('typescript')} */ (
    createRequire(path.join(repoRoot, 'package.json'))('typescript')
  );
  const frontend = path.join(repoRoot, FRONTEND);
  const config = ts.getParsedCommandLineOfConfigFile(
    path.join(frontend, 'tsconfig.json'),
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: (/** @type {import('typescript').Diagnostic} */ d) => {
        throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
      }
    }
  );
  if (!config) throw new Error(`${FRONTEND}/tsconfig.json could not be read.`);
  const publicModules = /** @type {{ client: string, server: string }} */ (constants.PUBLIC_MODULES);
  const publicFiles = /** @type {{ client: string, server: string }} */ (constants.PUBLIC_MODULE_FILES);
  const modules = [
    { name: publicModules.client, file: path.join(frontend, publicFiles.client) },
    { name: publicModules.server, file: path.join(frontend, publicFiles.server) }
  ];
  const options = { ...config.options, noEmit: true, composite: false, incremental: false, declarationMap: false };
  const host = ts.createCompilerHost(options);
  const hostRead = host.readFile.bind(host);
  host.readFile = (/** @type {string} */ file) => readFile?.(path.resolve(file)) ?? hostRead(file);
  const program = ts.createProgram({
    rootNames: [...modules.map((m) => m.file), ...config.fileNames.filter((f) => f.endsWith('.d.ts'))],
    options,
    host
  });
  const errors = ts.getPreEmitDiagnostics(program).filter((d) => d.category === ts.DiagnosticCategory.Error);
  if (errors.length > 0)
    throw new Error(
      `the public modules do not type-check, so their types cannot be printed:\n${errors
        .slice(0, 5)
        .map(
          (d) =>
            `  ${d.file ? path.relative(repoRoot, d.file.fileName) : ''} ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`
        )
        .join('\n')}`
    );

  const checker = program.getTypeChecker();
  const flags =
    ts.TypeFormatFlags.NoTruncation |
    ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope |
    ts.TypeFormatFlags.WriteArrowStyleSignature;

  for (const { name: moduleName, file } of modules) {
    const source = program.getSourceFile(file);
    const moduleSymbol = source && checker.getSymbolAtLocation(source);
    if (!source || !moduleSymbol) throw new Error(`${path.relative(repoRoot, file)} could not be read as a module.`);
    /**
     * A type as the compiler prints it; the members of a union, or of an array's union, are sorted, because the compiler orders them by creation,
     * which a change elsewhere in the program can shift.
     * @param {import('typescript').Type} type
     * @returns {string}
     */
    function print(type) {
      const [element] = checker.isArrayType(type)
        ? checker.getTypeArguments(/** @type {import('typescript').TypeReference} */ (type))
        : [];
      if (element?.isUnion() && !element.aliasSymbol)
        return `${type.symbol.name === 'ReadonlyArray' ? 'readonly ' : ''}(${print(element)})[]`;
      if (!type.isUnion() || type.aliasSymbol) return checker.typeToString(type, source, flags);
      const members = type.types.map((member) => {
        const text = checker.typeToString(member, source, flags);
        return member.isIntersection() || text.includes('=>') ? `(${text})` : text;
      });
      const boolean = members.includes('true') && members.includes('false');
      return [
        ...members.filter((text) => !boolean || (text !== 'true' && text !== 'false')),
        ...(boolean ? ['boolean'] : [])
      ]
        .sort()
        .join(' | ');
    }
    for (const exported of checker.getExportsOfModule(moduleSymbol)) {
      const symbol = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
      const isValue = (symbol.flags & ts.SymbolFlags.Value) !== 0;
      if (isValue) {
        lines.push(`module ${moduleName} export ${exported.name}: ${print(checker.getTypeOfSymbol(symbol))}`);
        continue;
      }
      const declared = checker.getDeclaredTypeOfSymbol(symbol);
      lines.push(`module ${moduleName} export type ${exported.name}: ${print(declared)}`);
      const kind = exported.name.endsWith('Props')
        ? 'props'
        : /(Query|Options)$/.test(exported.name) || NAMED_MEMBER_TYPES.includes(exported.name)
          ? 'type'
          : undefined;
      if (kind) lines.push(...memberLines(ts, checker, print, source, kind, exported.name, declared));
      if (exported.name.endsWith('Outcome') && declared.isUnion())
        lines.push(...declared.types.map((arm) => `outcome ${exported.name}: ${print(arm)}`));
      if (exported.name === 'AdminWriter') {
        for (const method of NAMED_WRITER_METHODS) {
          const property = declared.getProperty(method);
          if (!property) {
            lines.push(`method ${print(declared)}.${method}: (missing)`);
            continue;
          }
          lines.push(
            `method ${print(declared)}.${method}: ${print(checker.getTypeOfSymbolAtLocation(property, source))}`
          );
        }
      }
    }
  }
  return [...new Set(lines)].sort();
}

/**
 * The reserved names of `extensionContract.js`, evaluated from its text (it imports nothing).
 * @param {string} repoRoot
 * @param {ReadOverride | undefined} readFile
 * @returns {Promise<Record<string, unknown>>}
 */
async function contractConstants(repoRoot, readFile) {
  const text = read(path.join(repoRoot, CONTRACT_MODULE), readFile);
  return import(`data:text/javascript;base64,${Buffer.from(text).toString('base64')}`);
}

/**
 * The read of one file, through the override when it answers.
 * @param {string} absolutePath
 * @param {ReadOverride | undefined} readFile
 * @returns {string}
 */
function read(absolutePath, readFile) {
  return readFile?.(absolutePath) ?? readFileSync(absolutePath, 'utf8');
}

/**
 * The member lines of one guarded object type. A member declared only by the framework's own types (the DOM
 * attributes a component passes through) is summarised by the name of the type declaring it, on one `inherits` line.
 * @param {typeof import('typescript')} ts
 * @param {import('typescript').TypeChecker} checker
 * @param {(type: import('typescript').Type) => string} print
 * @param {import('typescript').SourceFile} source
 * @param {'props' | 'type'} kind
 * @param {string} name
 * @param {import('typescript').Type} type
 * @returns {Array<string>}
 */
function memberLines(ts, checker, print, source, kind, name, type) {
  const lines = [];
  const inherited = new Set();
  for (const member of checker.getPropertiesOfType(type)) {
    const declarations = member.declarations ?? [];
    const external =
      declarations.length > 0 && declarations.every((d) => d.getSourceFile().fileName.includes('/node_modules/'));
    if (external) {
      for (const declaration of declarations) {
        let parent = declaration.parent;
        while (parent && !ts.isInterfaceDeclaration(parent) && !ts.isTypeAliasDeclaration(parent))
          parent = parent.parent;
        if (parent) inherited.add(parent.name.text);
      }
      continue;
    }
    const optional = member.flags & ts.SymbolFlags.Optional ? '?' : '';
    lines.push(
      `${kind} ${name}.${member.name}${optional}: ${print(checker.getTypeOfSymbolAtLocation(member, source))}`
    );
  }
  if (inherited.size > 0) lines.push(`${kind} ${name} inherits: ${[...inherited].sort().join(', ')}`);
  return lines;
}

/**
 * The lines of the fenced block between the two markers.
 * @param {string} markdown - The page.
 * @returns {Array<string>}
 * @throws When a marker is missing or given more than once, or the markers hold no fenced block.
 */
export function readDocumentedLines(markdown) {
  const lines = markdown.split('\n');
  const begins = lines.flatMap((line, i) => (line.trim() === BLOCK_BEGIN ? [i] : []));
  const ends = lines.flatMap((line, i) => (line.trim() === BLOCK_END ? [i] : []));
  if (begins.length !== 1 || ends.length !== 1 || begins[0] > ends[0])
    throw new Error(`${CONTRACT_PAGE} must hold ${BLOCK_BEGIN} once, followed by ${BLOCK_END} once.`);
  const inner = lines.slice(begins[0] + 1, ends[0]);
  const open = inner.findIndex((line) => line.startsWith('```'));
  const close = inner.findIndex((line, i) => i > open && line.startsWith('```'));
  if (open < 0 || close < 0) throw new Error(`${CONTRACT_PAGE} holds no fenced block between its markers.`);
  return inner.slice(open + 1, close).filter((line) => line.trim() !== '');
}

/**
 * The differences between the generated and the documented lines, each naming its surface.
 * @param {ReadonlyArray<string>} generated
 * @param {ReadonlyArray<string>} documented
 * @returns {Array<string>}
 */
export function surfaceFindings(generated, documented) {
  const doc = new Set(documented);
  const code = new Set(generated);
  return [
    ...generated.filter((line) => !doc.has(line)).map((line) => `${surfaceOf(line)}: not documented: ${line}`),
    ...documented
      .filter((line) => !code.has(line))
      .map((line) => `${surfaceOf(line)}: documented but not generated: ${line}`)
  ];
}

/**
 * The surface a line describes: its kind and the name before the member or the type.
 * @param {string} line
 * @returns {string}
 */
function surfaceOf(line) {
  const [kind, name] = line.split(' ');
  if (kind === 'module') return `module ${name}`;
  return `${kind} ${(name ?? '').split('.')[0].replace(/:$/, '')}`;
}

/**
 * Whether the checkout is a downstream: it tracks the downstream marker.
 * @param {ReadonlyArray<string>} trackedFiles
 * @returns {boolean}
 */
export function isDownstreamCheckout(trackedFiles) {
  return trackedFiles.includes(DOWNSTREAM_MARKER);
}

/**
 * The names upstream occupies that the contract keeps for a downstream, each as a finding naming the path and rule.
 * @param {{ repoRoot: string, trackedFiles: ReadonlyArray<string>, constants: Record<string, unknown> }} options
 * @returns {Array<string>}
 */
export function reservationFindings({ repoRoot, trackedFiles, constants }) {
  const findings = [];
  const routeSegment = /** @type {string} */ (constants.EXTENSION_ROUTE_SEGMENT);
  const staticDirName = /** @type {string} */ (constants.EXTENSION_STATIC_DIR);
  const messagePrefix = /** @type {string} */ (constants.MESSAGE_NAMESPACE_PREFIX);
  const bareNamespace = messagePrefix.replace(/\.$/, '');
  /** @param {string} name */
  function isReservedNamespace(name) {
    return name === bareNamespace || name.startsWith(messagePrefix);
  }
  const staticDir = `${FRONTEND}/static/${staticDirName}`;
  const routesDir = `${FRONTEND}/src/routes/`;
  const dispatcherDirs = [
    `${routesDir}admin/[[project=uuid]]/(protected)/${routeSegment}/`,
    `${routesDir}api/${routeSegment}/`
  ];

  for (const file of trackedFiles) {
    if (file.startsWith('instance/') && file !== 'instance/README.md')
      findings.push(
        `reservations: instance: ${file} is tracked; upstream adds no file under instance/ but instance/README.md`
      );
    if (RESERVED_EXACT.includes(file))
      findings.push(`reservations: downstream paths: ${file} is tracked; it is a downstream's own file`);
    for (const { pattern, rule } of RESERVED_PATTERNS)
      if (pattern.test(file))
        findings.push(`reservations: downstream paths: ${file} is tracked; ${rule} is a downstream's own name`);
    if (
      file.startsWith(routesDir) &&
      !dispatcherDirs.some((dir) => file.startsWith(dir)) &&
      file.slice(routesDir.length).split('/').includes(routeSegment)
    )
      findings.push(
        `reservations: routes: ${file} lies under a route directory '${routeSegment}' other than the two dispatchers'`
      );
    const message = /^apps\/frontend\/messages\/[^/]+\/([^/]+)\.json$/.exec(file);
    if (message) {
      if (isReservedNamespace(message[1]))
        findings.push(`reservations: messages: ${file} is named for a namespace beginning '${messagePrefix}'`);
      const absolute = path.join(repoRoot, file);
      if (existsSync(absolute)) {
        const keys = Object.keys(JSON.parse(readFileSync(absolute, 'utf8')));
        for (const key of keys.filter(isReservedNamespace))
          findings.push(`reservations: messages: ${file} holds the top-level key '${key}'`);
      }
    }
  }
  if (existsSync(path.join(repoRoot, staticDir)))
    findings.push(
      `reservations: static: ${staticDir} exists; new downstream assets are served from /${staticDirName}/`
    );
  return findings;
}

/**
 * The imports of a downstream's `instance/admin/` files that the contract refuses, each as a finding naming the file
 * and the import.
 * @param {{ repoRoot: string, trackedFiles: ReadonlyArray<string>, constants: Record<string, unknown> }} options
 * @returns {Array<string>}
 */
export function overlayImportFindings({ repoRoot, trackedFiles, constants }) {
  const adminDir = `instance/${constants.ADMIN_EXTENSION_DIR}/`;
  const publicModules = /** @type {{ client: string, server: string }} */ (constants.PUBLIC_MODULES);
  return refusedImports({
    overlayDir: path.join(repoRoot, 'instance'),
    files: trackedFiles
      .filter((file) => file.startsWith(adminDir) && /\.(ts|svelte)$/.test(file))
      .map((file) => path.join(repoRoot, file))
      .filter((file) => existsSync(file)),
    publicModules: Object.values(publicModules),
    frameworkImports: /** @type {ReadonlyArray<string>} */ (constants.ALLOWED_FRAMEWORK_IMPORTS)
  }).map(
    ({ file, specifier }) => `imports: instance/${file} imports '${specifier}', which the contract does not allow`
  );
}

/**
 * The block the contract page carries, as `--print` prints it.
 * @param {ReadonlyArray<string>} lines
 * @returns {string}
 */
export function renderBlock(lines) {
  return [BLOCK_BEGIN, '', '```text', ...lines, '```', '', BLOCK_END].join('\n');
}
