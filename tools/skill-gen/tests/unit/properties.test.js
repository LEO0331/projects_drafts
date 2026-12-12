const test = require('node:test');
const assert = require('node:assert/strict');
const fc = require('../../tooling/advanced/node_modules/fast-check');
const { generateSkillMarkdown } = require('../../skillgen-core');

const options = { seed: 20261212, numRuns: 150 };
const shortText = fc.array(fc.constantFrom('a', 'Z', ' ', '<', '>', '"', "'", '&', '\\', '/', '{', '}', ':', '\n', '\r', '\t', '界', '😀', String.fromCharCode(96)), { maxLength: 80 }).map(chars => chars.join(''));
const mode = fc.constantFrom('preserve', 'modernize');

test('property: malformed or arbitrary bounded text is deterministic and does not mutate input', () => {
  fc.assert(fc.property(shortText, shortText, shortText, shortText, mode, (sourceName, indexHtml, styleCss, scriptJs, mode) => {
    const input = Object.freeze({ sourceName, indexHtml, styleCss, scriptJs, mode });
    const first = generateSkillMarkdown(input);
    assert.deepEqual(first, generateSkillMarkdown(input));
    const lines = first.markdown.split('\n');
    assert.equal(lines[0], '---');
    assert.equal(lines[5], '---');
    assert.match(JSON.parse(lines[1].slice('name: '.length)), /^[a-z0-9-]+$/);
    assert.equal(typeof JSON.parse(lines[3].slice('source: '.length)), 'string');
    assert.equal(lines[4], 'mode: ' + mode);
    assert.equal(typeof first.facts.js.usesFetch, 'boolean');
    for (const values of [first.facts.html.ids, first.facts.html.classes, first.facts.css.selectors, first.facts.js.querySelectors, first.facts.deps.externalUrls]) {
      assert.equal(new Set(values).size, values.length);
    }
  }), options);
});

test('property: covered URL credential forms are redacted from both facts and Markdown', () => {
  const secret = fc.integer({ min: 100000, max: 999999999 }).map(n => 'privateValue' + n);
  fc.assert(fc.property(secret, fc.constantFrom('token', 'api_key', '%61pi_key', 'access_token', 'password', 'signature'), fc.constantFrom('?', '#'), (value, key, separator) => {
    const url = 'https://demo-user:demo-pass@example.test/data' + separator + key + '=' + value;
    const input = {
      sourceName: url,
      indexHtml: '<title>' + url + '</title><script src="' + url + '"></script>',
      styleCss: '@import url("' + url + '");',
      scriptJs: 'fetch(' + JSON.stringify(url) + ');'
    };
    const result = generateSkillMarkdown(input);
    const serialized = JSON.stringify(result);
    assert.ok(!serialized.includes(value));
    assert.ok(!serialized.includes('demo-user'));
    assert.ok(!serialized.includes('demo-pass'));
    assert.ok(result.facts.deps.externalUrls.some(url => url.includes('REDACTED')));
  }), options);
});

test('property: inserting duplicate literal HTML facts does not duplicate output', () => {
  const id = fc.array(fc.constantFrom('a', 'b', 'c', '1', '2', '-'), { minLength: 1, maxLength: 20 }).map(chars => chars.join(''));
  fc.assert(fc.property(id, fc.integer({ min: 1, max: 12 }), (name, repeats) => {
    const html = ('<div id="' + name + '" class="' + name + '"></div>').repeat(repeats);
    const result = generateSkillMarkdown({ indexHtml: html });
    assert.deepEqual(result.facts.html.ids, [name]);
    assert.deepEqual(result.facts.html.classes, [name]);
  }), options);
});
