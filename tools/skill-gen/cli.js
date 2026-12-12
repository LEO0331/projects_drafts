#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const { generateSkillMarkdown, isGeneratorMode, MAX_INPUT_LENGTH } = require('./skillgen-core');

/** @typedef {{ mode: string, dir?: string, index?: string, style?: string, script?: string, out?: string, name?: string, print?: boolean, help?: boolean }} CliArgs */

/** @param {string[]} argv @returns {CliArgs} */
function parseArgs(argv) {
  /** @type {CliArgs} */
  const out = { mode: 'preserve' };
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i];
    const val = argv[i + 1];
    if (key === '--dir') { out.dir = expectValue(key, val); i += 1; continue; }
    if (key === '--index') { out.index = expectValue(key, val); i += 1; continue; }
    if (key === '--style') { out.style = expectValue(key, val); i += 1; continue; }
    if (key === '--script') { out.script = expectValue(key, val); i += 1; continue; }
    if (key === '--out') { out.out = expectValue(key, val); i += 1; continue; }
    if (key === '--name') { out.name = expectValue(key, val); i += 1; continue; }
    if (key === '--mode') { out.mode = expectValue(key, val); i += 1; continue; }
    if (key === '--print') { out.print = true; continue; }
    if (key === '--help' || key === '-h') { out.help = true; continue; }
    throw new Error(`Unknown argument: ${key}`);
  }
  return out;
}

/** @param {string} key @param {string | undefined} value */
function expectValue(key, value) {
  if (!value || value.startsWith('--')) {
    throw new Error(`Missing value for ${key}`);
  }
  return value;
}

function usage() {
  console.log([
    'Usage:',
    '  node tools/skill-gen/cli.js --dir <feature-folder> [--out <SKILL.md>] [--name <name>] [--mode preserve|modernize]',
    '  node tools/skill-gen/cli.js --index <index.html> --style <style.css> --script <script.js> [--out <SKILL.md>] [--name <name>] [--mode preserve|modernize]',
    '  add --print to emit markdown to stdout'
  ].join('\n'));
}

/** @param {string} filePath */
function readText(filePath) {
  const maxBytes = MAX_INPUT_LENGTH * 4 + 3;
  const tooLarge = () => new Error('Input too large. Each file must be <= ' + MAX_INPUT_LENGTH + ' characters: ' + filePath);
  const stat = fs.statSync(filePath);
  if (!stat.isFile()) throw new Error('Expected a regular input file: ' + filePath);
  if (stat.size > maxBytes) throw tooLarge();

  const fd = fs.openSync(filePath, 'r');
  try {
    const opened = fs.fstatSync(fd);
    if (!opened.isFile()) throw new Error('Expected a regular input file: ' + filePath);
    if (opened.size > maxBytes) throw tooLarge();
    // Keep the read bounded even if the file grows after the size check.
    const buffer = Buffer.alloc(maxBytes + 1);
    let total = 0;
    while (total < buffer.length) {
      const count = fs.readSync(fd, buffer, total, buffer.length - total, null);
      if (!count) break;
      total += count;
    }
    if (total > maxBytes) throw tooLarge();
    const content = buffer.toString('utf8', 0, total);
    if (content.length > MAX_INPUT_LENGTH) throw tooLarge();
    return content;
  } finally {
    fs.closeSync(fd);
  }
}

/** @param {CliArgs} args @returns {import('./types/contracts').NormalizedGeneratorInput} */
function resolveInputs(args) {
  if (!isGeneratorMode(args.mode)) {
    throw new Error(`Invalid --mode "${args.mode}". Use preserve or modernize.`);
  }

  if (args.dir && (args.index || args.style || args.script)) {
    throw new Error('Do not combine --dir with explicit input files');
  }

  if (args.dir) {
    const base = path.resolve(args.dir);
    return {
      mode: args.mode,
      sourceName: args.name || path.basename(base),
      indexHtml: readText(path.join(base, 'index.html')),
      styleCss: readText(path.join(base, 'style.css')),
      scriptJs: readText(path.join(base, 'script.js'))
    };
  }

  if (args.index && args.style && args.script) {
    return {
      mode: args.mode,
      sourceName: args.name || path.basename(path.dirname(path.resolve(args.index))),
      indexHtml: readText(path.resolve(args.index)),
      styleCss: readText(path.resolve(args.style)),
      scriptJs: readText(path.resolve(args.script))
    };
  }

  throw new Error('Provide either --dir or the trio --index/--style/--script');
}

function main() {
  try {
    const args = parseArgs(process.argv);
    if (args.help) {
      usage();
      return;
    }
    const input = resolveInputs(args);
    const { markdown } = generateSkillMarkdown(input);
    const outPath = path.resolve(args.out || 'SKILL.md');
    fs.writeFileSync(outPath, markdown, 'utf8');

    if (args.print) {
      console.log(markdown);
    }

    console.log(`Generated ${outPath}`);
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    usage();
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  parseArgs,
  resolveInputs,
  usage
};
