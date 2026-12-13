'use strict';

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
  async function pyRunMainThread(lang, code, stdin, maxSteps) {
    if (lang === 'c') {
      setStatus('실행 중…', 'busy');
      await new Promise(r => setTimeout(r, 20));
      return CInterp.trace(code, stdin, maxSteps);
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
      return JSON.parse(fn(code, stdin, maxSteps));
    } catch (err) {
      return { ok: false, error: { msg: String(err.message || err), line: 0 }, steps: [], out: '' };
    } finally {
      fn.destroy();
    }
  }

  /** Python · C 실행 → 단계 결과(res). 중지·타임아웃·엔진 실패면 화면을 그리고 null */
  async function pyRunEngine(lang, code, stdin) {
    const maxSteps = lang === 'py' ? CodeVisualizer.python.maxSteps : C_MAX_STEPS;
    if (!CvRunner.supported()) return pyRunMainThread(lang, code, stdin, maxSteps);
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
      });
    } finally {
      clearInterval(ticker);
      activeRunner = null;
      pyStopBtn(false);
    }
    if (r.fallback) return pyRunMainThread(lang, code, stdin, maxSteps);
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

  async function run(language, code, stdin) {
    if (language !== 'java') return pyRunEngine(language, code, stdin);
    setStatus('Java 컴파일 · 실행 중… (몇 초 걸려요)', 'busy');
    return javaTrace(code, stdin);
  }

  return { run, preload: pyPreload, stop: pyStopRun, canStop: () => !!activeRunner?.busy };
};
