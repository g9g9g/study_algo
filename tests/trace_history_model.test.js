'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const context = vm.createContext({ TextEncoder, TextDecoder });
for (const file of ['trace-model.js', 'trace-adapters.js', 'cinterp.js', 'trace-history-model.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context, { filename: file });
}
const { normalizeTrace, historyModel: H } = context.CodeVisualizer;
const plain = value => JSON.parse(JSON.stringify(value));
const int = v => ({ t: 'p', k: 'int', v: String(v) });

/**
 * Records raw steps the way each engine does: a line step on entering a function and
 * whenever `line()` is called, and a return step (frame still on the stack) with the value.
 * Python frame IDs are unique per call; Java IDs are depth + ':' + name (siblings collide).
 */
function simulate(language, program) {
  const steps = [];
  const stack = [];
  let nextId = 2;
  const frames = () => {
    const list = stack.map((frame, depth) => ({
      fid: language === 'java' ? (depth + 1) + ':' + frame.name : frame.fid,
      name: frame.name,
      vars: Object.entries(frame.vars).map(([key, value]) => [key, int(value)])
    }));
    if (language === 'py') list.unshift({ fid: 1, name: '전역', vars: [] });
    return list;
  };
  const record = (event, ret) => steps.push({ line: steps.length + 1, event, out: 0, frames: frames(), heap: [],
    ...(ret === undefined ? {} : { ret: int(ret) }) });
  const ctx = {
    call(name, vars, body) {
      stack.push({ name: language === 'java' ? 'Main.' + name : name, fid: nextId++, vars: { ...vars } });
      record('line');
      const result = body(stack.at(-1).vars);
      record('return', result);
      stack.pop();
      return result;
    },
    line() { record('line'); }
  };
  program(ctx);
  return { steps, out: '' };
}

const fibProgram = ctx => ctx.call('main', {}, () => {
  const fib = n => ctx.call('fib', { n }, () => (n < 2 ? n : fib(n - 1) + fib(n - 2)));
  return fib(3) * 0;
});

function cTrace(code) {
  const raw = vm.runInContext(`CInterp.trace(${JSON.stringify(code)}, '', 3000)`, context);
  assert.equal(raw.ok, true, raw.error?.msg);
  return normalizeTrace('c', raw);
}

function built(trace) {
  const history = H.createCallHistory(trace);
  assert.equal(history.advance(), true);
  return history;
}

/** [name, args, return text, children] with class prefixes dropped, from the first `rootName` call. */
function shape(trace, history, rootName) {
  const node = activation => [
    activation.name.replace(/^\w+\./, ''),
    H.argsText(trace, activation),
    H.returnText(trace, activation),
    activation.children.map(i => node(history.activations[i]))
  ];
  return node(history.activations.find(item => item.name.replace(/^\w+\./, '') === rootName));
}

const FIB3 = ['fib', 'n=3', '2', [
  ['fib', 'n=2', '1', [['fib', 'n=1', '1', []], ['fib', 'n=0', '0', []]]],
  ['fib', 'n=1', '1', []]
]];

test('fib(3) gives the same call tree in Python, Java and C', () => {
  const py = normalizeTrace('py', simulate('py', fibProgram));
  const java = normalizeTrace('java', simulate('java', fibProgram));
  const c = cTrace(`int fib(int n) {
  if (n < 2) return n;
  return fib(n - 1) + fib(n - 2);
}
int main() {
  int r = fib(3);
  return 0;
}`);
  for (const trace of [py, java, c]) {
    const history = built(trace);
    const main = history.activations.find(item => /main$/.test(item.name));
    assert.deepEqual(plain(shape(trace, history, 'fib')), FIB3, trace.language);
    assert.equal(history.activations.find(item => item.name.endsWith('fib')).parent, main.index);
    // every fib below the first is a direct recursion; all calls returned
    const fibs = history.activations.filter(item => item.name.endsWith('fib'));
    assert.deepEqual(plain(fibs.map(item => item.recursion)), [null, 'direct', 'direct', 'direct', 'direct']);
    assert.ok(fibs.every(item => item.end === 'returned'));
  }
});

test('Java siblings with the same depth and name stay separate activations', () => {
  const trace = normalizeTrace('java', simulate('java', fibProgram));
  const history = built(trace);
  const fibs = history.activations.filter(item => item.name === 'Main.fib');
  assert.equal(fibs.length, 5);
  // fib(1) and fib(0) share the ID "3:Main.fib" but are two siblings
  const [, two, one, zero] = fibs;
  assert.equal(one.frameId, zero.frameId);
  assert.notEqual(one.id, zero.id);
  assert.equal(one.parent, two.index);
  assert.equal(zero.parent, two.index);
  assert.ok(one.exit <= zero.enter);
});

test('DFS on a graph: visit order and parents match across languages', () => {
  const adj = [[1, 2], [3], [3], []];
  const dfsProgram = ctx => ctx.call('main', {}, () => {
    const seen = new Set();
    const dfs = u => ctx.call('dfs', { u }, () => {
      seen.add(u);
      for (const v of adj[u]) { ctx.line(); if (!seen.has(v)) dfs(v); }
      return 0;
    });
    dfs(0);
    return 0;
  });
  const c = cTrace(`int adj[4][4] = {{0, 1, 1, 0}, {0, 0, 0, 1}, {0, 0, 0, 1}, {0, 0, 0, 0}};
int seen[4];
int dfs(int u) {
  seen[u] = 1;
  for (int v = 0; v < 4; v++) {
    if (adj[u][v] && !seen[v]) dfs(v);
  }
  return 0;
}
int main() {
  dfs(0);
  return 0;
}`);
  const expected = ['dfs', 'u=0', '0', [['dfs', 'u=1', '0', [['dfs', 'u=3', '0', []]]], ['dfs', 'u=2', '0', []]]];
  for (const trace of [normalizeTrace('py', simulate('py', dfsProgram)), normalizeTrace('java', simulate('java', dfsProgram)), c]) {
    const history = built(trace);
    assert.deepEqual(plain(shape(trace, history, 'dfs')), expected, trace.language);
    const order = history.activations.filter(item => item.name.endsWith('dfs')).map(item => H.argsText(trace, item));
    assert.deepEqual(plain(order), ['u=0', 'u=1', 'u=3', 'u=2']);
  }
});

test('rewinding, jumping and incremental building answer the same stack', () => {
  const trace = normalizeTrace('py', simulate('py', fibProgram));
  const whole = built(trace);
  const chunked = H.createCallHistory(trace);
  while (!chunked.advance(3)) { /* three steps per chunk */ }
  assert.deepEqual(plain(Array.from(chunked.topAt)), plain(Array.from(whole.topAt)));
  const names = i => whole.stackAt(i).map(item => item.name + ':' + H.argsText(trace, item));
  const deepest = trace.steps.findIndex(step => step.frames.length === 5);
  assert.deepEqual(plain(names(deepest)), ['main:', 'fib:n=3', 'fib:n=2', 'fib:n=1']);
  // jump back to the start, then forward again: queries are independent of order
  assert.deepEqual(plain(names(0)), ['main:']);
  assert.deepEqual(plain(names(deepest)), ['main:', 'fib:n=3', 'fib:n=2', 'fib:n=1']);
  // only calls entered by step i are visible
  assert.equal(whole.visibleCount(0), 1);
  assert.equal(whole.visibleCount(deepest), 4);
  const [first] = whole.activations.filter(item => item.name === 'fib');
  assert.equal(H.statusAt(first, 0), 'future');
  assert.equal(H.statusAt(first, first.enter), 'active');
  assert.equal(H.statusAt(first, first.returnStep), 'returning');
  assert.equal(H.statusAt(first, trace.steps.length - 1), 'returned');
});

const frame = (fid, name, vars = []) => ({ fid, name, vars });
const raw = (frames, extra = {}) => ({ line: 1, event: 'line', out: 0, frames, heap: [], ...extra });

test('missing returns, mutual recursion, exceptions and the end of the program', () => {
  const g = frame(1, '전역');
  const steps = [
    raw([g, frame(2, 'is_even', [['n', int(2)]])]),
    raw([g, frame(2, 'is_even', [['n', int(2)]]), frame(3, 'is_odd', [['n', int(1)]])]),
    raw([g, frame(2, 'is_even', [['n', int(2)]]), frame(3, 'is_odd', [['n', int(1)]]), frame(4, 'is_even', [['n', int(0)]])]),
    // is_even(0) and is_odd(1) vanish without return events
    raw([g, frame(2, 'is_even', [['n', int(2)]])]),
    raw([g, frame(2, 'is_even', [['n', int(2)]]), frame(5, 'boom')]),
    raw([g, frame(2, 'is_even', [['n', int(2)]]), frame(5, 'boom')], { event: 'exception', exc: 'ValueError: x' }),
    raw([g, frame(2, 'is_even', [['n', int(2)]]), frame(5, 'boom')], { event: 'return', ret: { t: 'p', k: 'NoneType', v: 'None' } }),
    raw([g, frame(2, 'is_even', [['n', int(2)]])])
  ];
  const trace = normalizeTrace('py', { steps, out: '' });
  const history = built(trace);
  const [even2, odd1, even0, boom] = history.activations;
  assert.equal(odd1.recursion, null);
  assert.equal(even0.recursion, 'mutual');
  assert.equal(even0.end, 'vanished');
  assert.equal(odd1.end, 'vanished');
  assert.equal(even0.exit, 3);
  assert.equal(boom.raised, true);
  assert.equal(boom.end, 'returned');
  // still open when the trace ends: unknown (or aborted when the run failed)
  assert.equal(even2.end, 'open');
  const failed = normalizeTrace('py', { steps: steps.slice(0, 2), out: '', error: { line: 1, msg: 'boom' } });
  assert.equal(built(failed).activations[0].end, 'aborted');
});

test('a recording gap cuts the open calls and starts a new segment', () => {
  const steps = [
    raw([frame('1:Main.main', 'Main.main'), frame('2:Main.f', 'Main.f', [['k', int(1)]])]),
    raw([frame('1:Main.main', 'Main.main'), frame('2:Main.f', 'Main.f', [['k', int(1)]])]),
    raw([frame('1:Main.main', 'Main.main'), frame('2:Main.f', 'Main.f', [['k', int(9)]])])
  ];
  const trace = normalizeTrace('java', { steps, out: '', truncated: { recorded: 2, executed: 500 } });
  assert.ok(trace.steps[2].gapBefore);
  const history = built(trace);
  assert.equal(history.activations.length, 4);
  const [main, f, main2, f2] = history.activations;
  assert.equal(main.end, 'cut');
  assert.equal(f.end, 'cut');
  assert.equal(main2.parent, null);
  assert.equal(f2.parent, main2.index);
  assert.equal(main2.afterGap, true);
  assert.equal(f2.segment, 1);
  // an empty stack is fine too
  assert.equal(built(normalizeTrace('py', { steps: [raw([frame(1, '전역')])], out: '' })).activations.length, 0);
});

test('loop accumulator timeline in all three languages', () => {
  const loop = language => normalizeTrace(language, simulate(language, ctx => ctx.call('main', {}, vars => {
    vars.total = 0;
    for (let i = 1; i <= 4; i++) { vars.i = i; ctx.line(); vars.total += i; ctx.line(); }
    return 0;
  })));
  const c = cTrace(`int main() {
  int total = 0;
  for (int i = 1; i <= 4; i++) {
    total += i;
  }
  return 0;
}`);
  for (const trace of [loop('py'), loop('java'), c]) {
    const history = built(trace);
    const main = history.activations.find(item => /main$/.test(item.name));
    const series = H.buildSeries(trace, history, { scope: 'call', activation: main.index, name: 'total' });
    const values = series.runs.filter(run => run.value !== null).map(run => run.value);
    assert.deepEqual(plain([...new Set(values)]), [0, 1, 3, 6, 10], trace.language);
    assert.equal(series.max, 10);
    // C's return snapshot no longer lists locals, so look at the last plotted run
    const last = series.runs.filter(run => run.value !== null).at(-1);
    assert.equal(H.valueAt(series, last.end).value, 10);
  }
});

test('recursive locals with the same name are separate series; type changes and gaps break lines', () => {
  const trace = normalizeTrace('py', simulate('py', fibProgram));
  const history = built(trace);
  const fibs = history.activations.filter(item => item.name === 'fib');
  const a = H.buildSeries(trace, history, { scope: 'call', activation: fibs[0].index, name: 'n' });
  const b = H.buildSeries(trace, history, { scope: 'call', activation: fibs[1].index, name: 'n' });
  assert.deepEqual(plain(a.runs.map(run => run.value)), [3]);
  assert.deepEqual(plain(b.runs.map(run => run.value)), [2]);
  assert.equal(a.from, fibs[0].enter);
  assert.equal(b.from, fibs[1].enter);

  const g = vars => raw([frame(1, '전역', vars)]);
  const steps = [
    g([['x', int(-3)]]), g([['x', int(-3)]]), g([['x', { t: 'p', k: 'str', v: "'a'" }]]),
    g([['x', int(5)]]), g([]), g([['x', { t: 'p', k: 'float', v: '2.5' }]]),
    g([['x', { t: 'p', k: 'int', v: '123456789012345678901' }]]), g([['x', int(7)]]), g([['x', int(7)]])
  ];
  const typed = normalizeTrace('py', { steps, out: '', truncated: { recorded: 8, executed: 50 } });
  const series = H.buildSeries(typed, built(typed), { scope: 'global', frameKind: 'global', frameId: '1', name: 'x' });
  assert.deepEqual(plain(series.runs.map(run => [run.start, run.end, run.value, run.text, run.breakBefore])), [
    [0, 1, -3, '-3', false], [2, 2, null, "'a'", false], [3, 3, 5, '5', false], [4, 4, null, null, false],
    [5, 5, 2.5, '2.5', false], [6, 6, null, '123456789012345678901', false], [7, 7, 7, '7', false], [8, 8, 7, '7', true]
  ]);
  assert.equal(series.min, -3);
  // no segment joins across the absent / non-numeric / gap runs
  const segments = H.downsample(series, 0, 8, 100);
  assert.deepEqual(plain(segments.map(points => points.map(point => point.y))), [[-3, -3], [5, 5], [2.5, 2.5], [7, 7], [7, 7]]);

  // C: a new declaration at a different address with the same name breaks the line
  const c = cTrace(`int main() {
  for (int k = 0; k < 2; k++) { int t = k + 1; t = t * 10; }
  { long t = 5; t++; }
  return 0;
}`);
  const ch = built(c);
  const main = ch.activations[0];
  const t = H.buildSeries(c, ch, { scope: 'call', activation: main.index, name: 't' });
  const plotted = t.runs.filter(run => run.value !== null);
  assert.deepEqual(plain(plotted.map(run => [run.value, run.breakBefore])), [[1, false], [2, false], [5, true]]);
});

test('booleans plot only as an explicit 0/1 series', () => {
  const steps = [true, false, true].map(flag => raw([frame(1, '전역', [['ok', { t: 'p', k: 'bool', v: flag ? 'True' : 'False' }]])]));
  const trace = normalizeTrace('py', { steps, out: '' });
  const history = built(trace);
  const [candidate] = H.timelineCandidates(trace, history, 0);
  assert.equal(candidate.bool, true);
  const series = H.buildSeries(trace, history, candidate.spec);
  assert.deepEqual(plain(series.runs.map(run => run.value)), [1, 0, 1]);
  const plainSeries = H.buildSeries(trace, history, { ...candidate.spec, bool: false });
  assert.ok(plainSeries.runs.every(run => run.value === null));
  assert.notEqual(H.seriesKey(candidate.spec), H.seriesKey({ ...candidate.spec, bool: false }));
});

test('downsampling keeps a one-step spike and click positions map back to steps', () => {
  const runs = [{ start: 0, end: 4999, value: 0, text: '0', breakBefore: false },
    { start: 5000, end: 5000, value: 100, text: '100', breakBefore: false },
    { start: 5001, end: 9999, value: 0, text: '0', breakBefore: false }];
  const series = { runs, from: 0, to: 9999 };
  const [points] = H.downsample(series, 0, 9999, 100);
  assert.ok(points.length <= 4 * 100 + 4);
  assert.equal(Math.max(...points.map(point => point.y)), 100);
  assert.deepEqual(plain(points.map(point => point.x)), plain([...points.map(point => point.x)].sort((a, b) => a - b)));
  assert.equal(H.valueAt(series, 5000).value, 100);
  assert.equal(H.valueAt(series, 9999).value, 0);
  assert.equal(H.valueAt(series, 10000), null);
  assert.equal(H.stepAtX(0, 200, 0, 9999), 0);
  assert.equal(H.stepAtX(100, 200, 0, 9999), 5000);
  assert.equal(H.stepAtX(500, 200, 0, 9999), 9999);
  assert.equal(H.stepAtX(-5, 200, 10, 20), 10);
});
