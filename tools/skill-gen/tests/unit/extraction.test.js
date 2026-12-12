const test = require('node:test');
const assert = require('node:assert/strict');
const { generateSkillMarkdown, MAX_INPUT_LENGTH } = require('../../skillgen-core');

test('HTML scans real tags, quoted and unquoted attributes, and stylesheet links', () => {
  const { facts } = generateSkillMarkdown({
    indexHtml: '<!DOCTYPE html><!-- <div id="fake"></div> --><TITLE data-x="a>b">Real</TITLE>' +
      '<title>Ignored</title><DIV ID=main id=duplicate CLASS="one  two one" hidden data-x="> id=wrong">' +
      "<span id='child' class=three></span><script SRC='./app.js'>const html = '<div id=fake2>';</script>" +
      '<style>/* <div id=fake3> */</style><textarea><div id=fake4></textarea>' +
      '<link href=./style.css REL="alternate stylesheet"><link rel=icon href=icon.png></DIV>'
  });
  assert.deepEqual(facts.html, { title: 'Real', ids: ['main', 'child'], classes: ['one', 'two', 'three'], scripts: ['./app.js'], stylesheets: ['./style.css'] });
});

test('HTML handles unclosed comments, raw text and tags without inventing markup', () => {
  for (const tail of ['<!-- <div id=hidden>', '<script><div id=hidden>', '<div title="unterminated > <b id=hidden>', '<plaintext><div id=hidden>']) {
    assert.deepEqual(generateSkillMarkdown({ indexHtml: '<div id=visible></div>' + tail }).facts.html.ids, ['visible']);
  }
  assert.equal(generateSkillMarkdown({ indexHtml: '<title>Unclosed' }).facts.html.title, 'Unclosed');
  assert.equal(generateSkillMarkdown({ indexHtml: '<div id="" class=""></div>' }).facts.html.title, 'Untitled Feature');
});

test('CSS extracts block preludes and declarations without confusing content or keyframes', () => {
  const { facts } = generateSkillMarkdown({
    styleCss: '@import "a.css"; @import \'b.css\'; @import url(c.css); @import url( "d.css" ); @import url(\'e.css\');' +
      '/* .fake { --fake: x; } */ :root { --theme: red; --last: blue }' +
      'body { content: "} ; --fake: x {"; background: url(data:image/svg+xml;abc); }' +
      '[data-value="a}b"] { color: red; } @media (width > 600px) { .inside { --inside: 1; } }' +
      '@supports (display: grid) { .grid { display: grid; } } @-webkit-keyframes fade { from { opacity: 0 } to { opacity: 1 } }' +
      '@keyframes pulse { 50% { opacity: .5; } } .escaped\\{name { color: red; }' +
      '.repeat { color: red; } .repeat { color: blue; } ' + 'x'.repeat(120) + ' {} {}'
  });
  assert.deepEqual(facts.css.cssVars, ['--theme', '--last', '--inside']);
  assert.deepEqual(facts.css.imports, ['a.css', 'b.css', 'c.css', 'd.css', 'e.css']);
  assert.equal(facts.css.mediaQueries, 1);
  assert.deepEqual(facts.css.keyframes, ['fade', 'pulse']);
  assert.deepEqual(facts.css.selectors, [':root', 'body', '[data-value="a}b"]', '.inside', '.grid', '.escaped\\{name', '.repeat']);
});

test('CSS tolerates incomplete comments, trailing declarations and unmatched delimiters', () => {
  assert.deepEqual(generateSkillMarkdown({ styleCss: 'a { --last: 1' }).facts.css.cssVars, ['--last']);
  assert.deepEqual(generateSkillMarkdown({ styleCss: 'a {} /* .hidden {}' }).facts.css.selectors, ['a']);
  assert.deepEqual(generateSkillMarkdown({ styleCss: '@media (width > 1px) { a {} } }' }).facts.css.selectors, ['a']);
});

test('JS ignores comment/string/regex lookalikes and recognizes static DOM calls', () => {
  const scriptJs = [
    '// fetch("https://comment.invalid"); localStorage; setTimeout()',
    '/* sessionStorage; document.querySelector(".fake"); */',
    'const s = "fetch() localStorage querySelector(\'.fake\')";',
    'const r = /[a-z]fetch\\(\\)sessionStorage/gi;',
    'const division = 4 / 2;',
    'document . querySelector ( "#actual" );',
    "document?.querySelectorAll('.card'); document.getElementById('main');",
    "button.addEventListener('click', handler); button.addEventListener('click', handler);",
    "document.querySelector('.prefix' + suffix); document.querySelector(variable);",
    "document.querySelector(''); querySelector('.not-member');",
    'document.querySelector(' + String.fromCharCode(96) + '.dynamic' + '$' + '{id}' + String.fromCharCode(96) + ');',
    'const raw = "https://actual.example/path";'
  ].join('\n');
  const { facts } = generateSkillMarkdown({ scriptJs });
  assert.deepEqual(facts.js, {
    eventTypes: ['click'], querySelectors: ['#actual', '.card', '#main'],
    usesFetch: false, usesLocalStorage: false, usesSessionStorage: false, usesTimers: false,
    urls: ['https://actual.example/path']
  });
});

test('JS handles static templates, escaped quotes, actual behaviors and incomplete tokens', () => {
  const tick = String.fromCharCode(96);
  const scriptJs = [
    'document.querySelector(' + tick + '.static' + tick + ');',
    "document.querySelector('a\\'b');",
    'window.fetch("https://example.test/data"); localStorage.getItem("x"); sessionStorage.clear();',
    'setInterval(work, 10); requestAnimationFrame(work); setTimeout(work, 1);',
    'const regex = /abc\\/def/; const unfinished = /oops\n',
    'document.querySelector("x") + 1; document.querySelector('
  ].join('\n');
  const { facts } = generateSkillMarkdown({ scriptJs });
  assert.deepEqual(facts.js.querySelectors, ['.static', "a'b", 'x']);
  assert.equal(facts.js.usesFetch, true);
  assert.equal(facts.js.usesLocalStorage, true);
  assert.equal(facts.js.usesSessionStorage, true);
  assert.equal(facts.js.usesTimers, true);
  assert.deepEqual(facts.js.urls, ['https://example.test/data']);
});

test('exact input limit is accepted independently for all three fields', () => {
  for (const key of ['indexHtml', 'styleCss', 'scriptJs']) {
    assert.doesNotThrow(() => generateSkillMarkdown({ [key]: 'a'.repeat(MAX_INPUT_LENGTH) }));
    assert.throws(() => generateSkillMarkdown({ [key]: 'a'.repeat(MAX_INPUT_LENGTH + 1) }), /Input too large/);
  }
});

test('redaction preserves noncredential and empty parameters but removes credential values', () => {
  const url = 'https://example.test/?lang=en&token=&api_key=secret-value#password=other-secret';
  const result = generateSkillMarkdown({ scriptJs: 'fetch(' + JSON.stringify(url) + ');' });
  assert.deepEqual(result.facts.deps.externalUrls, ['https://example.test/?lang=en&token=&api_key=REDACTED#password=REDACTED']);
  assert.doesNotMatch(JSON.stringify(result), /secret-value|other-secret/);
});
