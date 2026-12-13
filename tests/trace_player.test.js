'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const context = vm.createContext({ esc: value => String(value).replaceAll('<', '&lt;') });
for (const file of ['trace-model.js', 'trace-adapters.js', 'trace-player.js', 'dotview.js']) {
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  vm.runInContext(source, context, { filename: file });
}
const { player, normalizeTrace } = context.CodeVisualizer;
const dotNorm = vm.runInContext('dotNorm', context);
const plain = value => JSON.parse(JSON.stringify(value));

test('player shows normalized stdout prefixes and all output at the final step', () => {
  const trace = { stdout: '😀\nlate', steps: [{ stdoutEnd: 2 }, { stdoutEnd: 3 }] };
  assert.equal(player.output(trace, 0), '😀');
  assert.equal(player.output(trace, 1), '😀\nlate');
});

test('stdout marks newly reached output, including the final unrecorded tail', () => {
  const trace = {
    stdout: 'first\nsecond\n',
    steps: [{ stdoutEnd: 0 }, { stdoutEnd: 6 }, { stdoutEnd: 6 }, { stdoutEnd: 6 }]
  };
  assert.deepEqual(plain(player.outputState(trace, 0)), { text: '', error: '', hasNewOutput: false });
  assert.deepEqual(plain(player.outputState(trace, 1, 0)), { text: 'first\n', error: '', hasNewOutput: true });
  assert.equal(player.outputState(trace, 2, 1).hasNewOutput, false);
  assert.equal(player.outputState(trace, 1, 3).hasNewOutput, false);
  assert.equal(player.outputState(trace, 1, 1).hasNewOutput, false);
  assert.deepEqual(plain(player.outputState(trace, 3, 2)), { text: trace.stdout, error: '', hasNewOutput: true });
});

test('output preview shows the last two lines or the opening line of an error', () => {
  assert.equal(player.outputPreview('first\r\nsecond\r\nthird\r\n', ''), 'second\nthird');
  assert.equal(player.outputPreview('one', ''), 'one');
  assert.equal(player.outputPreview('one\ntwo', ''), 'one\ntwo');
  assert.equal(player.outputPreview('', ''), '');
  assert.equal(player.outputPreview('stdout', 'failure\r\nmore'), 'failure');
  const trace = { stdout: '', steps: [{ event: 'exception', message: 'caught', stdoutEnd: 0 }, {}],
    error: { message: 'stopped' } };
  assert.equal(player.outputState(trace, 0).error, 'caught');
  assert.equal(player.outputState(trace, 1).error, 'stopped');
});

test('description reports call growth from call frames and escapes errors', () => {
  const previous = { frames: [] };
  const call = { name: 'f', kind: 'call', vars: [] };
  const step = { line: 1, frames: [call], event: 'line' };
  assert.match(player.describe(step, previous, ['x < y'], 'py'), /f.*호출.*&lt;/);
  assert.match(player.describe({ ...step, event: 'error', message: '<bad>' }, null, [], 'py'), /&lt;bad>/);
});

test('dot projects a C array alias and a Java matrix from the same model', () => {
  const cell = v => ({ t: 'p', k: 'int', v: String(v) });
  const raw = { line: 1, event: 'line', out: 0, heap: [], frames: [{
    fid: 1, name: 'main', vars: [
      { name: 'a', addr: 100, val: { t: 'arr', len: 2, items: [
        { addr: 100, val: cell(1) }, { addr: 104, val: cell(2) }
      ] } },
      { name: 'p', addr: 200, val: { t: 'ptr', addr: 100, hex: '0x64' } }
    ]
  }] };
  const c = dotNorm(normalizeTrace('c', { steps: [raw] }).steps[0]);
  assert.equal(c.vars.get('a').key, c.vars.get('p').key);
  assert.deepEqual(Array.from(c.vars.get('p').items, item => item.n), [1, 2]);

  const ref = id => ({ t: 'r', id });
  const list = items => ({ k: 'list', len: items.length, items });
  const java = dotNorm(normalizeTrace('java', { steps: [{ ...raw,
    frames: [{ name: 'Main.main', fid: '1:main', vars: [['m', ref(1)]] }],
    heap: [[1, list([ref(2)])], [2, list([cell(7), cell(8)])]]
  }] }).steps[0]);
  assert.equal(java.vars.get('m').t, 'arr2');
  assert.equal(java.vars.get('m').rows[0][1].n, 8);
});

test('runner UI falls back to main-thread C when the worker cannot start', async () => {
  const button = { classList: { toggle() {} } };
  const fixture = vm.createContext({ TextEncoder, TextDecoder, setTimeout, setInterval, clearInterval,
    $: () => button, setStatus() {} });
  for (const file of ['trace-model.js', 'cinterp.js', 'python-tracer.js', 'trace-runner-ui.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), fixture, { filename: file });
  }
  vm.runInContext(`
    const CvRunner = { supported: () => true };
    const RUNNERS = { c: { run: async () => ({ fallback: true }) } };
  `, fixture);
  const result = await fixture.CodeVisualizer.createRunner().run('c',
    '#include <stdio.h>\nint main() { puts("fallback"); return 0; }', '');
  assert.equal(result.ok, true);
  assert.equal(result.out, 'fallback\n');
});

test('classic worker source still runs C without main-thread bindings', async () => {
  const windowContext = vm.createContext({ TextEncoder, TextDecoder });
  for (const file of ['cinterp.js', 'python-tracer.js', 'runner.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), windowContext, { filename: file });
  }
  const messages = [];
  const workerContext = vm.createContext({ TextEncoder, TextDecoder, self: {},
    postMessage: message => messages.push(message) });
  vm.runInContext(vm.runInContext('cvWorkerSource()', windowContext), workerContext);
  await workerContext.self.onmessage({ data: { type: 'run', id: 7, lang: 'c', maxSteps: 100,
    code: '#include <stdio.h>\nint main() { puts("worker"); return 0; }', stdin: '' } });
  assert.deepEqual(messages.map(message => message.type), ['hello', 'started', 'result']);
  assert.equal(messages[2].res.out, 'worker\n');
});

test('runner UI can stop and restart a worker execution', async () => {
  const view = { classList: { toggle() {} } };
  let feedback;
  let finish;
  const worker = {
    get busy() { return !!finish; },
    run: () => new Promise(resolve => { finish = resolve; }),
    stop() {
      const resolve = finish;
      finish = null;
      resolve({ stopped: true });
      return true;
    }
  };
  const fixture = vm.createContext({ CodeVisualizer: { python: { maxSteps: 1000 } },
    CvRunner: { supported: () => true }, RUNNERS: { c: worker }, clearInterval,
    $: () => view, setStatus(status, kind, detail) { feedback = { status, kind, detail }; } });
  const file = 'trace-runner-ui.js';
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), fixture, { filename: file });
  const runner = fixture.CodeVisualizer.createRunner();
  const first = runner.run('c', 'int main() { while (1) {} }', '');
  assert.equal(runner.canStop(), true);
  runner.stop();
  assert.equal(await first, null);
  assert.equal(feedback.status, '중지됨');
  assert.match(feedback.detail, /실행을 중지했어요/);
  const next = runner.run('c', 'int main() { return 0; }', '');
  assert.equal(runner.canStop(), true);
  finish({ res: { ok: true } });
  finish = null;
  assert.equal((await next).ok, true);
  assert.equal(runner.canStop(), false);
});

test('dot stage snaps every fillRect to whole pixels so text and sprites stay crisp', () => {
  const snap = vm.runInContext('dotSnapPixels', context);
  const calls = [];
  const ctx = snap({ fillRect: (...args) => calls.push(args) });
  ctx.fillRect(950.5, 62, 1, 1);      // centered "STACK" glyph pixel at a half coordinate
  ctx.fillRect(10.4, 20.6, 2.2, 3.5); // interpolated sprite/bar position
  ctx.fillRect(5.2, 5, 0.2, 1);       // sub-pixel sliver collapses to nothing
  assert.deepEqual(calls, [[951, 62, 1, 1], [10, 21, 3, 3]]);
  assert.equal(snap(ctx), ctx, 'wrapping twice keeps one snapping layer');
});

test('dot stage scale maps one canvas pixel to a whole number of device pixels', () => {
  const scaleFor = vm.runInContext('dotScaleFor', context);
  for (const dpr of [1, 1.25, 1.5, 1.75, 2, 2.5]) {
    for (const width of [400, 899, 900, 1500]) {
      const device = scaleFor(width, dpr) * dpr;
      assert.ok(Math.abs(device - Math.round(device)) < 1e-9, `dpr ${dpr}, width ${width}: ${device}`);
    }
  }
  assert.equal(scaleFor(800, 1), 3);
  assert.equal(scaleFor(1200, 1), 4);
  assert.equal(scaleFor(800, 1.25), 3.2);  // 4 device px instead of 3.75
  assert.equal(scaleFor(800, 1.5) * 1.5, 5); // 4.5 device px rounds to 5
});
