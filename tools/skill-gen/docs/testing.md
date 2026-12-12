# Testing and release gates

Run from the repository root. CI uses Node 22.23.5 (see `tools/skill-gen/.node-version`), bundled npm 10.9.9 (see `.npm-version` in that directory), Python 3.11.18 for the local server, Ubuntu 24.04 and the Chromium revision supplied by the locked Playwright dependency. Use the same versions locally where possible. Install dependencies with the lockfile, not `npm install`.

## Local verification

```bash
npm ci --prefix tools/skill-gen --ignore-scripts
npm ci --prefix tools/skill-gen/tooling --ignore-scripts
npm run check:static --prefix tools/skill-gen
npm test --prefix tools/skill-gen
npm run test:coverage --prefix tools/skill-gen
bash tools/skill-gen/tests/run-all.sh
node tools/skill-gen/scripts/build-pages.cjs
(cd tools/skill-gen && ./node_modules/.bin/playwright install chromium)
SKILL_GEN_SITE_DIR="$PWD/_site" npm run test:e2e --prefix tools/skill-gen
```

On Linux CI, Playwright uses `install --with-deps chromium`. For source-only browser iteration, omit `SKILL_GEN_SITE_DIR`. The six curated fixture links are relative and tracked; if a checkout does not preserve symlinks, use `bash tools/skill-gen/tests/setup-mini-features.sh` in a symlink-capable environment.

The coverage command runs all unit tests and enforces at least 85% lines, functions and branches in `skillgen-core.js`. Smoke and batch exercise real examples; their generated outputs are not committed. Browser failures retain traces and screenshots in `tools/skill-gen/output/playwright/test-results`.

## CI and deployment

- Workflow: `.github/workflows/deploy-skill-gen-pages.yml`.
- Required-check candidate: **skill-gen-quality**. It runs on every pull request (no path filters), every push to main, and manual dispatches. This deliberately includes unrelated changes because historical demos are part of the corpus.
- Only main pushes or manual dispatches on main can upload a Pages artifact or deploy. The deploy job depends on the successful quality job and uses the same artifact tested by Playwright. No deployment credentials are available to the PR quality job.
- Lighthouse remains a separate reporting workflow, not a functional test or score gate. It uses the same build script, then applies its existing report-only styling overrides.
- The lockfile and exact Node/npm versions are pinned. Hosted runner images and OS packages are not fully hermetic.

### Enable required PR checks (repository administrator)

After the new check has run successfully, go to Settings > Branches (or Rules > Rulesets) and configure a rule targeting `main`. Require a pull request before merging, require status checks to pass, select **skill-gen-quality** from GitHub Actions, and require branches to be up to date before merging. Do not add the skipped-on-PR deployment job as a required check. Ensure bypass permissions do not undermine the intended policy. This is a repository setting, not enabled merely by merging the workflow.

## Sample regeneration

```bash
node tools/skill-gen/cli.js --dir tools/skill-gen/samples/sticky-notes --out /tmp/sticky-notes.SKILL.md
```

The committed sample is a reference artifact; exact golden comparison is deferred to the advanced testing PR. Do not automatically rewrite the sample in CI.

## Static analysis and module boundaries

`npm run check:static --prefix tools/skill-gen` runs strict TypeScript checkJs, ESLint (including formatting rules), and tests of the architecture rules. Development-only tools have an isolated lockfile under `tooling/`; they are not included in Pages or needed for normal CLI execution. Use `npm run lint:fix --prefix tools/skill-gen` for safe automatic fixes.

The public generator input/result types live in `types/contracts.d.ts`. The core accepts omitted fields for compatibility, defaults an omitted mode to preserve, and rejects explicit unsupported modes or non-string fields at runtime before parsing. TypeScript checks the core, CLI and browser adapter and compile-time negative examples. The shared normalized input has required fields and a closed mode union. The core's CommonJS and browser exports share the same API type.

Dependency policy:

- Core: no runtime imports and no direct browser/Node I/O globals. Only the shared global export is used in the browser.
- CLI: may import the shared core and Node fs/path only.
- Browser: may use DOM APIs and the shared SkillGen API; no Node imports or direct network APIs.
- Build scripts: may use Node fs/path only.

The ESLint AST checks enforce direct imports, require calls and dynamic import restrictions; this is not a security sandbox or a proof against indirect dependency access. Formatting checks cover quotes, semicolons, tabs, trailing whitespace and blank lines in maintained runtime JavaScript. Historical demos, test fixtures and parser behavior are not refactored by this PR.
