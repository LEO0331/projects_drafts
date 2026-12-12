const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../../..');
const skillGen = path.join(root, 'tools', 'skill-gen');
const site = path.join(root, '_site');

// Validate the two entry points before replacing the generated artifact.
const pages = ['index.html', 'index.zh-TW.html'].map(name => {
  const html = fs.readFileSync(path.join(skillGen, 'web', name), 'utf8');
  const source = '../skillgen-core.js';
  if (html.split(source).length !== 2) {
    throw new Error(name + ': expected exactly one shared core reference');
  }
  return [name, html.replace(source, './skillgen-core.js')];
});

fs.rmSync(site, { recursive: true, force: true });
fs.cpSync(path.join(skillGen, 'web'), site, { recursive: true });
fs.copyFileSync(path.join(skillGen, 'skillgen-core.js'), path.join(site, 'skillgen-core.js'));
for (const [name, html] of pages) {
  fs.writeFileSync(path.join(site, name), html, 'utf8');
}
console.log('Built Pages artifact: ' + site);
