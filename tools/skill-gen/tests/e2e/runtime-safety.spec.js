const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function upload(name, text) {
  return { name, mimeType: 'text/plain', buffer: Buffer.from(text) };
}

function feature(label) {
  return [
    upload('index.html', '<title>' + label + '</title><main></main>'),
    upload('style.css', 'main { color: red; }'),
    upload('script.js', 'const x = 1;')
  ];
}

async function state(page, kind) {
  await expect(page.locator('#statusText')).toHaveAttribute('data-state', kind);
}

async function noOutput(page) {
  await expect(page.locator('#output')).toHaveValue('');
  await expect(page.locator('#copyBtn')).toBeDisabled();
  await expect(page.locator('#downloadBtn')).toBeDisabled();
}

async function select(page, files) {
  await page.locator('#fileInput').setInputFiles(files);
}

// Explicitly controlled promises make the race reproducible without timing sleeps.
async function controlReads(page) {
  await page.addInitScript(() => {
    window.pendingReads = [];
    File.prototype.text = function () {
      return new Promise((resolve, reject) => {
        window.pendingReads.push({ name: this.name, resolve, reject });
      });
    };
  });
}

async function settle(page, index, text, reject = false) {
  await page.evaluate(async ({ index, text, reject }) => {
    const read = window.pendingReads[index];
    if (reject) read.reject(new Error(text));
    else read.resolve(text);
    // Let promise continuations and DOM updates drain before asserting.
    await new Promise(resolve => setTimeout(resolve, 0));
  }, { index, text, reject });
}

test.describe('skill-gen runtime safety', () => {
  test('partial uploads replace the previous feature and can be completed manually', async ({ page }) => {
    await page.goto('index.html');
    await state(page, 'empty');
    await select(page, feature('Old'));
    await state(page, 'ready');
    await page.locator('#generateBtn').click();
    await state(page, 'generated');
    await select(page, [upload('index.html', '<title>New</title>')]);
    await expect(page.locator('#indexHtml')).toHaveValue('<title>New</title>');
    await expect(page.locator('#styleCss')).toHaveValue('');
    await expect(page.locator('#scriptJs')).toHaveValue('');
    await state(page, 'empty');
    await noOutput(page);
    await page.locator('#styleCss').fill('main {}');
    await page.locator('#scriptJs').fill('const next = 1;');
    await state(page, 'ready');
    await page.locator('#generateBtn').click();
    await state(page, 'generated');
    await expect(page.locator('#output')).toHaveValue(/Base title: .New/);
  });

  test('a later upload wins even when an earlier read finishes or fails later', async ({ page }) => {
    await controlReads(page);
    await page.goto('index.html');
    await select(page, feature('Old'));
    await state(page, 'loading');
    await expect(page.locator('#generateBtn')).toBeDisabled();
    await noOutput(page);
    await page.waitForFunction(() => window.pendingReads.length === 3);
    await select(page, feature('New'));
    await page.waitForFunction(() => window.pendingReads.length === 6);
    await settle(page, 3, '<title>New</title>');
    await settle(page, 4, 'main {}');
    // No partial commit until every file is read.
    await expect(page.locator('#indexHtml')).toHaveValue('');
    await settle(page, 5, 'const next = 1;');
    await state(page, 'ready');
    await page.locator('#generateBtn').click();
    await state(page, 'generated');
    await settle(page, 0, '<title>Old</title>');
    await settle(page, 1, 'old CSS');
    await settle(page, 2, 'old read failed', true);
    await state(page, 'generated');
    await expect(page.locator('#indexHtml')).toHaveValue('<title>New</title>');
    await expect(page.locator('#output')).toHaveValue(/Base title: .New/);
  });

  test('manual edits invalidate pending uploads and preserve the edited draft', async ({ page }) => {
    await controlReads(page);
    await page.goto('index.html');
    await select(page, feature('Old'));
    await page.waitForFunction(() => window.pendingReads.length === 3);
    await page.locator('#indexHtml').fill('<title>Manual</title>');
    await page.locator('#styleCss').fill('main {}');
    await page.locator('#scriptJs').fill('const manual = 1;');
    await state(page, 'ready');
    await settle(page, 0, '<title>Old</title>');
    await settle(page, 1, 'old CSS');
    await settle(page, 2, 'old JS');
    await expect(page.locator('#indexHtml')).toHaveValue('<title>Manual</title>');
    await page.locator('#generateBtn').click();
    await expect(page.locator('#output')).toHaveValue(/Base title: .Manual/);
  });

  test('read failures are atomic and recover on the next selection', async ({ page }) => {
    await controlReads(page);
    await page.goto('index.html');
    await select(page, feature('Fail'));
    await page.waitForFunction(() => window.pendingReads.length === 3);
    await settle(page, 0, '<title>Fail</title>');
    await settle(page, 1, 'read error', true);
    await settle(page, 2, 'const fail = 1;');
    await state(page, 'error');
    await expect(page.locator('#statusText')).toContainText('read error');
    for (const id of ['#indexHtml', '#styleCss', '#scriptJs']) await expect(page.locator(id)).toHaveValue('');
    await noOutput(page);
    await select(page, feature('Recover'));
    await page.waitForFunction(() => window.pendingReads.length === 6);
    await settle(page, 3, '<title>Recover</title>');
    await settle(page, 4, 'main {}');
    await settle(page, 5, 'const ok = 1;');
    await state(page, 'ready');
  });

  test('rejects duplicate filenames case-insensitively and unrelated selections', async ({ page }) => {
    await page.goto('index.html');
    await select(page, [...feature('One'), upload('INDEX.HTML', '<title>Two</title>')]);
    await state(page, 'error');
    await expect(page.locator('#statusText')).toContainText('Duplicate source filename');
    await noOutput(page);
    await select(page, [upload('notes.txt', 'not a source')]);
    await state(page, 'error');
    await expect(page.locator('#statusText')).toContainText('No expected source files');
  });

  test('rejects folder inputs that combine files from different directories', async ({ page }) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'skillgen-folder-'));
    try {
      fs.mkdirSync(path.join(root, 'a'));
      fs.mkdirSync(path.join(root, 'b'));
      fs.writeFileSync(path.join(root, 'a', 'index.html'), '<title>Mixed</title>');
      fs.writeFileSync(path.join(root, 'b', 'style.css'), 'main {}');
      fs.writeFileSync(path.join(root, 'b', 'script.js'), 'const x = 1;');
      await page.goto('index.html');
      await page.locator('#folderInput').setInputFiles(root);
      await state(page, 'error');
      await expect(page.locator('#statusText')).toContainText('one directory');
      await noOutput(page);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test('oversized uploads are rejected before reading and after decoding', async ({ page }) => {
    await page.goto('index.html');
    await page.evaluate(() => {
      window.readCount = 0;
      const original = File.prototype.text;
      File.prototype.text = function () {
        window.readCount += 1;
        return original.call(this);
      };
    });
    await select(page, [upload('index.html', 'a'.repeat(4000004))]);
    await state(page, 'error');
    await expect(page.locator('#statusText')).toContainText('1,000,000-character limit');
    expect(await page.evaluate(() => window.readCount)).toBe(0);
    await select(page, [upload('index.html', 'a'.repeat(1000001))]);
    await state(page, 'error');
    expect(await page.evaluate(() => window.readCount)).toBe(1);
    await noOutput(page);
    await select(page, [upload('index.html', '界'.repeat(1000000))]);
    await state(page, 'empty');
    expect(await page.locator('#indexHtml').evaluate(el => el.value.length)).toBe(1000000);
  });

  test('oversized pasted content and generator errors fail cleanly, then recover', async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('index.html');
    await select(page, feature('Valid'));
    await state(page, 'ready');
    await page.locator('#generateBtn').click();
    await state(page, 'generated');
    await page.locator('#indexHtml').evaluate(el => {
      el.value = ' '.repeat(1000001) + '<main></main>';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.locator('#generateBtn').click();
    await state(page, 'error');
    await expect(page.locator('#statusText')).toContainText('1,000,000-character limit');
    await noOutput(page);
    await page.locator('#indexHtml').fill('<title>Recover</title>');
    await page.evaluate(() => {
      window.originalGenerate = SkillGen.generateSkillMarkdown;
      SkillGen.generateSkillMarkdown = () => { throw new Error('test generator failure'); };
    });
    await page.locator('#generateBtn').click();
    await state(page, 'error');
    await expect(page.locator('#statusText')).toContainText('test generator failure');
    await noOutput(page);
    await page.evaluate(() => { SkillGen.generateSkillMarkdown = window.originalGenerate; });
    await page.locator('#generateBtn').click();
    await state(page, 'generated');
    expect(errors).toEqual([]);
  });

  test('CLI hints only interpolate a conservative shell-safe path subset', async ({ page }) => {
    await page.goto('index.html');
    const input = page.locator('#folderPath');
    const hint = page.locator('#cliHint');
    await input.fill('/tmp/My Feature');
    await expect(hint).toHaveText('node tools/skill-gen/cli.js --dir "/tmp/My Feature" --out SKILL.md');
    await input.fill('C:\\Users\\Leo\\My Feature');
    await expect(hint).toContainText('--dir "C:/Users/Leo/My Feature"');
    await input.fill('--example');
    await expect(hint).toContainText('--dir "./--example"');
    for (const unsafe of ['a"b', "a'b", 'a&b', '$(example)', 'a; b', 'a%PATH%', 'a!b', 'a|b', 'a\`b', 'a\\b']) {
      await input.fill(unsafe);
      await expect(hint).toContainText('No command generated');
      await expect(hint).not.toContainText('--dir');
    }
  });

  test('a stale clipboard completion cannot overwrite the current UI status', async ({ page }) => {
    await page.goto('index.html');
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText(text) {
            window.copiedText = text;
            return new Promise(resolve => { window.finishCopy = resolve; });
          }
        }
      });
    });
    await select(page, feature('Clipboard'));
    await state(page, 'ready');
    await page.locator('#generateBtn').click();
    await page.locator('#copyBtn').click();
    await expect.poll(() => page.evaluate(() => window.copiedText)).toContain('Clipboard');
    await page.locator('#indexHtml').fill('');
    await state(page, 'empty');
    await page.evaluate(async () => {
      window.finishCopy();
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    await state(page, 'empty');
    await expect(page.locator('#statusText')).toContainText('Provide all 3 files');
    await noOutput(page);
  });
});
