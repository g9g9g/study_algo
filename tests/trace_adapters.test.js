'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const context = vm.createContext({ TextEncoder, TextDecoder });
for (const file of ['trace-model.js', 'trace-adapters.js', 'cinterp.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context, { filename: file });
}
const { normalizeTrace, model } = context.CodeVisualizer;
const step = (out = 0, fields = {}) => ({ line: 1, event: 'line', frames: [], heap: [], out, ...fields });
const scalar = (v, k = 'int') => ({ t: 'p', k, v });

test('Python code-point offsets become UTF-16 offsets', () => {
  const trace = normalizeTrace('py', { steps: [step(1), step(2), step(3)], out: 'A😀한' });
  assert.deepEqual(Array.from(trace.steps, item => item.stdoutEnd), [1, 3, 4]);
});

test('shared and cyclic objects retain identity without recursing forever', () => {
  const ref = { t: 'r', id: 1 };
  const raw = step(0, {
    frames: [{ fid: 5, name: '전역', vars: [['a', ref], ['b', ref]] }],
    heap: [[1, { k: 'list', tn: 'list', len: 1, items: [ref] }]]
  });
  const [item] = normalizeTrace('py', { steps: [raw] }).steps;
  const [a, b] = item.frames[0].vars;
  assert.equal(item.frames[0].kind, 'global');
  assert.equal(a.value.targetId, b.value.targetId);
  assert.equal(model.summarize(a.value, model.index(item)), '[#1]');
});

test('Java keeps exact display values, static scope, and unknown gap size', () => {
  const raw = step(2, { frames: [{ fid: 'static', name: 'static', vars: [['n', scalar('9007199254740993L')]] }] });
  const trace = normalizeTrace('java', { steps: [step(), raw], out: '😀', truncated: { recorded: 1, executed: -1 } });
  const item = trace.steps[1];
  assert.equal(item.stdoutEnd, 2);
  assert.equal(item.frames[0].kind, 'static');
  assert.equal(item.frames[0].vars[0].value.text, '9007199254740993L');
  assert.equal(item.frames[0].vars[0].value.number, undefined);
  assert.equal(item.gapBefore.skipped, null);
});

test('runtime errors add one step while syntax errors and existing error steps are preserved', () => {
  const error = { line: 2, msg: 'failed' };
  assert.equal(normalizeTrace('py', { steps: [step()], error }).steps.length, 2);
  assert.equal(normalizeTrace('java', { syntax: true, error }).steps.length, 0);
  assert.equal(normalizeTrace('c', { steps: [step(0, { event: 'error', msg: 'failed' })], error }).steps.length, 1);
});

test('C pointers resolve interior array cells and retain unresolved addresses', () => {
  const raw = vm.runInContext(`CInterp.trace(
    'int main() { int a[3] = {1, 2, 3}; int *p = &a[1]; return *p; }', '', 100
  )`, context);
  assert.equal(raw.ok, true, raw.error?.msg);
  const trace = normalizeTrace('c', raw);
  const last = trace.steps.find(item => item.frames.at(-1)?.vars.some(variable => variable.name === 'p'));
  assert.ok(last, 'the pointer is visible in a line snapshot');
  const pointer = last.frames.at(-1).vars.find(variable => variable.name === 'p').value;
  const lookup = model.index(last);
  assert.equal(pointer.tag, 'pointer');
  assert.equal(model.dereference(pointer, lookup).text, '2');
  assert.equal(model.dereference({ ...pointer, address: -1 }, lookup), undefined);
});
