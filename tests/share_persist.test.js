'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const share = require('../share.js');
const persist = require('../persist.js');

const KOREAN_JAVA = 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("안녕하세요 🌏");\n    }\n}\n';

test('share: Python/C/Java/SQL payloads round-trip compressed and uncompressed (Korean and emoji)', async () => {
  const payloads = [
    { v: 1, t: 'py', l: 'py', c: 'print("한글 출력")\nx = input()\n', i: '홍길동\n' },
    { v: 1, t: 'py', l: 'c', c: '#include <stdio.h>\nint main() { printf("가나다\\n"); return 0; }\n', i: '3 1 4' },
    { v: 1, t: 'py', l: 'java', c: KOREAN_JAVA, i: '' },
    { v: 1, t: 'sql', q: "SELECT ENAME AS 이름 FROM EMP WHERE JOB = '사원';" },
    { v: 1, t: 'sql', q: 'SELECT * FROM T;', s: "CREATE TABLE T(이름 TEXT);\nINSERT INTO T VALUES ('김');" },
  ];
  for (const p of payloads) {
    for (const compress of [true, false]) {
      const token = await share.encode(p, { compress });
      assert.match(token, compress ? /^z\.[A-Za-z0-9_-]+$/ : /^u\.[A-Za-z0-9_-]+$/);
      assert.deepEqual(await share.decode(token), p);
      assert.equal(share.parseHash('#share=' + token), token);
    }
  }
});

test('share: compression makes long code shorter', async () => {
  const code = 'for i in range(10):\n    print(i * i)\n'.repeat(80);
  const z = await share.encode({ v: 1, t: 'py', l: 'py', c: code, i: '' }, { compress: true });
  const u = await share.encode({ v: 1, t: 'py', l: 'py', c: code, i: '' }, { compress: false });
  assert.ok(z.length < u.length / 5, `${z.length} vs ${u.length}`);
});

test('share: base64url handles every byte value and rejects bad characters', () => {
  const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
  const enc = share.b64urlEncode(bytes);
  assert.doesNotMatch(enc, /[+/=]/);
  assert.deepEqual(share.b64urlDecode(enc), bytes);
  assert.throws(() => share.b64urlDecode('ab+c'));
});

test('share: invalid or tampered links are rejected with a message', async () => {
  await assert.rejects(share.decode('x.abc'), /모양/);
  await assert.rejects(share.decode('z.' + 'A'.repeat(40)), /손상/);
  const bad = share.b64urlEncode(new TextEncoder().encode(JSON.stringify({ v: 1, t: 'py', l: 'rust', c: '' })));
  await assert.rejects(share.decode('u.' + bad), /언어/);
  const v2 = share.b64urlEncode(new TextEncoder().encode(JSON.stringify({ v: 2, t: 'py', l: 'py', c: '' })));
  await assert.rejects(share.decode('u.' + v2), /지원하지 않는/);
  const token = await share.encode({ v: 1, t: 'py', l: 'py', c: 'print(1)\n'.repeat(50), i: '' }, { compress: true });
  await assert.rejects(share.decode(token.slice(0, token.length - 10)), /손상/);
  assert.equal(share.parseHash('#other=1'), null);
  assert.equal(share.parseHash('#share=z.ab$'), null);
});

test('share: decompression stops at the size limit (zip bomb)', async () => {
  const huge = new TextEncoder().encode(JSON.stringify({ v: 1, t: 'py', l: 'py', c: 'a'.repeat(3 * 1024 * 1024), i: '' }));
  const cs = new CompressionStream('deflate-raw');
  const buf = new Uint8Array(await new Response(new Blob([huge]).stream().pipeThrough(cs)).arrayBuffer());
  await assert.rejects(share.decode('z.' + share.b64urlEncode(buf)), /너무 커요/);
});

test('share: link length verdicts', () => {
  assert.equal(share.lengthVerdict(500), 'ok');
  assert.equal(share.lengthVerdict(share.WARN_URL + 1), 'warn');
  assert.equal(share.lengthVerdict(share.MAX_URL + 1), 'tooLong');
});

function memStore() {
  const m = new Map();
  return { m, get: k => (m.has(k) ? m.get(k) : null), set: (k, v) => { m.set(k, v); return true; }, del: k => m.delete(k) };
}

function fakeTimers() {
  const q = new Map();
  let id = 0;
  return {
    setTimer: (fn) => { q.set(++id, fn); return id; },
    clearTimer: (t) => q.delete(t),
    run: () => { const fns = [...q.values()]; q.clear(); fns.forEach(f => f()); },
    size: () => q.size,
  };
}

test('persist: debounced save per language, flush writes immediately, unchanged content is not rewritten', () => {
  const store = memStore();
  const t = fakeTimers();
  let state = { lang: 'py', code: 'print(1)', stdin: '' };
  let writes = 0;
  const countingStore = { ...store, set: (k, v) => { writes++; return store.set(k, v); } };
  const p = persist.createPersist({ store: countingStore, getPyState: () => state, setTimer: t.setTimer, clearTimer: t.clearTimer });
  p.changed(); p.changed(); p.changed();
  assert.equal(t.size(), 1, 'only one pending timer');
  assert.equal(store.get('cv-draft-py'), null, 'nothing written before the delay');
  t.run();
  assert.deepEqual(JSON.parse(store.get('cv-draft-py')), { code: 'print(1)', stdin: '' });
  assert.equal(writes, 1);
  p.flush();
  assert.equal(writes, 1, 'same content is not written again');
  state = { lang: 'java', code: 'class Main {}', stdin: '5' };
  p.flush();
  assert.deepEqual(JSON.parse(store.get('cv-draft-java')), { code: 'class Main {}', stdin: '5' });
  assert.deepEqual(p.drafts(), { py: { code: 'print(1)', stdin: '' }, java: { code: 'class Main {}', stdin: '5' } });
});

test('persist: SQL draft, corrupt entries are ignored, storage errors are swallowed', () => {
  const store = memStore();
  store.set('cv-draft-c', '{not json');
  store.set('cv-draft-java', JSON.stringify({ code: 1 }));
  const p = persist.createPersist({ store, getPyState: () => null, getSqlState: () => ({ setup: 'CREATE TABLE 가(x);', sql: 'SELECT 1;' }) });
  assert.deepEqual(p.drafts(), {});
  p.flush();
  assert.deepEqual(p.draft('sql'), { setup: 'CREATE TABLE 가(x);', sql: 'SELECT 1;' });

  const throwing = persist.makeStore(() => { throw new Error('SecurityError'); });
  assert.equal(throwing.get('x'), null);
  assert.equal(throwing.set('x', 'y'), false);
  throwing.del('x');
  const full = persist.makeStore(() => ({ getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('QuotaExceededError'); }, removeItem() {} }));
  const p2 = persist.createPersist({ store: full, getPyState: () => ({ lang: 'py', code: 'x', stdin: '' }) });
  p2.flush();
  assert.deepEqual(p2.drafts(), {});
});

test('assets: CDN versions in assets.js match runner.js fallback and vendor info is used only on matching version', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'assets.js'), 'utf8');
  const make = (vendor, href) => {
    const added = [];
    const ctx = {
      window: { CV_VENDOR: vendor },
      location: new URL(href),
      URL,
      document: { head: { appendChild: s => added.push(s.src) }, createElement: () => ({ remove() {} }) },
      console,
    };
    vm.createContext(ctx);
    vm.runInContext(src + '\nwindow.__A = CvAssets;', ctx);
    return { A: ctx.window.__A, win: ctx.window, added };
  };
  const vendor = { pyodide: { version: '0.27.2', dir: 'vendor/pyodide/' }, sqljs: { version: '1.10.3', dir: 'vendor/sqljs/' } };
  let r = make(null, 'http://localhost:8765/index.html');
  assert.equal(r.A.pyodideBase(), 'https://cdn.jsdelivr.net/pyodide/v0.27.2/full/');
  assert.equal(typeof r.win.loadPyodide, 'function', 'lazy loadPyodide shim is installed');
  r = make(vendor, 'http://localhost:8765/index.html');
  assert.equal(r.A.pyodideBase(), 'http://localhost:8765/vendor/pyodide/');
  assert.equal(r.A.sqljsBase(), 'http://localhost:8765/vendor/sqljs/');
  r = make(vendor, 'file:///C:/code-visualizer/index.html');
  assert.equal(r.A.pyodideBase(), 'https://cdn.jsdelivr.net/pyodide/v0.27.2/full/', 'file:// cannot fetch Pyodide files locally');
  assert.equal(r.A.sqljsBase(), 'file:///C:/code-visualizer/vendor/sqljs/', 'sql.js uses the embedded wasm on file://');
  r = make({ pyodide: { version: '0.26.0', dir: 'vendor/pyodide/' } }, 'http://localhost:8765/');
  assert.equal(r.A.pyodideBase(), 'https://cdn.jsdelivr.net/pyodide/v0.27.2/full/', 'stale vendor version is ignored');

  const runner = fs.readFileSync(path.join(__dirname, '..', 'runner.js'), 'utf8');
  assert.ok(runner.includes("'https://cdn.jsdelivr.net/pyodide/v0.27.2/full/'"), 'runner.js fallback URL matches assets.js');
});
