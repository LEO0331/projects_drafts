# Testing and release gates

Run from the repository root. CI uses Node 22.23.5 (see `tools/skill-gen/.node-version`), bundled npm 10.9.9 (see `.npm-version` in that directory), Python 3.11.18 for the local server, Ubuntu 24.04 and the Chromium revision supplied by the locked Playwright dependency. Use the same versions locally where possible. Install dependencies with the lockfile, not `npm install`.

## Local verification

```bash
npm ci --prefix tools/skill-gen --ignore-scripts
npm ci --prefix tools/skill-gen/tooling --ignore-scripts
npm ci --prefix tools/skill-gen/tooling/advanced --ignore-scripts
npm run check:static --prefix tools/skill-gen
npm test --prefix tools/skill-gen
npm run test:coverage --prefix tools/skill-gen
npm run test:mutation --prefix tools/skill-gen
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

The committed sample and docs/skills.md are reviewed golden artifacts. Unit tests compare the complete output byte-for-byte. Do not automatically rewrite either in CI; review and commit intentional changes together.

## Static analysis and module boundaries

`npm run check:static --prefix tools/skill-gen` runs strict TypeScript checkJs, ESLint (including formatting rules), tests of the architecture rules, and the AST-based repository hygiene gate. Development-only tools have an isolated lockfile under `tooling/`; they are not included in Pages or needed for normal CLI execution. Use `npm run lint:fix --prefix tools/skill-gen` for safe automatic fixes.

The public generator input/result types live in `types/contracts.d.ts`. The core accepts omitted fields for compatibility, defaults an omitted mode to preserve, and rejects explicit unsupported modes or non-string fields at runtime before parsing. TypeScript checks the core, CLI and browser adapter and compile-time negative examples. The shared normalized input has required fields and a closed mode union. The core's CommonJS and browser exports share the same API type.

Dependency policy:

- Core: no runtime imports and no direct browser/Node I/O globals. Only the shared global export is used in the browser.
- CLI: may import the shared core and Node fs/path only.
- Browser: may use DOM APIs and the shared SkillGen API; no Node imports or direct network APIs.
- Build scripts: may use Node fs/path only.

The ESLint AST checks enforce direct imports, require calls and dynamic import restrictions; this is not a security sandbox or a proof against indirect dependency access. Formatting checks cover quotes, semicolons, tabs, trailing whitespace and blank lines in maintained runtime JavaScript. Historical demos, test fixtures and parser behavior are not refactored by this PR.

## Runtime input and UI safety

- A nonempty file selection replaces all three source fields. Missing files remain empty and may be completed manually; cancelling the picker leaves the current draft unchanged.
- File selection rejects duplicate required names (case-insensitively), mixed folder paths when the browser provides relative paths, and selections with no expected files. Plain multi-file uploads cannot establish file provenance.
- File reads are bounded before decoding and checked against the shared 1,000,000 UTF-16 code-unit limit after decoding. Pasted content is checked before trimming. CLI reads use a bounded byte buffer, reject non-regular files and recheck the decoded length. A UTF-8 byte ceiling of four times the character limit plus three bytes permits multibyte input.
- The UI uses revision-tagged empty, ready, loading, generating, generated and error states. File batches commit atomically; newer selections and manual edits invalidate earlier asynchronous operations. Generation is disabled while loading. Copy and download only consume the current generated revision. Late clipboard completion cannot update another revision's status.
- Generation/read failures report a controlled error and do not retain stale output. The CLI rejects mixed folder/explicit-file modes and reports invalid flags without a stack trace.
- CLI hints use a conservative shell-safe path subset rather than interpolating shell metacharacters. Explicit Windows drive and UNC paths use forward slashes; unsupported path characters require manually constructing the command. Paths beginning with a hyphen receive a relative prefix.

The browser runtime safety suite uses controlled asynchronous reads and clipboard promises to reproduce race conditions without relying on arbitrary delays. It also covers partial uploads, duplicate and mixed folders, read failures, size limits, recovery and CLI hint construction. It runs against the deployed artifact via the existing E2E gate.

## Advanced verification

- Lexical extraction recognizes HTML attributes (quoted/unquoted), comments and raw-text elements, actual stylesheet links; CSS block preludes, nested groups, quoted values, comments, imports and keyframes; JS literal DOM calls, including getElementById, while ignoring common comment/string/regex lookalikes.
- This remains a lightweight, dependency-free lexical extractor, not a standards-compliant HTML/CSS/JavaScript parser. Entity decoding, complex CSS nesting/custom-property blocks, template interpolation, full regex-vs-division grammar, dynamic selectors, scope resolution and arbitrary JavaScript escapes are outside its guarantees. Extraction never evaluates input source.
- Golden tests compare the complete sticky-notes Markdown and run the actual CLI in folder and explicit-file modes. Playwright compares the actual CLI with the deployed browser artifact in both modes.
- fast-check runs three seeded properties (150 cases each): determinism and structural invariants for bounded arbitrary text, redaction of supported URL credential forms, and deduplication. Failing cases include a seed and shrink path for reproduction.
- Stryker command-runner mutates selected validation and redaction guard expressions, with a blocking 80% mutation score (not a repository-wide score). The command runs the core and extraction regression suites in isolated sandboxes. Update the explicit mutation line ranges when these guard expressions move. This check is separate from the unchanged 85% line/function/branch coverage gate.
- Advanced testing tools are development-only, isolated in tooling/advanced with pinned lockfile entries, and are not shipped in Pages.

## Repository hygiene

`npm run check:hygiene --prefix tools/skill-gen` runs regression tests of the hygiene checker plus a live check of the maintained application. It is included in `check:static` and therefore blocks `skill-gen-quality` on failures. The existing locked TypeScript compiler API inspects syntax rather than searching comments or strings.

- TypeScript rejects unused local declarations and parameters in checked sources; ESLint continues to enforce unused-variable rules.
- The checker detects unused named exports from the explicit CommonJS CLI and UMD core API objects via static named imports, destructured requires, namespace accesses and the browser SkillGen global.
- It checks unused and undeclared direct dependencies separately for the application, static tooling and advanced-testing manifests. CLI-only tools and ambient Node types are accounted for through script/workflow/type configuration references.
- Tests, maintained scripts and tooling count as consumers; samples, generated output, historical root projects and installed dependencies are excluded. This is a scoped heuristic, not a whole-program proof. Computed exports, dynamic loading, aliasing, runtime reflection, transitive dependency security and unused CSS/HTML are not exhaustively analyzed.

The root [AGENTS.md](../../../AGENTS.md) and [README.md](../../../README.md) define the maintenance boundary. The educational Jest suite in testing/ is separate from the skill-gen quality gate. Its deliberately failing examples are opt-in; normal tests use a local mock.
