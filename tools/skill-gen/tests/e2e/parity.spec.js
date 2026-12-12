const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '../..');
const sample = path.join(root, 'samples/sticky-notes');

for (const mode of ['preserve', 'modernize']) {
  test('CLI and deployed browser produce identical Markdown in ' + mode + ' mode', async ({ page }) => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-gen-parity-'));
    try {
      const output = path.join(temp, 'SKILL.md');
      const child = spawnSync(process.execPath, [path.join(root, 'cli.js'), '--dir', sample, '--mode', mode, '--out', output], { encoding: 'utf8' });
      expect(child.status, child.stderr).toBe(0);
      await page.goto('index.html');
      await page.locator('#featureName').fill('sticky-notes');
      await page.locator('#mode').selectOption(mode);
      for (const [id, filename] of [['indexHtml', 'index.html'], ['styleCss', 'style.css'], ['scriptJs', 'script.js']]) {
        await page.locator('#' + id).fill(fs.readFileSync(path.join(sample, filename), 'utf8'));
      }
      await page.locator('#generateBtn').click();
      await expect(page.locator('#statusText')).toHaveAttribute('data-state', 'generated');
      await expect(page.locator('#output')).toHaveValue(fs.readFileSync(output, 'utf8'));
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  });
}
