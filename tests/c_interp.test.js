'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { TextDecoder, TextEncoder } = require('node:util');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const context = vm.createContext({ TextDecoder, TextEncoder });
for (const filename of ['cinterp.js', 'cview.js']) {
  const source = fs.readFileSync(path.join(root, filename), 'utf8');
  vm.runInContext(source, context, { filename });
}
const examples = Array.from(vm.runInContext('C_EXAMPLES', context));
const trace = vm.runInContext('CInterp.trace', context);

const outputs = new Map([
  ['포인터 기초 — swap 함수', 'x=20, y=10\n'],
  ['배열과 포인터 연산 (정처기 단골)', '10\n30\n21\n40\n'],
  ['버블 정렬', '1 2 5 6 9 '],
  ['재귀 — 팩토리얼 (호출 스택)', '24\n'],
  ['static 변수 (정처기 단골)', '11\n21\n31\n'],
  ['문자열 뒤집기 (char 배열)', 'OLLEH\n'],
  ['구조체 배열과 -> 연산자', '평균: 83\n'],
  ['2차원 배열', '대각선 합: 15\n'],
  ['연결 리스트 (malloc)', '10 20 30 '],
  ['이진 탐색 트리 (malloc, 재귀)', '4\n'],
  ['BFS — 인접 행렬 그래프', '0 1 2 3 4 '],
  ['재귀 — 피보나치 (호출 트리)', '3\n'],
  ['DFS — 재귀 그래프 탐색', '0 1 3 4 2 '],
  ['switch 의 break 빠짐 (fall-through)', '5\n'],
  ['입력 받기 (scanf)', '합계: 14, 평균: 2.80\n'],
]);

test('Every C example has an output snapshot', () => {
  assert.deepEqual(examples.map(({ name }) => name).sort(), [...outputs.keys()].sort());
});

for (const { name, code, stdin } of examples) {
  test(name, () => {
    const result = trace(code, stdin, 2000);
    assert.equal(result.ok, true, result.error?.msg);
    assert.equal(result.error, null);
    assert.equal(result.out, outputs.get(name));
  });
}
