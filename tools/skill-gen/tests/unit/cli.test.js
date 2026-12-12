const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('node:fs');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { MAX_INPUT_LENGTH } = require('../../skillgen-core');
const { parseArgs, resolveInputs } = require('../../cli');

test('parseArgs captures expected flags', () => {
  const args = parseArgs([
    'node',
    'cli.js',
    '--dir',
    'FeatureA',
    '--mode',
    'modernize',
    '--print'
  ]);

  assert.equal(args.dir, 'FeatureA');
  assert.equal(args.mode, 'modernize');
  assert.equal(args.print, true);
});

test('parseArgs rejects missing option values and unknown flags', () => {
  assert.throws(
    () => parseArgs(['node', 'cli.js', '--dir']),
    /Missing value for --dir/
  );

  assert.throws(
    () => parseArgs(['node', 'cli.js', '--bogus']),
    /Unknown argument: --bogus/
  );
});

test('resolveInputs rejects invalid mode before reading files', () => {
  assert.throws(
    () => resolveInputs({
      dir: path.resolve(__dirname, '../../samples/sticky-notes'),
      mode: 'legacy'
    }),
    /Invalid --mode "legacy"/
  );
});

test('rejects ambiguous input modes before reading files', () => {
  assert.throws(() => resolveInputs({ mode: 'preserve', dir: 'missing', index: 'missing.html' }), /Do not combine/);
});

test('bounds CLI file reads and preserves valid multibyte input', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-gen-input-'));
  try {
    const html = path.join(dir, 'index.html');
    fs.writeFileSync(path.join(dir, 'style.css'), 'body {}');
    fs.writeFileSync(path.join(dir, 'script.js'), 'const x = 1;');
    fs.writeFileSync(html, '界'.repeat(MAX_INPUT_LENGTH));
    assert.equal(resolveInputs({ mode: 'preserve', dir }).indexHtml.length, MAX_INPUT_LENGTH);
    fs.writeFileSync(html, 'a'.repeat(MAX_INPUT_LENGTH + 1));
    assert.throws(() => resolveInputs({ mode: 'preserve', dir }), /Input too large/);
    fs.truncateSync(html, MAX_INPUT_LENGTH * 4 + 4);
    assert.throws(() => resolveInputs({ mode: 'preserve', dir }), /Input too large/);
    fs.rmSync(html);
    fs.mkdirSync(html);
    assert.throws(() => resolveInputs({ mode: 'preserve', dir }), /regular input file/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI reports invalid flags without a stack trace or output file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-gen-cli-'));
  try {
    const cli = path.resolve(__dirname, '../../cli.js');
    const result = spawnSync(process.execPath, [cli, '--bogus'], { cwd: dir, encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Error: Unknown argument/);
    assert.doesNotMatch(result.stderr, /\n\s+at /);
    assert.equal(fs.existsSync(path.join(dir, 'SKILL.md')), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
