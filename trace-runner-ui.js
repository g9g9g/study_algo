'use strict';

/* 기록 범위 옵션 (세 언어 공통, Java /api/java 와 같은 이름·범위)
 *  recordFrom : 줄 번호(1 이상) 또는 함수 이름("solve", "Main.solve") — 여기에 처음 닿을 때부터 기록
 *  maxSteps   : 기록할 단계 수 1 ~ 5000 (비우면 언어별 기본값)
 *  sampleEvery: N 단계마다 1개만 기록 2 ~ 10000 (비우거나 1 이면 모두)
 * 값이 없는 옵션은 아예 넘기지 않는다 → 옵션이 하나도 없으면 예전과 완전히 같은 실행 */
CodeVisualizer.recordRange = (() => {
  const RECORD_FROM = /^(?:[0-9]{1,7}|[A-Za-z_$][\w$]{0,99}(?:\.[A-Za-z_$][\w$]{0,99})?)$/;
  const LIMITS = { maxSteps: 5000, sampleEvery: 10000 };
  const DEFAULT_STEPS = { py: 1000, c: 2000, java: 1000 };
  let hooks = {};

  const blank = v => v == null || String(v).trim() === '';
  function integer(v, min, max) {
    const text = String(v).trim();
    if (!/^\d+$/.test(text)) return null;
    const n = Number(text);
    return n >= min && n <= max ? n : null;
  }

  /** 입력칸 값들 → { options } 또는 { error } */
  function normalize(raw = {}) {
    const options = {};
    if (!blank(raw.recordFrom)) {
      const text = String(raw.recordFrom).trim();
      if (!RECORD_FROM.test(text) || /^0+$/.test(text)) {
        return { error: '기록 시작 위치는 줄 번호(1 이상) 또는 함수 이름(예: <code>solve</code>, <code>Main.solve</code>)으로 적어 주세요.', field: 'recordFrom' };
      }
      options.recordFrom = /^\d+$/.test(text) ? Number(text) : text;
    }
    if (!blank(raw.maxSteps)) {
      const n = integer(raw.maxSteps, 1, LIMITS.maxSteps);
      if (n == null) return { error: `기록 단계 수는 1 ~ ${LIMITS.maxSteps} 사이의 정수로 적어 주세요.`, field: 'maxSteps' };
      options.maxSteps = n;
    }
    if (!blank(raw.sampleEvery)) {
      const n = integer(raw.sampleEvery, 1, LIMITS.sampleEvery);
      if (n == null) return { error: `샘플링 간격은 1 ~ ${LIMITS.sampleEvery} 사이의 정수로 적어 주세요.`, field: 'sampleEvery' };
      if (n > 1) options.sampleEvery = n;
    }
    return { options };
  }

  /** 옵션 → 짧은 설명 (상태 표시줄·요약용). 옵션이 없으면 '' */
  function describe(options = {}) {
    const parts = [];
    if (options.recordFrom != null) {
      parts.push(typeof options.recordFrom === 'number' ? options.recordFrom + '번 줄부터' : options.recordFrom + '() 부터');
    }
    if (options.maxSteps != null) parts.push(options.maxSteps + '단계까지');
    if (options.sampleEvery > 1) parts.push(options.sampleEvery + '단계마다 1개');
    return parts.join(' · ');
  }

  return {
    LIMITS, DEFAULT_STEPS, normalize, describe,
    /** 에디터가 연결한다: provider(lang) → 입력값 { recordFrom, maxSteps, sampleEvery },
     *  line() → 지금 언어의 시작 줄(없으면 null), toggleLine(n) → 시작 줄 지정/해제 (재생 화면 줄 번호 클릭) */
    bind(h) { hooks = h || {}; },
    read: language => normalize((hooks.provider && hooks.provider(language)) || {}),
    line: () => (hooks.line ? hooks.line() : null),
    toggleLine: n => { if (hooks.toggleLine) hooks.toggleLine(n); }
  };
})();

CodeVisualizer.createRunner = () => {
  let activeRunner = null;

  let pyodideP = null;

  function loadPy() {
    if (!pyodideP) {
      pyodideP = (async () => {
        if (typeof loadPyodide !== 'function') throw new Error('Pyodide 스크립트를 불러오지 못했어요 (인터넷 연결 확인)');
        setStatus('Python 엔진 내려받는 중… (처음 한 번만, 10초 정도)', 'busy');
        const py = await loadPyodide();
        py.runPython(CodeVisualizer.python.source);
        setStatus('Python 준비 완료', 'ok');
        return py;
      })();
      pyodideP.catch(() => { pyodideP = null; });
    }
    return pyodideP;
  }

  const C_MAX_STEPS = 2000;

  /** Python 엔진 미리 받기 (워커가 되면 워커에서, 아니면 예전처럼 메인 스레드에서) */
  function pyPreload() {
    const fallback = () => loadPy().catch(() => {});
    if (!CvRunner.supported()) { fallback(); return; }
    RUNNERS.py.preloadPy().then(ok => { if (!ok) fallback(); });
  }

  function pyStopBtn(on) {
    $('#py-stop').classList.toggle('hidden', !on);
    $('#py-run').classList.toggle('hidden', !!on);
  }

  function pyStopRun() {
    if (activeRunner && activeRunner.stop()) pyStopBtn(false);
  }

  function pyShowAbort(title, detail, status) {
    setStatus(status, 'bad');
    $('#py-viz').innerHTML = `<div class="errbox"><b>${title}</b><br>${detail}</div>`;
  }

  function pyShowEngineError(msg) {
    setStatus('Python 엔진 로드 실패', 'bad');
    $('#py-viz').innerHTML = `<div class="errbox"><b>Python 엔진을 불러오지 못했어요.</b><br>인터넷 연결을 확인하고 다시 시도해 주세요.<br><span class="muted">${esc(msg)}</span></div>`;
  }

  /** 예전 방식: 메인 스레드에서 실행 (워커를 못 쓸 때). 실패 화면을 그렸으면 null */
  async function pyRunMainThread(lang, code, stdin, maxSteps, opts = {}) {
    if (lang === 'c') {
      setStatus('실행 중…', 'busy');
      await new Promise(r => setTimeout(r, 20));
      return CInterp.trace(code, stdin, maxSteps, opts);
    }
    let py;
    try {
      py = await loadPy();
    } catch (err) {
      pyShowEngineError(err.message || err);
      return null;
    }
    setStatus('실행 중…', 'busy');
    await new Promise(r => setTimeout(r, 20));
    const fn = py.globals.get('run_trace');
    try {
      return JSON.parse(fn(code, stdin, maxSteps, opts.recordFrom ?? null, opts.sampleEvery ?? 1));
    } catch (err) {
      return { ok: false, error: { msg: String(err.message || err), line: 0 }, steps: [], out: '' };
    } finally {
      fn.destroy();
    }
  }

  /** Python · C 실행 → 단계 결과(res). 중지·타임아웃·엔진 실패면 화면을 그리고 null */
  async function pyRunEngine(lang, code, stdin, options = {}) {
    const maxSteps = options.maxSteps ?? (lang === 'py' ? CodeVisualizer.python.maxSteps : C_MAX_STEPS);
    // 엔진에는 값이 있는 옵션만 (없으면 예전과 같은 호출)
    const opts = {};
    if (options.recordFrom != null) opts.recordFrom = options.recordFrom;
    if (options.sampleEvery > 1) opts.sampleEvery = options.sampleEvery;
    if (!CvRunner.supported()) return pyRunMainThread(lang, code, stdin, maxSteps, opts);
    const runner = RUNNERS[lang];
    activeRunner = runner;
    pyStopBtn(true);
    setStatus(lang === 'py' && !runner.pyReady ? 'Python 엔진 준비 중…' : '실행 준비 중…', 'busy');
    let ticker = null;
    let r;
    try {
      r = await runner.run(lang, code, stdin, maxSteps, {
        onStart() {
          const t0 = Date.now();
          const tick = () => setStatus(`실행 중… ${Math.floor((Date.now() - t0) / 1000)}초 · ■ 중지(Esc)로 멈출 수 있어요`, 'busy');
          tick();
          ticker = setInterval(tick, 1000);
        },
      }, opts);
    } finally {
      clearInterval(ticker);
      activeRunner = null;
      pyStopBtn(false);
    }
    if (r.fallback) return pyRunMainThread(lang, code, stdin, maxSteps, opts);
    // 워커를 끝냈으면 Python 엔진은 새 워커로 다시 받아 둔다 (상태 표시줄에는 멈춘 이유를 남긴 채로)
    const repreload = why => { if (lang === 'py') { RUNNERS.py.statusPrefix = why + ' · '; pyPreload(); } };
    const pyNote = lang === 'py' ? '<br><span class="muted">Python 엔진은 새로 준비해요 (다시 내려받느라 몇 초 걸릴 수 있어요).</span>' : '';
    if (r.stopped) {
      pyShowAbort('⏹ 실행을 중지했어요.', '중간에 멈춰서 기록된 단계는 없어요. 코드나 입력값을 고친 뒤 다시 <b>▶ 시각화 실행</b>을 눌러 주세요.' + pyNote, '중지됨');
      repreload('중지됨');
      return null;
    }
    if (r.timeout) {
      pyShowAbort(`⏱ ${RUN_HARD_LIMIT_MS / 1000}초 안에 끝나지 않아서 강제로 멈췄어요.`,
        '무한 루프이거나, 한 번의 호출이 아주 오래 걸리는 코드예요 (예: <code>sum(range(10**10))</code>). 작은 입력으로 다시 해 보세요.' + pyNote, '시간 초과로 중지');
      repreload('시간 초과로 중지');
      return null;
    }
    if (r.engineError) { pyShowEngineError(r.engineError); return null; }
    if (r.crash) {
      pyShowAbort('실행 엔진에 문제가 생겼어요.', esc(r.crash) + pyNote, '실행 실패');
      repreload('실행 실패');
      return null;
    }
    return r.res;
  }

  /** options 를 안 주면 에디터의 기록 범위 입력값을 읽는다. 입력값이 잘못됐으면 안내를 그리고 null */
  async function run(language, code, stdin, options) {
    let opts = options;
    if (opts === undefined) {
      const read = CodeVisualizer.recordRange.read(language);
      if (read.error) {
        pyShowAbort('⏩ 기록 범위 설정을 확인해 주세요.', read.error, '기록 범위 설정 오류');
        return null;
      }
      opts = read.options;
    }
    if (language !== 'java') return pyRunEngine(language, code, stdin, opts);
    setStatus('Java 컴파일 · 실행 중… (몇 초 걸려요)', 'busy');
    return javaTrace(code, stdin, opts);
  }

  return { run, preload: pyPreload, stop: pyStopRun, canStop: () => !!activeRunner?.busy };
};
