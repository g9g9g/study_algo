'use strict';

// 기록 범위 옵션 (recordFrom / maxSteps / sampleEvery) — C 엔진, 공통 모델, 재생 화면 문구, 입력값 검사, Java 요청
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const context = vm.createContext({ TextEncoder, TextDecoder, esc: value => String(value).replaceAll('<', '&lt;') });
for (const file of ['cinterp.js', 'cview.js', 'javaclient.js', 'trace-model.js', 'trace-adapters.js', 'trace-player.js', 'trace-runner-ui.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
}
const trace = vm.runInContext('CInterp.trace', context);
const examples = Array.from(vm.runInContext('C_EXAMPLES', context));
const javaRequestBody = vm.runInContext('javaRequestBody', context);
const { normalizeTrace, player, recordRange } = context.CodeVisualizer;
const plain = value => JSON.parse(JSON.stringify(value));

const C_CODE = `#include <stdio.h>
int f(int n) {
  int s = 0;
  for (int i = 0; i < n; i++) s += i;
  return s;
}
int main() {
  int x = f(50);
  int y = f(3);
  printf("%d %d", x, y);
  return 0;
}`;

test('C: no options gives exactly the same trace for every example', () => {
  for (const { name, code, stdin } of examples) {
    for (const maxSteps of [2000, 5]) {
      const base = JSON.stringify(trace(code, stdin, maxSteps));
      assert.equal(JSON.stringify(trace(code, stdin, maxSteps, {})), base, name);
      assert.equal(JSON.stringify(trace(code, stdin, maxSteps, { recordFrom: null, sampleEvery: 1 })), base, name);
      const raw = JSON.parse(base);
      assert.ok(!('skipped' in raw) && !('sampled' in raw), name);
      assert.ok(raw.steps.every(step => !('seq' in step)), name);
    }
  }
});

test('C: recordFrom line starts recording at that line and counts the skipped steps', () => {
  const full = trace(C_CODE, '', 2000);
  const raw = trace(C_CODE, '', 2000, { recordFrom: 9 });
  assert.equal(raw.ok, true);
  const first = full.steps.findIndex(step => step.line === 9 && step.event === 'line');
  assert.deepEqual(plain(raw.skipped), { recordFrom: '9', hit: true, executed: first });
  assert.equal(raw.steps[0].line, 9);
  assert.deepEqual(plain(raw.steps), plain(full.steps.slice(first)));
  assert.equal(raw.out, '1225 3');
});

test('C: recordFrom function starts inside its first call', () => {
  const raw = trace(C_CODE, '', 2000, { recordFrom: 'f' });
  assert.equal(raw.skipped.hit, true);
  assert.equal(raw.skipped.executed, 1);
  assert.deepEqual(Array.from(raw.steps[0].frames, frame => frame.name), ['main', 'f']);
  assert.equal(raw.steps[0].line, 3);
});

test('C: a start position that is never reached keeps only the final state', () => {
  const raw = trace(C_CODE, '', 2000, { recordFrom: 'nothere' });
  assert.equal(raw.ok, true);
  assert.equal(raw.skipped.hit, false);
  assert.equal(raw.steps.length, 1);
  assert.equal(raw.steps[0].event, 'return');
  assert.equal(raw.skipped.executed, trace(C_CODE, '', 2000).steps.length - 1);
});

test('C: maxSteps and sampleEvery follow the Java response shape', () => {
  const sampled = trace(C_CODE, '', 5, { sampleEvery: 7 });
  assert.deepEqual(Array.from(sampled.steps, step => step.seq), [1, 8, 15, 22, 29, undefined]);
  assert.deepEqual(plain(sampled.sampled), { every: 7, seen: 29 });
  assert.equal(sampled.truncated.recorded, 5);
  assert.equal(sampled.steps.at(-1).event, 'return');

  const whole = trace(C_CODE, '', 2000, { sampleEvery: 10 });
  assert.equal(whole.truncated, null);
  assert.equal(whole.steps.at(-1).event, 'return');            // main 이 끝나는 순간은 항상 남긴다
  assert.equal(whole.steps.at(-1).seq, whole.sampled.seen);

  const capped = trace(C_CODE, '', 7, { recordFrom: 'f' });
  assert.equal(capped.truncated.recorded, 7);
  assert.equal(capped.steps.length, 8);
});

test('adapter: skipped range becomes gapBefore on the first step; Java counts stay unknown', () => {
  const step = (line, fields = {}) => ({ line, event: 'line', frames: [], heap: [], out: 0, ...fields });
  const c = normalizeTrace('c', trace(C_CODE, '', 2000, { recordFrom: 9 }));
  assert.deepEqual(plain(c.recordFrom), { target: '9', hit: true, skipped: c.steps[0].gapBefore.skipped });
  assert.equal(c.steps[0].gapBefore.reason, 'recordFrom');
  assert.ok(c.steps.slice(1).every(item => !item.gapBefore));

  const java = normalizeTrace('java', { steps: [step(8), step(9)], out: '',
    skipped: { recordFrom: '8', hit: true, executed: -1 }, sampled: { every: 3, seen: 4 } });
  assert.equal(java.steps[0].gapBefore.skipped, null);
  assert.deepEqual(plain(java.sampling), { every: 3, seen: 4 });

  const plainTrace = normalizeTrace('c', trace(C_CODE, '', 2000));
  assert.ok(!('recordFrom' in plainTrace) && !('sampling' in plainTrace));
  assert.ok(plainTrace.steps.every(item => !('seq' in item) && !item.gapBefore));
});

test('adapter: truncation gap subtracts the skipped prefix and the sampled range', () => {
  const raw = trace(C_CODE, '', 3, { recordFrom: 9, sampleEvery: 2 });
  const normalized = normalizeTrace('c', raw);
  const { recorded, executed } = raw.truncated;
  assert.equal(normalized.steps[recorded].gapBefore.skipped, executed - raw.skipped.executed - raw.sampled.seen);
  assert.deepEqual(Array.from(normalized.steps.slice(0, recorded), item => item.seq), [1, 3, 5]);
  // 옵션이 없으면 예전 계산 (executed − recorded) 그대로
  const old = trace(C_CODE, '', 3);
  assert.equal(normalizeTrace('c', old).steps[3].gapBefore.skipped, old.truncated.executed - old.truncated.recorded);
});

test('player: skipped steps, unreachable start and sampled seq are described', () => {
  const normalized = normalizeTrace('c', trace(C_CODE, '', 2000, { recordFrom: 9, sampleEvery: 4 }));
  const skipped = normalized.recordFrom.skipped;
  const text = player.describe(normalized.steps[0], null, C_CODE.split('\n'), 'c');
  assert.match(text, new RegExp('건너뜀 ' + skipped.toLocaleString() + '단계'));
  assert.match(text, /9번 줄/);
  assert.equal(player.stepLabel(normalized, 1), '2 / ' + normalized.steps.length + ' · 전체 ' + (skipped + 5) + '번째');
  assert.match(player.rangeNote(normalized), /9번 줄부터 기록 · 4단계마다 1개/);

  const missed = normalizeTrace('c', trace(C_CODE, '', 2000, { recordFrom: 'nothere' }));
  assert.match(player.describe(missed.steps[0], null, [], 'c'), /nothere\(\).*한 번도 닿지 않았어요/);

  const java = { steps: [{ seq: 4 }], recordFrom: { target: 'solve', hit: true, skipped: null } };
  assert.equal(player.stepLabel(java, 0), '1 / 1 · 기록 시작 후 4번째');
  assert.equal(player.stepLabel({ steps: [{}, {}] }, 1), '2 / 2');
});

test('options: validation matches the server ranges and empty fields are omitted', () => {
  assert.deepEqual(plain(recordRange.normalize({})), { options: {} });
  assert.deepEqual(plain(recordRange.normalize({ recordFrom: ' ', maxSteps: '', sampleEvery: '1' })), { options: {} });
  assert.deepEqual(plain(recordRange.normalize({ recordFrom: '12', maxSteps: '300', sampleEvery: '5' })).options,
    { recordFrom: 12, maxSteps: 300, sampleEvery: 5 });
  assert.equal(recordRange.normalize({ recordFrom: 'Main.solve' }).options.recordFrom, 'Main.solve');
  for (const bad of [{ recordFrom: '0' }, { recordFrom: 'a b' }, { recordFrom: 'a.b.c' }, { maxSteps: '0' },
    { maxSteps: '5001' }, { maxSteps: '2.5' }, { sampleEvery: '10001' }, { sampleEvery: '-1' }]) {
    assert.ok(recordRange.normalize(bad).error, JSON.stringify(bad));
  }
  assert.equal(recordRange.describe({ recordFrom: 3, maxSteps: 50, sampleEvery: 2 }), '3번 줄부터 · 50단계까지 · 2단계마다 1개');
  assert.equal(recordRange.describe({}), '');
});

test('Java request carries only the options that are set', () => {
  assert.deepEqual(plain(javaRequestBody('c', 's')), { code: 'c', stdin: 's' });
  assert.deepEqual(plain(javaRequestBody('c', 's', { recordFrom: 'solve', maxSteps: 20, sampleEvery: 5 })),
    { code: 'c', stdin: 's', recordFrom: 'solve', maxSteps: 20, sampleEvery: 5 });
});

test('Java client posts the options to /api/java', async () => {
  let sent = null;
  context.location = { protocol: 'http:' };
  context.fetch = async (url, init) => { sent = { url, body: JSON.parse(init.body) }; return { ok: true, json: async () => ({ ok: true }) }; };
  await vm.runInContext('javaTrace', context)('code', '', { recordFrom: 7, sampleEvery: 3 });
  assert.equal(sent.url, '/api/java');
  assert.deepEqual(sent.body, { code: 'code', stdin: '', recordFrom: 7, sampleEvery: 3 });
});
