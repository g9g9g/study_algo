'use strict';

// C 인터프리터 정확도·성능 (7번 과제): 64비트 정수, 메모리 함수, 할당 조회, 구역 성장, 바이트 단위 stdin
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { TextDecoder, TextEncoder } = require('node:util');
const vm = require('node:vm');

const context = vm.createContext({ TextDecoder, TextEncoder });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'cinterp.js'), 'utf8'), context, { filename: 'cinterp.js' });
const trace = vm.runInContext('CInterp.trace', context);

const H = '#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n';
function run(body, stdin = '', maxSteps = 2000) {
  const r = trace(H + body, stdin, maxSteps);
  assert.doesNotThrow(() => JSON.stringify(r), 'trace() 결과에 BigInt 가 새어 나오면 안 됨');
  return r;
}
function ok(body, stdin, maxSteps) {
  const r = run(body, stdin, maxSteps);
  assert.equal(r.ok, true, r.error && r.error.msg);
  return r;
}
function timed(fn) {
  const t0 = process.hrtime.bigint();
  const r = fn();
  return [r, Number(process.hrtime.bigint() - t0) / 1e6];
}

/* ---------- (1) long / long long ---------- */
test('long long: 2^53 넘는 곱·합·나눗셈·나머지가 정확', () => {
  const r = ok(`int main() {
    long long a = 1000000007LL * 1000000007LL;
    long long f = 1;
    for (int i = 1; i <= 20; i++) f *= i;
    long long s = 0;
    for (int i = 0; i < 10; i++) s += 922337203685477580LL;
    long long q = 9007199254740993LL;
    printf("%lld %lld %lld %lld %lld\\n", a, f, s, q, q % 1000000007LL);
    printf("%lld %lld %lld\\n", a / 3, -a / 7, -a % 7);
    return 0;
}`);
  assert.equal(r.out, '1000000014000000049 2432902008176640000 9223372036854775800 9007199254740993 191690600\n' +
    '333333338000000016 -142857144857142864 -1\n');
});

test('long long: 부호 있는 오버플로와 unsigned 64비트 래핑', () => {
  const r = ok(`int main() {
    long long mx = LLONG_MAX;
    long long w = mx + 1;
    unsigned long long u = 0;
    u -= 1;
    unsigned long long v = 18446744073709551615ULL;
    v += 2;
    long long neg = -1;
    unsigned long long cast = (unsigned long long)neg;
    printf("%lld %lld %llu %llu %llu %llx\\n", w, LLONG_MIN, u, v, cast, u);
    printf("%d %d\\n", (int)(u > 0), (int)(neg < 0));
    return 0;
}`);
  assert.equal(r.out, '-9223372036854775808 -9223372036854775808 18446744073709551615 1 18446744073709551615 ffffffffffffffff\n1 1\n');
});

test('long long: 비트 연산·시프트·++/--·int 로 자르기', () => {
  const r = ok(`int main() {
    long long b = 1LL << 62;
    long long x = b | 12345;
    long long y = x ^ b;
    long long z = ~0LL;
    long long c = 9007199254740992LL;
    c++; c++; c--;
    int low = (int)(1LL << 32 | 7);
    unsigned int ui = (unsigned int)(-1LL);
    printf("%lld %lld %lld %lld %lld %d %u %lld\\n", b, x, y, z, c, low, ui, b >> 61);
    return 0;
}`);
  assert.equal(r.out, '4611686018427387904 4611686018427400249 12345 -1 9007199254740993 7 4294967295 2\n');
});

test('long long: 변수 칸·반환값 그림에도 정확한 값이 문자열로 들어감', () => {
  const r = ok(`long long big(void) { return 1000000007LL * 1000000007LL; }
int main() {
    long long v = big();
    return 0;
}`);
  const shown = r.steps.flatMap(s => s.frames).filter(f => f.name === 'main').flatMap(f => f.vars).find(v => v.name === 'v' && v.val.v !== '?');
  assert.ok(shown, 'main 의 v 가 값과 함께 보이는 단계');
  assert.equal(shown.val.v, '1000000014000000049');
  const retStep = r.steps.find(s => s.event === 'return' && s.ret && s.ret.v === '1000000014000000049');
  assert.ok(retStep, 'big() 의 반환값 단계');
});

test('long long: scanf %lld · atoll · llabs · switch', () => {
  const r = ok(`int main() {
    long long x, y;
    scanf("%lld %lld", &x, &y);
    long long z = atoll("-9223372036854775807");
    switch (x % 10) { case 3: printf("three "); break; default: printf("other "); }
    printf("%lld %lld %lld %lld\\n", x + y, x * 3, z, llabs(z));
    return 0;
}`, '9007199254740993 9223372036854775000');
  assert.equal(r.out, 'three -9214364837600035623 27021597764222979 -9223372036854775807 9223372036854775807\n');
});

test('long long: 배열 인덱스·포인터 연산·sizeof 결과와 섞어 써도 동작', () => {
  const r = ok(`int main() {
    int a[5] = {10, 20, 30, 40, 50};
    long long i = 3;
    int *p = a + i;
    long long n = sizeof(a) / sizeof(a[0]);
    long long sum = 0;
    for (long long k = 0; k < n; k++) sum += a[k];
    printf("%d %d %lld %lld %d\\n", a[i], *p, n, sum, (int)(p - a));
    return 0;
}`);
  assert.equal(r.out, '40 40 5 150 3\n');
});

/* ---------- (2) memset / memcpy / memmove ---------- */
test('memset(dp, -1, 4MB) 세 번이 빠르고 값이 맞음', () => {
  const [r, ms] = timed(() => ok(`int dp[1001][1001];
int main() {
    memset(dp, -1, sizeof(dp));
    memset(dp, 0, sizeof(dp));
    memset(dp, -1, sizeof(dp));
    printf("%d %d %d\\n", dp[0][0], dp[500][500], dp[1000][1000]);
    return 0;
}`));
  assert.equal(r.out, '-1 -1 -1\n');
  assert.ok(ms < 500, `memset 이 너무 느림: ${ms.toFixed(0)}ms (예전 약 2900ms)`);
});

test('memcpy · memmove(겹치는 구간) · memcmp', () => {
  const r = ok(`int main() {
    int a[6] = {1, 2, 3, 4, 5, 6};
    int b[6];
    memcpy(b, a, sizeof(a));
    memmove(a + 1, a, 4 * sizeof(int));
    char s[8] = "abcdef";
    memmove(s, s + 2, 4);
    printf("%d %d %d %d %d %d | %d %s | %d %d\\n", a[0], a[1], a[2], a[3], a[4], a[5], b[5], s,
           memcmp(a, b, sizeof(int)), memcmp(a, b, 2 * sizeof(int)) < 0);
    return 0;
}`);
  assert.equal(r.out, '1 1 2 3 4 6 | 6 cdefef | 0 1\n');
});

test('memset 이 배열 범위를 넘으면 예전처럼 잘못된 메모리 접근 오류', () => {
  const r = run(`int main() {
    char *p = malloc(8);
    memset(p, 0, 100);
    return 0;
}`);
  assert.equal(r.ok, false);
  assert.match(r.error.msg, /잘못된 메모리 접근/);
});

/* ---------- (3) 할당 조회 · free 정리 ---------- */
test('malloc 1만 번 (연결 리스트) 이 빠름', () => {
  const code = `typedef struct Node { int v; struct Node *next; } Node;
int main() {
    Node *head = NULL;
    for (int i = 0; i < 10000; i++) {
        Node *n = (Node *)malloc(sizeof(Node));
        n->v = i;
        n->next = head;
        head = n;
    }
    long long sum = 0;
    for (Node *p = head; p != NULL; p = p->next) sum += p->v;
    printf("%lld\\n", sum);
    return 0;
}`;
  // 실행 자체의 속도를 보려고 기록 단계는 짧게 (단계 그림 비용 제외)
  const [r, ms] = timed(() => ok(code, '', 10));
  assert.equal(r.out, '49995000\n');
  assert.ok(ms < 800, `malloc 1만 번이 너무 느림: ${ms.toFixed(0)}ms (예전 약 1300ms)`);
});

test('free 한 블록은 힙 그림에서 빠지고, 해제 후 접근·double free 는 예전처럼 잡힘', () => {
  const r = ok(`int main() {
    int *keep = malloc(sizeof(int));
    *keep = 7;
    for (int i = 0; i < 2000; i++) { int *t = malloc(16); t[0] = i; free(t); }
    return 0;
}`, '', 100000);
  const last = r.steps[r.steps.length - 1];
  assert.equal(last.heap.length, 1, '살아 있는 블록(keep)만 남아야 함');
  assert.equal(last.heap[0].val.v, '7');

  const uaf = run('int main() { int *p = malloc(4); *p = 1; free(p); return *p; }');
  assert.match(uaf.error.msg, /free\(\)로 이미 해제한 메모리/);
  const df = run('int main() { int *p = malloc(4); free(p); free(p); return 0; }');
  assert.match(df.error.msg, /double free/);
  const bad = run('int main() { int x; free(&x); return 0; }');
  assert.match(bad.error.msg, /malloc 으로 받은 주소만/);
});

test('realloc 은 내용을 옮기고 예전 블록은 해제됨', () => {
  const r = ok(`int main() {
    int *a = malloc(3 * sizeof(int));
    for (int i = 0; i < 3; i++) a[i] = i + 1;
    int *old = a;
    a = realloc(a, 100 * sizeof(int));
    a[99] = 5;
    printf("%d %d %d %d\\n", a[0], a[2], a[99], old != a);
    return 0;
}`);
  assert.equal(r.out, '1 3 5 1\n');
  assert.equal(r.steps[r.steps.length - 1].heap.length, 1);
});

/* ---------- (4) 필요한 만큼 늘어나는 메모리 구역 ---------- */
test('큰 전역 배열(32MB 가까이)·큰 malloc·깊은 재귀가 늘어난 구역에서 동작', () => {
  const r = ok(`int g[8000000];
int depth(int n) { int pad[64]; pad[0] = n; return n == 0 ? 0 : 1 + depth(n - 1) + pad[0] - n; }
int main() {
    g[0] = 1; g[7999999] = 2;
    char *h = malloc(20 * 1024 * 1024);
    h[20 * 1024 * 1024 - 1] = 'z';
    char local[100000];
    local[99999] = 'q';
    printf("%d %d %c %c %d\\n", g[0], g[7999999], h[20 * 1024 * 1024 - 1], local[99999], depth(250));
    return 0;
}`, '', 50);
  assert.equal(r.out, '1 2 z q 250\n');
});

test('구역 한도를 넘으면 예전과 같은 오류 문구', () => {
  assert.match(run('int g[9000000]; int main() { return 0; }').error.msg, /전역 메모리가 부족/);
  assert.match(run('int main() { char *p = malloc(30 * 1024 * 1024); return 0; }').error.msg, /malloc 할 메모리가 부족/);
  assert.match(run('int f(int n) { char big[100000]; big[0] = 1; return f(n + 1); } int main() { return f(0); }').error.msg, /스택 오버플로|재귀 호출이 너무 깊/);
});

/* ---------- (5) 바이트 단위 stdin ---------- */
test('getchar 는 UTF-8 바이트 단위 — 한글을 putchar 로 그대로 되돌림', () => {
  const r = ok(`int main() {
    int c, n = 0;
    while ((c = getchar()) != EOF) { n++; putchar(c); }
    printf("\\n%d\\n", n);
    return 0;
}`, '가나a');
  assert.equal(r.out, '가나a\n7\n');
});

test('getchar 첫 바이트 값 · scanf %s / fgets 에 한글', () => {
  const r = ok(`int main() {
    int c = getchar();
    char w[32], line[64];
    scanf("%s", w);
    getchar();
    fgets(line, 64, stdin);
    printf("%d %s %d [%s]\\n", c, w, (int)strlen(w), line);
    return 0;
}`, '한글 단어\n둘째 줄\n');
  // '한' = ED 95 9C → getchar 가 0xED(237) 만 읽고, 남은 두 바이트 + '글'(3바이트) = 5바이트가 %s 로 들어감.
  // 다음 getchar 는 공백, fgets 는 같은 줄의 나머지 "단어\n" (예전에는 getchar 가 UTF-16 값 54620, strlen 3)
  assert.match(r.out, /^237 /);
  assert.match(r.out, /글 5 \[단어\n\]\n$/);
});
