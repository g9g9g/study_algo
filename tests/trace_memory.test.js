'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const context = vm.createContext({ TextDecoder, esc: value => String(value).replaceAll('<', '&lt;') });
for (const file of ['trace-model.js', 'trace-adapters.js', 'trace-memory-view.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context, { filename: file });
}
const { normalizeTrace, memory } = context.CodeVisualizer;
const step = (frames, heap = [], extras = {}) => ({ line: 1, event: 'line', out: 0, frames, heap, ...extras });
const scalar = (v, k = 'int', n) => ({ t: 'p', k, v: String(v), n });

test('managed objects share one heap target and changed variables are highlighted', () => {
  const ref = { t: 'r', id: 1 };
  const frame = n => ({ fid: 1, name: 'f', vars: [['a', ref], ['b', ref], ['n', scalar(n)]] });
  const heap = [[1, { k: 'obj', tn: 'Node', attrs: [['next', ref]] }]];
  const trace = normalizeTrace('py', { steps: [
    step([frame(1)], heap),
    step([frame(2)], heap, { event: 'return', ret: ref })
  ] });
  const markup = memory.renderMarkup(trace.steps[1], trace.steps[0], 'py');
  assert.equal((markup.match(/data-target="object:1"/g) || []).length, 1);
  assert.equal((markup.match(/data-edge="object:1"/g) || []).length, 4);
  assert.match(markup, /class=" changed"><td class="vn">n/);
  assert.match(markup, /class="retrow"/);
});

test('C memory view keeps matrix cell addresses, pointer targets, and readonly text', () => {
  const array = (addr, items, isChar = false) => ({
    t: 'arr', addr, len: items.length, isChar,
    items: items.map((val, i) => ({ addr: addr + i * (isChar ? 1 : 4), val }))
  });
  const matrix = array(100, [array(100, [scalar(1), scalar(2)])]);
  const frame = { fid: 1, name: 'main', vars: [
    { name: 'a', type: 'int[1][2]', addr: 100, val: matrix },
    { name: 'p', type: 'int*', addr: 200, val: { t: 'ptr', addr: 104, hex: '0x68' } }
  ] };
  const text = { addr: 300, ro: true, label: 'constant', val: array(300, [scalar("'A'", 'char', 65)], true) };
  const trace = normalizeTrace('c', { steps: [step([frame], [text])] });
  const markup = memory.renderMarkup(trace.steps[0], null, 'c');
  assert.match(markup, /class="matrix"/);
  assert.match(markup, /data-target="address:104"/);
  assert.match(markup, /data-edge="address:104"/);
  assert.match(markup, /class="hobj ro"/);
  assert.match(markup, /<code>"A"<\/code>/);
});

test('managed views keep the previous titles and highlight appended cells', () => {
  const list = (...items) => ({ k: 'list', tn: 'list', len: items.length, items });
  const frame = { fid: 1, name: '전역', vars: [['q', { t: 'r', id: 1 }], ['grid', { t: 'r', id: 2 }]] };
  const rows = [[3, list(scalar(0))], [4, list(scalar(0))]];
  const grid = [2, list({ t: 'r', id: 3 }, { t: 'r', id: 4 })];
  const trace = normalizeTrace('py', { steps: [
    step([{ fid: 1, name: '전역', vars: [] }]),
    step([frame], [[1, list(scalar(1))], grid, ...rows]),
    step([frame], [[1, list(scalar(1), scalar(2))], grid, ...rows])
  ] });
  assert.match(memory.renderMarkup(trace.steps[0], null, 'py'), /\(아직 변수 없음\)/);
  const markup = memory.renderMarkup(trace.steps[2], trace.steps[1], 'py');
  const cells = markup.match(/<div class="cell[^"]*"/g);
  assert.deepEqual(cells.slice(0, 2), ['<div class="cell"', '<div class="cell changed"']);
  assert.match(markup, /2차원 리스트 · 2행 <span class="hid">#2/);
});
