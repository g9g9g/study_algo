'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const context = vm.createContext({ esc: value => String(value).replaceAll('<', '&lt;') });
for (const file of ['trace-model.js', 'trace-player.js', 'trace-visual-view.js', 'trace-history-view.js', 'sqlviz.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context, { filename: file });
}
const { player, visual } = context.CodeVisualizer;
const plain = value => JSON.parse(JSON.stringify(value));
const binding = (name, text) => ({ name, value: { tag: 'scalar', text } });
const step = (seq, vars) => ({ line: 2, event: 'line', seq, frames: [{ id: '1', kind: 'call', name: 'f', vars }], heap: [] });

test('the step summary compares matching bindings and separates changes from the next line', () => {
  const before = step(1, [binding('total', '8')]);
  const after = step(2, [binding('total', '9'), binding('newLocal', '1')]);
  assert.deepEqual(plain(player.changedBindings(after, before)), [{ frame: 'f', name: 'total', from: '8', to: '9' }]);
  assert.match(player.describe(after, before, ['', 'if x < y:'], 'py'),
    /방금 바뀐 것.*total.*8.*→.*9.*다음 실행 줄.*2번째 줄.*x &lt; y/);
  const sampled = { ...after, seq: 5 };
  assert.equal(player.gapBefore(sampled, before).skipped, 3);
  assert.equal(player.changedBindings(sampled, before).length, 0);
  assert.match(player.describe(sampled, before, [], 'py'), /기록 생략.*변화는 확인할 수 없어요/);
});

test('the step summary also lists variables created since the previous step, but not across a gap', () => {
  const before = step(1, [binding('total', '8')]);
  const after = step(2, [binding('total', '8'), binding('newLocal', '1')]);
  assert.deepEqual(plain(player.createdBindings(after, before)), [{ frame: 'f', name: 'newLocal', to: '1' }]);
  assert.match(player.describe(after, before, ['', 'x'], 'py'), /방금 바뀐 것.*newLocal.*새 값.*1.*다음 실행 줄/);
  assert.doesNotMatch(player.describe(after, before, ['', 'x'], 'py'), /변화 없음/);
  assert.equal(player.createdBindings({ ...after, seq: 5 }, before).length, 0);
});

test('page-wide playback shortcuts skip form fields, sliders and tabs, and leave Space to buttons', () => {
  // A fake element whose closest() matches when any listed selector part is one of its roles.
  const node = (...kinds) => ({ closest: selector => kinds.some(kind => selector.includes(kind)) ? {} : null });
  const body = node();
  assert.equal(player.shortcutTarget(body, 'ArrowRight'), true);
  assert.equal(player.shortcutTarget(body, ' '), true);
  for (const kind of ['textarea', 'input', 'select', '[role="slider"]', '[role="tab"]']) {
    assert.equal(player.shortcutTarget(node(kind), 'ArrowLeft'), false, kind);
  }
  const button = node('button');
  assert.equal(player.shortcutTarget(button, 'ArrowRight'), true);
  assert.equal(player.shortcutTarget(button, ' '), false);
  const region = node('[role="button"]');
  assert.equal(player.shortcutTarget(region, ' ', region), true);
});

test('stage number and code-line navigation preserve recorded index boundaries', () => {
  assert.equal(player.stageIndex('1', 3), 0);
  assert.equal(player.stageIndex('3', 3), 2);
  for (const value of ['', '1.5', '0', '4', 'NaN']) assert.equal(player.stageIndex(value, 3), null);
  const steps = [2, 3, 2].map(line => ({ line }));
  assert.equal(player.nextLineIndex(steps, 0, 2), 2);
  assert.equal(player.nextLineIndex(steps, 2, 2), 0);
  assert.equal(player.nextLineIndex(steps, 1, 4), null);
});

test('a graph vertex can announce visit and queue membership independently', () => {
  assert.deepEqual(plain(visual.graphMarkLabels({ visited: true, queued: false })), ['✓ 방문']);
  assert.deepEqual(plain(visual.graphMarkLabels({ visited: false, queued: true })), ['▣ 큐/스택에 있음']);
  assert.deepEqual(plain(visual.graphMarkLabels({ visited: true, queued: true })), ['✓ 방문', '▣ 큐/스택에 있음']);
  assert.deepEqual(plain(visual.graphMarkLabels({ names: ['cur'] })), []);
});

test('timeline separates unrecorded intervals from missing or non-numeric values', () => {
  const series = { from: 0, to: 4, runs: [{ start: 0, end: 4, value: 3 }] };
  assert.deepEqual(plain(visual.timelineSeries(series, new Set([2])).runs), [
    { start: 0, end: 1, value: 3, breakBefore: false },
    { start: 2, end: 4, value: 3, breakBefore: true }
  ]);
  assert.match(visual.timelineValue(series, null, 2, false), /값 없음/);
  assert.match(visual.timelineValue(series, null, 2, true), /기록 생략 뒤.*값 없음/);
  assert.match(visual.timelineValue(series, { text: '"hi"' }, 2, false), /숫자 아님/);
});

test('SQL WHERE shows matched counts and result tables use captions and column headers', () => {
  const [from, where] = context.buildSelectSteps({
    prepare(sql) {
      const rows = /WHERE/i.test(sql) ? [[2]] : [[1], [2]];
      let index = -1;
      return { getColumnNames: () => ['value'], step: () => ++index < rows.length, get: () => rows[index], free() {} };
    }
  }, 'SELECT value FROM tab WHERE value > 1');
  assert.match(from.body, /<caption[^>]*>tab · 2행<\/caption>/);
  assert.equal(where.title, 'WHERE · 2행 중 1행 유지');
  assert.match(where.body, /<th scope="col" class="lead">판정<\/th>/);
  assert.match(where.body, /<th scope="col"[^>]*>value<\/th>/);
});

test('Escape releases one Tab to native focus navigation while normal Tab indents', () => {
  const inserts = [];
  const fixture = vm.createContext({
    document: {
      querySelector: () => null, querySelectorAll: () => [],
      execCommand: (...args) => inserts.push(args)
    }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'common.js'), 'utf8'), fixture);
  const editor = new EventTarget();
  editor.value = '';
  fixture.makeEditor(editor, {});
  const press = (key, shiftKey = false) => {
    const event = new Event('keydown', { cancelable: true });
    Object.assign(event, { key, shiftKey });
    editor.dispatchEvent(event);
    return event.defaultPrevented;
  };
  assert.equal(press('Tab'), true);
  assert.equal(press('Escape'), false);
  assert.equal(press('Tab'), false);
  assert.equal(press('Tab'), true);
  assert.equal(press('Tab', true), false);
  assert.deepEqual(inserts, [['insertText', false, '    '], ['insertText', false, '    ']]);
});

