const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { generateSkillMarkdown } = require('../../skillgen-core');

const root = path.resolve(__dirname, '../..');
const sample = path.join(root, 'samples/sticky-notes');
const read = name => fs.readFileSync(path.join(sample, name), 'utf8');

test('sticky-notes generated Markdown exactly matches the reviewed golden file', () => {
  const result = generateSkillMarkdown({
    sourceName: 'sticky-notes', mode: 'preserve',
    indexHtml: read('index.html'), styleCss: read('style.css'), scriptJs: read('script.js')
  });
  assert.equal(result.markdown, read('skills.md'));
  assert.equal(result.markdown, fs.readFileSync(path.join(root, 'docs/skills.md'), 'utf8'));
});

test('actual CLI and shared core agree in folder and explicit-file modes', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-gen-golden-'));
  try {
    for (const mode of ['preserve', 'modernize']) {
      const expected = generateSkillMarkdown({
        sourceName: 'sticky-notes', mode,
        indexHtml: read('index.html'), styleCss: read('style.css'), scriptJs: read('script.js')
      }).markdown;
      for (const args of [['--dir', sample], ['--index', path.join(sample, 'index.html'), '--style', path.join(sample, 'style.css'), '--script', path.join(sample, 'script.js')]]) {
        const output = path.join(temp, 'SKILL.md');
        const child = spawnSync(process.execPath, [path.join(root, 'cli.js'), ...args, '--mode', mode, '--out', output], { encoding: 'utf8' });
        assert.equal(child.status, 0, child.stderr);
        assert.equal(fs.readFileSync(output, 'utf8'), expected);
      }
    }
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
