const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { ESLint } = require('eslint');

const eslint = new ESLint({
  cwd: path.resolve(__dirname, '..'),
  overrideConfigFile: path.join(__dirname, 'eslint.config.cjs'),
});

async function messages(filePath, source) {
  const [result] = await eslint.lintText(source, { filePath });
  return result.messages;
}

test('core rejects adapter dependencies and dynamic imports', async () => {
  for (const source of ["require('./cli');\n", "import('node:fs');\n", "module.require('fs');\n"]) {
    const result = await messages('skillgen-core.js', source);
    assert.ok(result.some(m => m.ruleId === 'architecture/boundaries'));
  }
});

test('CLI can depend on the core and approved node modules only', async () => {
  assert.deepEqual(await messages('cli.js', "require('./skillgen-core');\nrequire('fs');\n"), []);
  for (const source of ["require('./web/script');\n", "require('http');\n", "require(process.argv[2]);\n"]) {
    const result = await messages('cli.js', source);
    assert.ok(result.some(m => m.ruleId === 'architecture/boundaries'));
  }
});

test('browser adapter rejects Node imports and formatting violations', async () => {
  const result = await messages('web/script.js', "require('fs');  \n");
  assert.ok(result.some(m => m.ruleId === 'architecture/boundaries'));
  assert.ok(result.some(m => m.ruleId === 'no-trailing-spaces'));
});
