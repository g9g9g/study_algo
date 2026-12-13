'use strict';

globalThis.CodeVisualizer ??= {};
CodeVisualizer.player = (() => {
  function describe(step, previous, lines, language) {
    const { model } = CodeVisualizer;
    const calls = model.calls(step);
    const frame = calls.at(-1);
    const source = (lines[step.line - 1] ?? '').trim();
    const label = name => name.startsWith('new ') ? '<b>' + esc(name.slice(4)) + '</b> 생성자'
      : '함수 <b>' + esc(name) + '()</b>';
    let html = '';
    if (step.gapBefore?.reason === 'recordFrom') {
      const { skipped, target, hit } = step.gapBefore;
      const where = '<b>' + esc(placeName(target)) + '</b>';
      html += hit
        ? '<span class="gapnote">⏩ ' + (skipped == null ? '' : '건너뜀 ' + skipped.toLocaleString() + '단계 · ') +
          '기록 시작 위치(' + where + ')까지는 기록 없이 빠르게 실행했어요. 여기부터 기록이에요.</span><br>'
        : '<span class="gapnote">⏩ 기록 시작 위치(' + where + ')에 한 번도 닿지 않았어요' +
          (skipped == null ? '' : ' (건너뜀 ' + skipped.toLocaleString() + '단계)') + '. 프로그램이 끝난 상태만 보여요.</span><br>';
    } else if (step.gapBefore) {
      const { skipped } = step.gapBefore;
      const count = skipped > 0 ? '중간 ' + skipped.toLocaleString() + '단계는' : '나머지는';
      html += '<span class="gapnote">⏩ 단계가 많아서 ' + count +
        ' 기록하지 않고 실행했어요. 아래는 그 뒤의 상태예요.</span><br>';
    }
    if (frame && previous && !step.gapBefore && calls.length > model.calls(previous).length) {
      html += '📞 ' + label(frame.name) + ' 호출! 새 프레임(변수 공간)이 생겼어요. ';
    }
    if (step.event === 'line') {
      return html + '<b>' + (step.line ?? '?') + '번째 줄</b>을 실행하기 직전이에요 → <code>' + esc(source) + '</code>';
    }
    if (step.event === 'exception') {
      return html + '⚠️ ' + (step.line ?? '?') + '번째 줄에서 예외 발생: <code>' + esc(step.message ?? '') + '</code>';
    }
    if (step.event === 'error') {
      const where = step.line == null ? '실행이 멈췄어요.' : step.line + '번째 줄에서 멈췄어요.';
      return html + '❌ <b>' + where + '</b> <code>' + esc(step.message ?? '') + '</code>';
    }
    if (step.event === 'return') {
      const result = model.summarize(step.returnValue, model.index(step));
      const main = frame && (frame.name === 'main' || frame.name.endsWith('.main'));
      if (!frame || (main && calls.length === 1)) {
        return html + '✅ 프로그램이 끝까지 실행됐어요.' +
          (language === 'c' && step.returnValue ? ' (main 반환값 ' + esc(result) + ')' : '');
      }
      if (!step.returnValue) {
        return html + '↩ ' + label(frame.name) + ' 실행이 끝나요. 이 프레임은 사라지고 호출한 곳으로 돌아가요.';
      }
      return html + '↩ ' + label(frame.name) + '가 값 <code>' + esc(result) +
        '</code>을(를) 돌려주고 끝나요. 이 프레임은 사라져요.';
    }
    return html;
  }

  function output(trace, index) {
    return index === trace.steps.length - 1 ? trace.stdout : trace.stdout.slice(0, trace.steps[index].stdoutEnd);
  }

  /** "12" → "12번 줄", "solve" → "solve()" */
  function placeName(target) {
    return /^\d+$/.test(String(target)) ? target + '번 줄' : target + '()';
  }

  /** 단계 번호 표시. 표본 기록(seq)이면 실제 실행에서 몇 번째 단계인지도 */
  function stepLabel(trace, index) {
    const step = trace.steps[index];
    let text = (index + 1) + ' / ' + trace.steps.length;
    if (step.seq != null) {
      const before = trace.recordFrom ? trace.recordFrom.skipped : 0;
      text += before == null ? ' · 기록 시작 후 ' + step.seq.toLocaleString() + '번째'
        : ' · 전체 ' + (before + step.seq).toLocaleString() + '번째';
    }
    return text;
  }

  /** 상태 표시줄에 붙일 기록 범위 설명 ('' = 옵션 없음) */
  function rangeNote(trace) {
    const parts = [];
    if (trace.recordFrom) {
      parts.push(trace.recordFrom.hit ? placeName(trace.recordFrom.target) + '부터 기록'
        : placeName(trace.recordFrom.target) + '에 닿지 않음');
    }
    if (trace.sampling) parts.push(trace.sampling.every + '단계마다 1개');
    return parts.join(' · ');
  }

  return { describe, output, stepLabel, rangeNote, placeName };
})();

CodeVisualizer.createPlayer = dot => {
  let trace = null, steps = [], codeLines = [], idx = 0, timer = null, viewing = false;

  function show(result, code, highlighted) {
    codeLines = code.split('\n');
    if (!pyPresentTrace(result)) { CodeVisualizer.visual?.detach(); return; }
    // 재생 모드로 전환
    viewing = true;
    $('#py-editor-wrap').classList.add('hidden');
    $('#py-sniphint').classList.add('hidden');
    $('#py-codeview').classList.remove('hidden');
    $('#py-legend').classList.remove('hidden');
    $('#py-player').classList.remove('hidden');
    $('#py-edit').classList.remove('hidden');
    const hlLines = highlighted.split('\n');
    $('#py-codeview').innerHTML = codeLines.map((l, i) =>
      `<div class="cl" data-line="${i + 1}"><span class="ln">${i + 1}</span><span class="mk"></span><span class="src">${hlLines[i] || ' '}</span></div>`).join('');
    $$('#py-codeview .cl').forEach(el => el.addEventListener('click', () => pyJumpToLine(+el.dataset.line)));
    // 줄 번호(.ln)를 누르면 단계 이동 대신 다음 실행의 '여기부터 기록' 시작 줄 지정/해제 (에디터 거터와 같은 동작)
    $$('#py-codeview .cl .ln').forEach(el => {
      el.title = '클릭: 다음 실행은 이 줄부터 기록 (다시 누르면 해제)';
      el.addEventListener('click', event => {
        event.stopPropagation();
        CodeVisualizer.recordRange?.toggleLine(+el.parentNode.dataset.line);
      });
    });
    markRecordLine();
    $('#py-slider').max = steps.length - 1;
    // 자료구조 패널: 실행마다 새 세션, 패널에서 단계로 이동할 때도 같은 pyGo 경로를 쓴다
    CodeVisualizer.visual?.attach(trace, { goTo: i => { pyStop(); pyGo(i); } });
    pyGo(0);
  }

  function pyPresentTrace(result) {
    const error = result.error;
    if (error?.kind === 'fatal' || error?.kind === 'syntax') {
      const syntax = error.kind === 'syntax';
      setStatus(syntax ? '문법 오류' : '실행 실패', 'bad');
      const line = error.line;
      const heading = syntax ? ((line ? line + '번째 줄 ' : '') + '문법(컴파일) 오류<br>') : '';
      const source = syntax && line ? '<br><code>' + esc(codeLines[line - 1] ?? '') + '</code>' : '';
      $('#py-viz').innerHTML = '<div class="errbox"><b>' + heading +
        esc(error.message).replace(/\n/g, '<br>') + source + '</b></div>';
      if (syntax) $('#py-out').textContent = '';
      return false;
    }
    if (!result.steps.length) {
      setStatus('실행할 코드가 없어요', 'bad');
      return false;
    }
    trace = result;
    steps = result.steps;
    const tr = result.truncation;
    const count = tr ? '처음 ' + tr.recorded + '단계 기록 · ' +
      (tr.executed == null ? '나머지는 기록 없이 실행' : '총 ' + tr.executed.toLocaleString() + '단계 실행')
      : result.steps.length + '단계 기록';
    const range = CodeVisualizer.player.rangeNote(result);
    setStatus((error ? '오류로 중단 · ' : '완료 · ') + count + (range ? ' · ' + range : ''), error ? 'bad' : 'ok');
    return true;
  }

  /** 재생 화면 줄 번호에 '여기부터 기록' 표시 (에디터에서 지정한 줄) */
  function markRecordLine() {
    const line = CodeVisualizer.recordRange?.line();
    $$('#py-codeview .cl').forEach(el => el.classList.toggle('rf', +el.dataset.line === line));
  }

  function pyJumpToLine(line) {
    pyStop();
    const n = steps.length;
    for (let k = 1; k <= n; k++) {
      const j = (idx + k) % n;
      if (steps[j].line === line) { pyGo(j); return; }
    }
  }

  function pyAct(a) {
    const n = steps.length;
    if (!n) return;
    if (a === 'play') { timer ? pyStop() : pyPlay(); return; }
    pyStop();
    if (a === 'first') pyGo(0);
    if (a === 'last') pyGo(n - 1);
    if (a === 'next') pyGo(Math.min(n - 1, idx + 1));
    if (a === 'prev') pyGo(Math.max(0, idx - 1));
  }

  function pyPlay() {
    if (idx >= steps.length - 1) pyGo(0);
    $('#py-play').textContent = '⏸ 멈춤';
    const tick = () => {
      if (idx >= steps.length - 1) { pyStop(); return; }
      pyGo(idx + 1);
      timer = setTimeout(tick, +$('#py-speed').value);
    };
    timer = setTimeout(tick, +$('#py-speed').value);
  }

  function pyStop() {
    if (timer) clearTimeout(timer);
    timer = null;
    $('#py-play').textContent = '▶ 재생';
  }

  function pyGo(i, jump = false) {
    idx = i;
    const st = steps[i];
    const prev = i > 0 ? steps[i - 1] : null;

    $$('#py-codeview .cl').forEach(el => el.classList.remove('next', 'prev', 'err', 'ret'));
    if (prev && prev.line && prev.line !== st.line) $(`#py-codeview .cl[data-line="${prev.line}"]`)?.classList.add('prev');
    const cls = (st.event === 'error' || st.event === 'exception') ? 'err' : st.event === 'return' ? 'ret' : 'next';
    const curEl = $(`#py-codeview .cl[data-line="${st.line}"]`);
    if (curEl) { curEl.classList.add(cls); curEl.scrollIntoView({ block: 'nearest' }); }

    $('#py-slider').value = i;
    $('#py-stepno').textContent = CodeVisualizer.player.stepLabel(trace, i);
    $('#py-stepdesc').innerHTML = CodeVisualizer.player.describe(st, prev, codeLines, trace.language);
    const outEl = $('#py-out');
    outEl.textContent = CodeVisualizer.player.output(trace, i);
    outEl.scrollTop = outEl.scrollHeight;
    if (dot.isActive()) {
      dot.render(trace, codeLines.join('\n'), i, jump);
    } else {
      CodeVisualizer.memory.render($('#py-viz'), st, prev, trace.language);
    }
    CodeVisualizer.visual?.update(i);
  }

  function handleKey(e) {
    if (!viewing) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); pyAct('next'); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); pyAct('prev'); }
    else if (e.key === ' ') { e.preventDefault(); pyAct('play'); }
    else if (e.key === 'Home') pyAct('first');
    else if (e.key === 'End') pyAct('last');
  }

  function pyShowEditor() {
    pyStop();
    viewing = false;
    CodeVisualizer.visual?.detach();
    $('#py-editor-wrap').classList.remove('hidden');
    $('#py-sniphint').classList.remove('hidden');
    $('#py-codeview').classList.add('hidden');
    $('#py-legend').classList.add('hidden');
    $('#py-player').classList.add('hidden');
    $('#py-edit').classList.add('hidden');
    $('#py-code').focus();
  }

  function init() {
    window.pyKey = handleKey;
    $('#py-edit').addEventListener('click', pyShowEditor);
    $$('#py-player [data-act]').forEach(button => button.addEventListener('click', () => pyAct(button.dataset.act)));
    $('#py-slider').addEventListener('input', e => { pyStop(); pyGo(+e.target.value); });
    document.addEventListener('cv-record-from', markRecordLine);
    window.addEventListener('resize', () => {
      if (viewing && currentTab === 'py' && !dot.isActive()) CodeVisualizer.memory.drawArrows($('#py-viz'));
    });
  }

  function refresh() {
    if (viewing && steps.length) pyGo(idx, true);
    else if (dot.isActive()) dot.idle();
  }

  return { init, show, refresh, stop: pyStop, showEditor: pyShowEditor };
};
