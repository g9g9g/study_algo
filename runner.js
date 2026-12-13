'use strict';
/* =====================================================================
 *  Python · C 실행을 Web Worker 에서 — 실행 중에도 화면이 멈추지 않고 ■ 중지로 끊을 수 있다
 *
 *  - 워커 소스는 blob 으로 만든다: cinterpFactory(cinterp.js) + cvWorkerMain 의 소스(toString)
 *    → 별도 파일을 importScripts 하지 않아서 file:// 로 열어도 시도할 수 있다
 *  - 워커를 못 만들면(브라우저가 막거나 시작 신호가 안 오면) run() 이 {fallback:true} → 예전처럼 메인 스레드에서 실행
 *  - 중지·강제 타임아웃은 worker.terminate(). 다음 실행 때 새 워커를 만든다
 *    (끊지 않았으면 같은 워커를 계속 써서 Python 엔진을 다시 받지 않는다)
 *  - Python 과 C 는 워커를 따로 쓴다: C 무한 루프를 끊어도 받아 둔 Python 엔진은 그대로
 *  - 단계(step) 데이터는 엔진이 만든 그대로 넘긴다 (형식 변경 없음)
 * ===================================================================== */

// vendor/ 에 받아 둔 Pyodide 가 있으면 그 절대 주소, 없으면 CDN (assets.js — 블롭 워커에도 그대로 넘긴다)
const PYODIDE_INDEX = typeof CvAssets !== 'undefined' ? CvAssets.pyodideBase() : 'https://cdn.jsdelivr.net/pyodide/v0.27.2/full/';
const RUN_HARD_LIMIT_MS = 15000;   // 엔진 자체 제한(8초)이 못 잡는 경우(파이썬 C 수준 긴 호출 등) 강제 종료
const WORKER_HELLO_MS = 5000;      // 워커가 이 시간 안에 시작 신호를 안 보내면 못 쓰는 것으로 보고 메인 스레드로

/* ---------- 워커 안에서 도는 코드: 바깥 변수를 쓰면 안 됨 (toString 으로 옮겨짐) ---------- */
function cvWorkerMain(PY_TRACER_SRC, PYODIDE_URL) {
  let pyP = null;
  const errMsg = e => String((e && e.message) || e);
  const status = (text, kind) => postMessage({ type: 'status', text, kind });

  function loadPy() {
    if (!pyP) {
      pyP = (async () => {
        status('Python 엔진 내려받는 중… (처음 한 번만, 10초 정도)', 'busy');
        if (typeof loadPyodide !== 'function') importScripts(PYODIDE_URL + 'pyodide.js');
        const py = await loadPyodide({ indexURL: PYODIDE_URL });
        py.runPython(PY_TRACER_SRC);
        return py;
      })();
      pyP.catch(() => { pyP = null; });
    }
    return pyP;
  }

  self.onmessage = async ev => {
    const m = ev.data;
    if (m.type === 'preload') {
      try { await loadPy(); postMessage({ type: 'pyready' }); } catch (e) { postMessage({ type: 'pyfail', msg: errMsg(e) }); }
      return;
    }
    if (m.type !== 'run') return;
    try {
      let res;
      if (m.lang === 'c') {
        postMessage({ type: 'started', id: m.id });
        res = CInterp.trace(m.code, m.stdin, m.maxSteps, m.opts || {});
      } else {
        let py;
        try { py = await loadPy(); } catch (e) { postMessage({ type: 'result', id: m.id, engineError: errMsg(e) }); return; }
        postMessage({ type: 'pyready' });
        postMessage({ type: 'started', id: m.id });
        const fn = py.globals.get('run_trace');
        try { res = JSON.parse(fn(m.code, m.stdin, m.maxSteps, m.opts?.recordFrom ?? null, m.opts?.sampleEvery ?? 1)); }
        catch (e) { res = { ok: false, error: { msg: errMsg(e), line: 0 }, steps: [], out: '' }; }
        finally { fn.destroy(); }
      }
      postMessage({ type: 'result', id: m.id, res });
    } catch (e) {
      postMessage({ type: 'result', id: m.id, crash: errMsg(e) });
    }
  };
  postMessage({ type: 'hello' });
}

function cvWorkerSource() {
  return `'use strict';\nconst CInterp = (${cinterpFactory.toString()})();\n` +
    `(${cvWorkerMain.toString()})(${JSON.stringify(CodeVisualizer.python.source)}, ${JSON.stringify(PYODIDE_INDEX)});\n`;
}

/* ---------- 메인 스레드 쪽: 워커 하나를 관리 ---------- */
class CvRunner {
  constructor(name) {
    this.name = name;
    this.w = null;
    this.helloP = null;
    this.pending = null;     // { id, resolve, hooks, timer }
    this.seq = 0;
    this.pyReady = false;
    this.statusPrefix = '';  // 중지 직후 엔진을 다시 받을 때 상태 앞에 붙이는 말 (예: "중지됨 · ")
  }

  /** 이 브라우저에서 워커를 쓸 수 있을 것 같은지 (한 번 실패하면 계속 메인 스레드) */
  static supported() {
    return !CvRunner.broken && typeof Worker === 'function' && typeof Blob === 'function' &&
      typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
  }

  get busy() { return !!this.pending; }

  spawn() {
    if (this.w) return this.w;
    if (!CvRunner.supported()) return null;
    let url = null, w;
    try {
      url = URL.createObjectURL(new Blob([cvWorkerSource()], { type: 'text/javascript' }));
      w = new Worker(url);
    } catch (e) {
      if (url) URL.revokeObjectURL(url);
      CvRunner.broken = true;
      console.warn('[runner] Worker 를 만들 수 없어 메인 스레드에서 실행해요:', e);
      return null;
    }
    this.w = w;
    this.pyReady = false;
    let settle, done = false;
    this.helloP = new Promise(r => { settle = r; });
    const finish = ok => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      settle(ok);
    };
    const fail = why => {
      if (done) return;
      console.warn('[runner] Worker 가 시작되지 않아 메인 스레드에서 실행해요:', why);
      if (this.w === w) { w.terminate(); this.w = null; }
      CvRunner.broken = true;
      finish(false);
    };
    const timer = setTimeout(() => fail('시작 신호 없음'), WORKER_HELLO_MS);
    w.onmessage = ev => {
      if (this.w !== w) return;
      if (ev.data && ev.data.type === 'hello') { finish(true); return; }
      this.onMsg(ev.data);
    };
    w.onerror = ev => {
      if (ev && ev.preventDefault) ev.preventDefault();
      if (!done) { fail((ev && ev.message) || 'error'); return; }
      if (this.w === w) this.crash((ev && ev.message) || '워커 오류');
    };
    return w;
  }

  kill() {
    if (this.w) this.w.terminate();
    this.w = null;
    this.helloP = null;
    this.pyReady = false;
  }

  /** 끝나는 경우: {res} | {fallback} | {stopped} | {timeout} | {crash} | {engineError}
   *  opts: { recordFrom, sampleEvery } — 기록 범위 (없으면 예전과 같음) */
  run(lang, code, stdin, maxSteps, hooks = {}, opts = {}) {
    if (this.pending) return Promise.resolve({ crash: '이미 실행 중이에요' });
    if (!this.spawn()) return Promise.resolve({ fallback: true });
    this.statusPrefix = '';
    const id = ++this.seq;
    return new Promise(resolve => {
      const p = { id, resolve, hooks, timer: null };
      this.pending = p;
      this.helloP.then(ok => {
        if (this.pending !== p) return;                 // 기다리는 사이에 중지됨
        if (!ok || !this.w) { this.pending = null; resolve({ fallback: true }); return; }
        this.w.postMessage({ type: 'run', id, lang, code, stdin, maxSteps, opts });
      });
    });
  }

  /** 실행 중이면 워커를 끝내고 true */
  stop() {
    const p = this.pending;
    if (!p) return false;
    this.finishPending({ stopped: true });
    this.kill();
    return true;
  }

  preloadPy() {
    if (this.pyReady) return Promise.resolve(true);
    if (!this.spawn()) return Promise.resolve(false);
    const w = this.w;
    return this.helloP.then(ok => {
      if (ok && this.w === w && !this.pyReady) w.postMessage({ type: 'preload' });
      return ok;
    });
  }

  finishPending(r) {
    const p = this.pending;
    if (!p) return;
    this.pending = null;
    clearTimeout(p.timer);
    p.resolve(r);
  }

  crash(msg) {
    this.finishPending({ crash: msg });
    this.kill();
  }

  onMsg(m) {
    if (!m) return;
    const p = this.pending;
    switch (m.type) {
      // 다른 워커가 실행 중이면(예: C 실행 중에 Python 엔진 미리받기 끝남) 그쪽 "실행 중…" 표시를 덮지 않는다
      case 'status':
        if (p || !CvRunner.anyBusy()) setStatus(this.statusPrefix + m.text, m.kind || '');
        break;
      case 'pyready':
        if (!this.pyReady) { this.pyReady = true; if (!CvRunner.anyBusy()) setStatus(this.statusPrefix + 'Python 준비 완료', 'ok'); }
        this.statusPrefix = '';
        break;
      case 'pyfail':
        if (!CvRunner.anyBusy()) setStatus(this.statusPrefix + 'Python 엔진 로드 실패 (실행할 때 다시 시도해요)', 'bad');
        this.statusPrefix = '';
        break;
      case 'started':
        if (p && p.id === m.id) {
          p.timer = setTimeout(() => {
            if (this.pending !== p) return;
            this.finishPending({ timeout: true });
            this.kill();
          }, RUN_HARD_LIMIT_MS);
          if (p.hooks.onStart) p.hooks.onStart();
        }
        break;
      case 'result':
        if (p && p.id === m.id) this.finishPending(m);
        break;
    }
  }
}
CvRunner.broken = false;
CvRunner.anyBusy = () => Object.values(RUNNERS).some(r => r.busy);

const RUNNERS = { py: new CvRunner('py'), c: new CvRunner('c') };
