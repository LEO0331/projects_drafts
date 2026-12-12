const { defineConfig } = require('@playwright/test');
const path = require('node:path');

const siteDir = process.env.SKILL_GEN_SITE_DIR;
const servingArtifact = Boolean(siteDir);
const baseURL = 'http://127.0.0.1:4173/' + (servingArtifact ? '' : 'web/');

module.exports = defineConfig({
  testDir: './tests/e2e',
  timeout: 30000,
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list']],
  use: {
    baseURL,
    headless: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  outputDir: 'output/playwright/test-results',
  webServer: {
    command: 'python3 -m http.server 4173 --bind 127.0.0.1',
    cwd: servingArtifact ? path.resolve(siteDir) : __dirname,
    url: baseURL + 'index.html',
    reuseExistingServer: !process.env.CI && !servingArtifact
  }
});
