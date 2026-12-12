const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parse, moduleSpecifiers, dependencyRef, dependencyIssues,
  publicExports, importedMembers, unusedExports, check
} = require('./hygiene.cjs');

test('dependency scanning ignores comments and string lookalikes', () => {
  const source = parse('test.js', "// require('fake')\nconst x = \"require('fake2')\"; require('real'); import('dynamic');");
  assert.deepEqual(moduleSpecifiers(source), ['real', 'dynamic']);
  assert.equal(dependencyRef('test.js', 'node:fs'), null);
  assert.equal(dependencyRef('test.js', './local'), null);
  assert.deepEqual(dependencyRef('tests/unit/example.test.js', '../../tooling/advanced/node_modules/fast-check'), {
    scope: 'tooling/advanced', name: 'fast-check'
  });
  assert.deepEqual(dependencyRef('tooling/example.cjs', '@eslint/js'), { scope: 'tooling', name: '@eslint/js' });
});

test('dependency check rejects unused and undeclared packages by scope', () => {
  const manifests = { '.': { devDependencies: { used: '1', dead: '1' } }, tooling: { devDependencies: { used: '1' } } };
  assert.deepEqual(dependencyIssues(manifests, [{ scope: '.', name: 'used' }, { scope: '.', name: 'missing' }]), [
    'Undeclared dependency: .:missing', 'Unused dependency: .:dead', 'Unused dependency: tooling:used'
  ]);
});

test('named CommonJS exports are matched to actual consumer imports', () => {
  const exported = publicExports(parse('cli.js', 'module.exports = { used, alias: actual, dead };'), 'cli');
  const consumer = parse('test.js', "const { used: renamed } = require('./cli'); const cli = require('./cli'); cli.alias(); // cli.dead()");
  assert.deepEqual(unusedExports(exported, [importedMembers(consumer, 'cli')]), ['dead']);
});

test('UMD factory exports and browser global consumers are checked', () => {
  const exported = publicExports(parse('skillgen-core.js', '(function (factory) { module.exports = factory(); })(function () { return { used, dead }; });'), 'core');
  const used = importedMembers(parse('web/script.js', 'SkillGen.used();'), 'skillgen-core');
  assert.deepEqual(unusedExports(exported, [used]), ['dead']);
  assert.throws(() => publicExports(parse('cli.js', 'module.exports = { ...obj };'), 'cli'), /explicit named exports/);
});

test('maintained repository has no unused public exports or direct dependencies', () => {
  assert.deepEqual(check(), []);
});
