const fs = require('node:fs');
const path = require('node:path');
const { isBuiltin } = require('node:module');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');
const SCOPES = ['.', 'tooling', 'tooling/advanced'];
const SKIP = new Set(['node_modules', 'samples', 'docs', 'output', 'reports', 'playwright-report', '.stryker-tmp', '.github', '.git']);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return SKIP.has(entry.name) ? [] : walk(file);
    return entry.isFile() && /\.(?:c?js|mjs|ts)$/.test(entry.name) && !entry.name.endsWith('.d.ts') ? [file] : [];
  });
}

function parse(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  if (source.parseDiagnostics.length) throw new Error('Cannot inspect ' + file + ': ' + source.parseDiagnostics[0].messageText);
  return source;
}

function visit(node, fn) {
  fn(node);
  ts.forEachChild(node, child => visit(child, fn));
}

function staticRequire(node) {
  return ts.isCallExpression(node) && ts.isIdentifier(node.expression) &&
    node.expression.text === 'require' && node.arguments.length === 1 &&
    ts.isStringLiteralLike(node.arguments[0]) ? node.arguments[0].text : null;
}

function moduleSpecifiers(source) {
  const result = [];
  visit(source, node => {
    const required = staticRequire(node);
    if (required) result.push(required);
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
        node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) result.push(node.moduleSpecifier.text);
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword &&
        node.arguments.length === 1 && ts.isStringLiteralLike(node.arguments[0])) result.push(node.arguments[0].text);
  });
  return result;
}

function packageName(specifier) {
  return specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0];
}

function scopeFor(file) {
  return SCOPES.slice().reverse().find(scope => scope === '.' || file.startsWith(scope + '/')) || '.';
}

// Paths are repo-relative POSIX paths, regardless of the local OS.
function dependencyRef(file, specifier) {
  if (isBuiltin(specifier)) return null;
  if (specifier.startsWith('.')) {
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier));
    const match = /^(.*\/)?node_modules\/(.+)$/.exec(resolved);
    if (!match) return null;
    const scope = (match[1] || '').replace(/\/$/, '') || '.';
    return { scope, name: packageName(match[2]) };
  }
  if (specifier.startsWith('/') || specifier.startsWith('#')) return null;
  return { scope: scopeFor(file), name: packageName(specifier) };
}

function dependencyIssues(manifests, references) {
  const issues = [];
  const declared = new Map();
  for (const [scope, manifest] of Object.entries(manifests)) {
    declared.set(scope, new Set(Object.keys({ ...manifest.dependencies, ...manifest.devDependencies, ...manifest.optionalDependencies })));
  }
  const used = new Set();
  for (const { scope, name } of references) {
    const key = scope + ':' + name;
    used.add(key);
    if (!declared.get(scope)?.has(name)) issues.push('Undeclared dependency: ' + key);
  }
  for (const [scope, names] of declared) {
    for (const name of names) {
      if (!used.has(scope + ':' + name)) issues.push('Unused dependency: ' + scope + ':' + name);
    }
  }
  return [...new Set(issues)].sort();
}

function propertyName(node) {
  return node && (ts.isIdentifier(node) || ts.isStringLiteralLike(node)) ? node.text : null;
}

function exportNames(object) {
  return object.properties.map(prop => {
    const name = propertyName(prop.name);
    if (!name) throw new Error('Unsupported computed/spread public export; use explicit named exports');
    return name;
  });
}

// The core exposes one UMD factory-return object and the CLI exposes one
// CommonJS object. Fail closed if these public export shapes change.
function publicExports(source, kind) {
  const candidates = [];
  visit(source, node => {
    if (kind === 'cli' && ts.isBinaryExpression(node) &&
        node.operatorToken.kind === ts.SyntaxKind.EqualsToken && node.left.getText(source) === 'module.exports') {
      if (!ts.isObjectLiteralExpression(node.right)) throw new Error('CLI exports must be an object literal');
      candidates.push(node.right);
    }
    if (kind === 'core' && ts.isCallExpression(node) && ts.isParenthesizedExpression(node.expression) &&
        ts.isFunctionExpression(node.expression.expression) && node.arguments.length === 1 && ts.isFunctionExpression(node.arguments[0])) {
      const statements = node.arguments[0].body.statements;
      const result = statements[statements.length - 1];
      if (result && ts.isReturnStatement(result) && result.expression && ts.isObjectLiteralExpression(result.expression)) {
        candidates.push(result.expression);
      }
    }
  });
  if (candidates.length !== 1) throw new Error('Expected one explicit ' + kind + ' export object');
  return exportNames(candidates[0]);
}

function importedMembers(source, moduleName) {
  const used = new Set();
  const namespaces = new Set();
  const matches = spec => spec && path.posix.basename(spec).replace(/\.js$/, '') === moduleName;
  visit(source, node => {
    if (ts.isVariableDeclaration(node) && node.initializer && matches(staticRequire(node.initializer))) {
      if (ts.isObjectBindingPattern(node.name)) {
        for (const element of node.name.elements) {
          const name = propertyName(element.propertyName || element.name);
          if (name && !element.dotDotDotToken) used.add(name);
        }
      } else if (ts.isIdentifier(node.name)) {
        namespaces.add(node.name.text);
      }
    }
    if (ts.isImportDeclaration(node) && ts.isStringLiteralLike(node.moduleSpecifier) && matches(node.moduleSpecifier.text)) {
      const bindings = node.importClause?.namedBindings;
      if (bindings && ts.isNamedImports(bindings)) {
        for (const element of bindings.elements) {
          if (!node.importClause.isTypeOnly && !element.isTypeOnly) used.add((element.propertyName || element.name).text);
        }
      } else if (bindings && ts.isNamespaceImport(bindings)) namespaces.add(bindings.name.text);
    }
  });
  if (moduleName === 'skillgen-core' && source.fileName === 'web/script.js') namespaces.add('SkillGen');
  visit(source, node => {
    if (ts.isPropertyAccessExpression(node) &&
        ((ts.isIdentifier(node.expression) && namespaces.has(node.expression.text)) ||
         matches(staticRequire(node.expression)))) used.add(node.name.text);
    if (ts.isElementAccessExpression(node) && ts.isIdentifier(node.expression) &&
        namespaces.has(node.expression.text) && ts.isStringLiteralLike(node.argumentExpression)) used.add(node.argumentExpression.text);
  });
  return used;
}

function unusedExports(exports, consumers) {
  const used = new Set(consumers.flatMap(values => [...values]));
  return exports.filter(name => !used.has(name));
}

function check() {
  const sources = new Map(walk(ROOT).map(file => {
    const name = path.relative(ROOT, file).split(path.sep).join('/');
    return [name, parse(name, fs.readFileSync(file, 'utf8'))];
  }));
  const readJson = file => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
  const manifests = Object.fromEntries(SCOPES.map(scope => [scope, readJson(scope + '/package.json')]));
  const refs = [];
  for (const [file, source] of sources) {
    for (const specifier of moduleSpecifiers(source)) {
      const ref = dependencyRef(file, specifier);
      if (ref) refs.push(ref);
    }
  }

  // Tool invocations and ambient types are not represented by JS imports.
  // Credit only the specific executable/type configuration that actually uses them.
  const scripts = Object.values(manifests['.'].scripts || {}).join('\n');
  const workflow = fs.readFileSync(path.join(ROOT, '../../.github/workflows/lighthouse-pages.yml'), 'utf8');
  const tsconfig = readJson('tsconfig.json');
  if (/\bplaywright test\b/.test(scripts)) refs.push({ scope: '.', name: '@playwright/test' });
  if (workflow.includes('tools/skill-gen/node_modules/.bin/lhci ')) refs.push({ scope: '.', name: '@lhci/cli' });
  if (scripts.includes('tooling/node_modules/typescript/bin/tsc')) refs.push({ scope: 'tooling', name: 'typescript' });
  if (scripts.includes('tooling/node_modules/eslint/bin/eslint.js')) refs.push({ scope: 'tooling', name: 'eslint' });
  if (scripts.includes('tooling/advanced/node_modules/@stryker-mutator/core/bin/stryker.js')) refs.push({ scope: 'tooling/advanced', name: '@stryker-mutator/core' });
  if (tsconfig.compilerOptions.types.includes('node') && tsconfig.compilerOptions.typeRoots.includes('./tooling/node_modules/@types')) {
    refs.push({ scope: 'tooling', name: '@types/node' });
  }

  const issues = dependencyIssues(manifests, refs);
  for (const [kind, file, moduleName] of [['core', 'skillgen-core.js', 'skillgen-core'], ['cli', 'cli.js', 'cli']]) {
    const exported = publicExports(sources.get(file), kind);
    const used = [...sources.entries()].filter(([name]) => name !== file).map(([, source]) => importedMembers(source, moduleName));
    for (const name of unusedExports(exported, used)) issues.push('Unused public export: ' + file + ':' + name);
  }
  return issues;
}

if (require.main === module) {
  const issues = check();
  if (issues.length) {
    for (const issue of issues) console.error(issue);
    process.exitCode = 1;
  } else {
    console.log('Repository hygiene: all maintained public exports and direct dependencies accounted for');
  }
}

module.exports = { parse, moduleSpecifiers, dependencyRef, dependencyIssues, publicExports, importedMembers, unusedExports, check };
