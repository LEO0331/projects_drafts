const js = require('@eslint/js');
const boundaries = require('./boundaries.cjs');

const runtimeFiles = ['skillgen-core.js', 'cli.js', 'web/script.js', 'scripts/*.cjs'];
const architecture = { rules: { boundaries } };
const nodeGlobals = { console: 'readonly', process: 'readonly', __dirname: 'readonly' };

module.exports = [
  {
    files: runtimeFiles,
    languageOptions: { ecmaVersion: 2022, sourceType: 'commonjs' },
    plugins: { architecture },
    rules: {
      ...js.configs.recommended.rules,
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-eval': 'error',
      'no-new-func': 'error',
      'no-implied-eval': 'error',
      // Existing regex escapes and control-character matching are intentional.
      'no-useless-escape': 'off',
      'no-control-regex': 'off',
      // Enforce the existing formatting style without rewriting the historical corpus.
      'no-trailing-spaces': 'error',
      'no-tabs': 'error',
      'eol-last': ['error', 'always'],
      'semi': ['error', 'always'],
      'quotes': ['error', 'single', { avoidEscape: true, allowTemplateLiterals: true }],
      'no-multiple-empty-lines': ['error', { max: 1, maxEOF: 0 }],
    },
  },
  {
    files: ['skillgen-core.js'],
    languageOptions: {
      globals: { URLSearchParams: 'readonly' },
    },
    rules: {
      'architecture/boundaries': ['error', []],
      'no-restricted-globals': ['error', 'require', 'process', 'document', 'window', 'fetch', 'XMLHttpRequest', 'localStorage', 'sessionStorage'],
    },
  },
  {
    files: ['web/script.js'],
    languageOptions: {
      sourceType: 'script',
      globals: {
        document: 'readonly', window: 'readonly', navigator: 'readonly',
        alert: 'readonly', FileReader: 'readonly', Blob: 'readonly', URL: 'readonly',
        HTMLElement: 'readonly', HTMLInputElement: 'readonly',
        HTMLSelectElement: 'readonly', HTMLTextAreaElement: 'readonly',
        HTMLButtonElement: 'readonly', SkillGen: 'readonly',
      },
    },
    rules: {
      'architecture/boundaries': ['error', []],
      'no-restricted-globals': ['error', 'require', 'module', 'process', 'fetch', 'XMLHttpRequest'],
    },
  },
  {
    files: ['cli.js'],
    languageOptions: { globals: { ...nodeGlobals, Buffer: 'readonly' } },
    rules: {
      'architecture/boundaries': ['error', ['fs', 'path', 'node:fs', 'node:path', './skillgen-core']],
    },
  },
  {
    files: ['scripts/*.cjs'],
    languageOptions: { globals: nodeGlobals },
    rules: {
      'architecture/boundaries': ['error', ['fs', 'path', 'node:fs', 'node:path']],
    },
  },
];
