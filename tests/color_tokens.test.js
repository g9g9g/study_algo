'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const html = read('index.html');
const styles = read('style.css');
const tokens = read('tokens.css');
const appScripts = [...html.matchAll(/<script src="([^"?]+\.js)(?:\?[^"]*)?">/g)]
  .map(([, file]) => file)
  .filter(file => !file.startsWith('vendor/'));
const customProperties = source => new Set(
  [...source.matchAll(/^\s*(--[\w-]+):/gm)].map(([, name]) => name),
);

test('the app loads its token sheet first and every theme token is defined', () => {
  assert.match(html, /href="tokens\.css(?:\?[^"]+)?"[\s\S]*?href="style\.css(?:\?[^"]+)?"/);
  const light = customProperties(tokens.match(/:root\s*\{([^}]+)\}/)[1]);
  const dark = customProperties(tokens.match(/html\.dark\s*\{([^}]+)\}/)[1]);
  assert.ok(light.has('--t-bg') && dark.has('--t-bg') && light.has('--dot-sky'));
  for (const property of dark) assert.ok(light.has(property), property);
  const shared = /^(?:--dot-|--t-(?:space|font|radius)-)/;
  for (const property of light) {
    if (!shared.test(property)) assert.ok(dark.has(property), property);
  }
  const sources = [['style.css', styles], ['index.html', html], ...appScripts.map(file => [file, read(file)])];
  for (const [file, source] of sources) {
    for (const [, property] of source.matchAll(/var\((--(?:t|dot)-[\w-]+)\b/g)) {
      assert.ok(light.has(property), file + ' uses ' + property);
    }
  }
});

test('runtime UI files have no literal palette colors outside the token sheet', () => {
  const literal = /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})\b|(?:rgba?|hsla?|hwb|oklch|oklab|lch|lab)\s*\(/i;
  const namedCssPaint = /(?:^|[;{])\s*(?:background(?:-color)?|color|fill|stroke|caret-color|accent-color|border-color)\s*:\s*([a-z]+)(?=\s*[;}])/gim;
  const cssKeywords = new Set(['inherit', 'initial', 'unset', 'revert', 'none', 'transparent', 'currentcolor']);
  for (const file of ['style.css', 'index.html', ...appScripts]) {
    assert.doesNotMatch(read(file), literal, file);
  }
  for (const [, value] of styles.matchAll(namedCssPaint)) {
    assert.ok(cssKeywords.has(value.toLowerCase()), 'unexpected CSS paint ' + value);
  }
});

test('the dot palette reads defined CSS colors and refreshes existing sprite palettes', () => {
  const definitions = new Map(
    [...tokens.matchAll(/^\s*(--dot-[\w-]+):\s*([^;]+);/gm)].map(([, name, value]) => [name, value]),
  );
  let reads = 0;
  const context = vm.createContext({
    CodeVisualizer: {},
    getComputedStyle() {
      reads++;
      return {
        getPropertyValue(name) {
          assert.ok(definitions.has(name), 'missing Canvas token ' + name);
          return ' ' + definitions.get(name) + ' ';
        },
      };
    },
  });
  vm.runInContext(read('dotview.js'), context);
  const sprite = vm.runInContext('dotReadPalette(); DOT_PAL[0]', context);
  assert.equal(sprite.b, definitions.get('--dot-sprite-blue'));
  assert.equal(vm.runInContext('dotColors.sky', context), definitions.get('--dot-sky'));
  definitions.set('--dot-sprite-blue', 'rebeccapurple');
  const refreshed = vm.runInContext('dotReadPalette(); DOT_PAL[0]', context);
  assert.equal(refreshed, sprite);
  assert.equal(sprite.b, 'rebeccapurple');
  assert.equal(reads, 2);
});
