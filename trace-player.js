'use strict';

globalThis.CodeVisualizer ??= {};
CodeVisualizer.player = (() => {
  function gapBefore(step, previous) {
    return step.gapBefore ?? (previous?.seq != null && step.seq > previous.seq + 1
      ? { skipped: step.seq - previous.seq - 1 } : null);
  }

  function stageIndex(value, count) {
    const number = Number(value);
    return Number.isInteger(number) && number >= 1 && number <= count ? number - 1 : null;
  }

  function nextLineIndex(steps, index, line) {
    for (let offset = 1; offset <= steps.length; offset++) {
      const candidate = (index + offset) % steps.length;
      if (steps[candidate].line === line) return candidate;
    }
    return null;
  }

  function changedBindings(step, previous) {
    if (!previous || gapBefore(step, previous)) return [];
    const { model } = CodeVisualizer;
    const oldFrames = new Map(previous.frames.map(frame => [frame.id, frame]));
    let before, after;
    const changes = [];
    for (const frame of [...step.frames].reverse()) {
      const oldFrame = oldFrames.get(frame.id);
      if (!oldFrame) continue;
      const bindings = new Map(oldFrame.vars.map(binding => [binding.name, binding]));
      for (const binding of frame.vars) {
        const old = bindings.get(binding.name);
        if (!old || old.address !== binding.address) continue;
        if (old.value.tag === 'reference' || binding.value.tag === 'reference') {
          before ??= model.index(previous);
          after ??= model.index(step);
        }
        const from = model.summarize(old.value, before);
        const to = model.summarize(binding.value, after);
        if (from !== to) changes.push({ frame: frame.name, name: binding.name, from, to });
      }
    }
    return changes;
  }

  /** Bindings that did not exist at the previous recorded step (new local, new call's parameters).
   *  The memory view marks these as changed too, so the step summary lists them. */
  function createdBindings(step, previous) {
    if (!previous || gapBefore(step, previous)) return [];
    const { model } = CodeVisualizer;
    const oldFrames = new Map(previous.frames.map(frame => [frame.id, frame]));
    let after;
    const created = [];
    for (const frame of [...step.frames].reverse()) {
      const old = new Map((oldFrames.get(frame.id)?.vars ?? []).map(binding => [binding.name, binding]));
      for (const binding of frame.vars) {
        const prior = old.get(binding.name);
        if (prior && prior.address === binding.address) continue;
        if (binding.value.tag === 'reference') after ??= model.index(step);
        created.push({ frame: frame.name, name: binding.name, to: model.summarize(binding.value, after) });
      }
    }
    return created;
  }

  function describe(step, previous, lines, language) {
    const { model } = CodeVisualizer;
    const calls = model.calls(step);
    const frame = calls.at(-1);
    const source = (lines[step.line - 1] ?? '').trim();
    const label = name => name.startsWith('new ') ? '<b>' + esc(name.slice(4)) + '</b> 생성자'
      : '함수 <b>' + esc(name) + '()</b>';
    let gapNote = '', change = '';
    const gap = gapBefore(step, previous);
    const split = (next = '—') => gapNote +
      '<div><b>방금 바뀐 것</b> · ' + (change || (gap ? '기록 생략 구간의 변화는 확인할 수 없어요.' : '기록에서 확인된 변화 없음')) +
      '</div><div><b>다음 실행 줄</b> · ' + next + '</div>';
    if (gap?.reason === 'recordFrom') {
      const { skipped, target, hit } = gap;
      const where = '<b>' + esc(placeName(target)) + '</b>';
      gapNote = hit
        ? '<span class="gapnote">⏩ ' + (skipped == null ? '' : '건너뜀 ' + skipped.toLocaleString() + '단계 · ') +
          '기록 시작 위치(' + where + ')까지는 기록 없이 빠르게 실행했어요. 여기부터 기록이에요.</span><br>'
        : '<span class="gapnote">⏩ 기록 시작 위치(' + where + ')에 한 번도 닿지 않았어요' +
          (skipped == null ? '' : ' (건너뜀 ' + skipped.toLocaleString() + '단계)') + '. 프로그램이 끝난 상태만 보여요.</span><br>';
    } else if (gap) {
      const { skipped } = gap;
      const count = skipped > 0 ? '중간 ' + skipped.toLocaleString() + '단계는' : '나머지는';
      gapNote = '<span class="gapnote">⏩ 기록 생략 · ' + count +
        ' 기록하지 않고 실행했어요. 아래는 그 뒤의 상태예요.</span><br>';
    }
    const priorCalls = previous ? model.calls(previous) : [];
    if (frame && previous && !gap && calls.length > priorCalls.length &&
        priorCalls.every((prior, index) => prior.id === calls[index].id)) {
      change += '📞 ' + label(frame.name) + ' 호출. 새 프레임(변수 공간)이 생겼어요. ';
    }
    const changes = [...changedBindings(step, previous), ...createdBindings(step, previous)];
    if (changes.length) {
      change += changes.slice(0, 4).map(({ frame, name, from, to }) =>
        '<code>' + esc(name) + '</code> (' + esc(frame) + ') ' + (from === undefined
          ? '새 값 <code>' + esc(to) + '</code>'
          : '<code>' + esc(from) + '</code> → <code>' + esc(to) + '</code>')).join(' · ');
      if (changes.length > 4) change += ' · 외 ' + (changes.length - 4) + '개';
      change += ' ';
    }
    if (step.event === 'line') {
      return split('<b>' + (step.line ?? '?') + '번째 줄</b> → <code>' + esc(source) + '</code>');
    }
    if (step.event === 'exception') {
      change += '⚠️ ' + (step.line ?? '?') + '번째 줄에서 예외 발생: <code>' + esc(step.message ?? '') + '</code>';
      return split();
    }
    if (step.event === 'error') {
      const where = step.line == null ? '실행이 멈췄어요.' : step.line + '번째 줄에서 멈췄어요.';
      change += '❌ <b>' + where + '</b> <code>' + esc(step.message ?? '') + '</code>';
      return split();
    }
    if (step.event === 'return') {
      const result = model.summarize(step.returnValue, model.index(step));
      const main = frame && (frame.name === 'main' || frame.name.endsWith('.main'));
      if (!frame || (main && calls.length === 1)) {
        change += '✅ 프로그램이 끝까지 실행됐어요.' +
          (language === 'c' && step.returnValue ? ' (main 반환값 ' + esc(result) + ')' : '');
        return split();
      }
      if (!step.returnValue) {
        change += '↩ ' + label(frame.name) + ' 실행이 끝나요. 이 프레임은 사라지고 호출한 곳으로 돌아가요.';
        return split();
      }
      change += '↩ ' + label(frame.name) + '가 값 <code>' + esc(result) +
        '</code>을(를) 돌려주고 끝나요. 이 프레임은 사라져요.';
      return split();
    }
    return split();
  }

  function output(trace, index) {
    return index === trace.steps.length - 1 ? trace.stdout : trace.stdout.slice(0, trace.steps[index].stdoutEnd);
  }

  function outputState(trace, index, previousIndex = -1) {
    const step = trace.steps[index];
    const text = output(trace, index);
    const error = step.event === 'error' || step.event === 'exception'
      ? step.message || '실행 중 오류가 발생했어요.'
      : index === trace.steps.length - 1 ? trace.error?.message ?? '' : '';
    const hasNewOutput = index > previousIndex &&
      text.length > (previousIndex < 0 ? 0 : output(trace, previousIndex).length);
    return { text, error, hasNewOutput };
  }

  function outputPreview(text, error) {
    if (error) return error.split(/\r?\n/, 1)[0];
    const end = text.endsWith('\n') ? text.length - 1 : text.length;
    const lastBreak = end > 0 ? text.lastIndexOf('\n', end - 1) : -1;
    const earlierBreak = lastBreak > 0 ? text.lastIndexOf('\n', lastBreak - 1) : -1;
    return text.slice(earlierBreak + 1, end).replace(/\r\n/g, '\n').replace(/\r$/, '');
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

  /** Whether a page-wide playback shortcut may act on a key pressed while `target` has focus.
   *  Text fields, selects, sliders and tabs keep their own keys; buttons keep Space (it presses them). */
  function shortcutTarget(target, key, region = null) {
    if (!target?.closest) return true;
    if (target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="slider"], [role="tab"]')) return false;
    if (key === ' ' && target !== region && target.closest('button, a[href], summary, [role="button"]')) return false;
    return true;
  }

  return { describe, output, outputState, outputPreview, stepLabel, rangeNote, placeName, gapBefore, stageIndex, nextLineIndex, changedBindings, createdBindings, shortcutTarget };
})();

CodeVisualizer.createPlayer = dot => {
  let trace = null, steps = [], codeLines = [], idx = 0, timer = null, viewing = false, errorLine = null;

  let outputIndex = -1, unreadOutput = false;

  function paintOutput({ text = '', error = '', hasNewOutput = false } = {}) {
    const body = $('#py-out-body');
    const preview = $('#py-out-preview');
    const status = $('#py-out-status');
    const content = (text && error ? text.replace(/\n?$/, '\n\n') : text) +
      (error ? '⚠ 오류 · ' + error : '');
    if (body.textContent !== content) {
      const follow = body.scrollHeight - body.scrollTop - body.clientHeight < 2;
      body.textContent = content;
      if (follow || error) body.scrollTop = body.scrollHeight;
    }
    preview.textContent = CodeVisualizer.player.outputPreview(text, error) || (text ? '빈 줄 출력' : '아직 출력이 없어요.');
    if (hasNewOutput && body.classList.contains('hidden')) unreadOutput = true;
    const label = error ? '⚠ 오류' : unreadOutput ? '새 출력' : '';
    if (status.textContent !== label) status.textContent = label;
    body.closest('.console').classList.toggle('has-error', Boolean(error));
  }

  function show(result, code, highlighted) {
    outputIndex = -1;
    unreadOutput = false;
    codeLines = code.split('\n');
    if (!pyPresentTrace(result)) { CodeVisualizer.visual?.detach(); return; }
    // 재생 모드로 전환
    viewing = true;
    $('#py-editor-wrap').classList.add('hidden');
    $('#py-code-help').classList.add('hidden');
    $('#py-sniphint').classList.add('hidden');
    $('#py-codeview').classList.remove('hidden');
    $('#py-legend').classList.remove('hidden');
    $('#py-player').classList.remove('hidden');
    $('#py-edit').classList.remove('hidden');
    const hlLines = highlighted.split('\n');
    $('#py-codeview').innerHTML = codeLines.map((l, i) =>
      `<div class="cl" data-line="${i + 1}" role="button" tabindex="${i === 0 ? 0 : -1}"><span class="ln">${i + 1}</span><span class="mk"></span><span class="src">${hlLines[i] || ' '}</span></div>`).join('');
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
    $('#py-step-target').max = steps.length;
    $('#py-step-target').value = '';
    const gaps = steps.flatMap((step, i) => CodeVisualizer.player.gapBefore(step, steps[i - 1]) ? [i] : []);
    $('#py-gap-track').innerHTML = gaps.map(i => `<i style="left:${i / Math.max(1, steps.length - 1) * 100}%"></i>`).join('');
    $('#py-gap-key').classList.toggle('hidden', !gaps.length);
    // 자료구조 패널: 실행마다 새 세션, 패널에서 단계로 이동할 때도 같은 pyGo 경로를 쓴다
    CodeVisualizer.visual?.attach(trace, { goTo: i => moveTo(i) });
    pyGo(0);
  }

  function pyPresentTrace(result) {
    const error = result.error;
    if (error?.kind === 'fatal' || error?.kind === 'syntax') {
      const syntax = error.kind === 'syntax';
      errorLine = error.line;
      const where = syntax && errorLine ? errorLine + '번째 줄 · ' : '';
      const source = where ? '<br><code>' + esc(codeLines[errorLine - 1] ?? '') + '</code>' : '';
      setStatus(where + (syntax ? '문법(컴파일) 오류' : '실행 실패'), 'bad',
        esc(error.message).replace(/\n/g, '<br>') + source);
      $('#py-fix-code').classList.toggle('hidden', !syntax);
      paintOutput({ error: error.message || '실행 실패' });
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
    setStatus((error ? '오류로 중단 · ' : '기록 완료 · ') + count + (range ? ' · ' + range : ''),
      error ? 'bad' : 'ok', error ? esc(error.message ?? '') : '');
    return true;
  }

  /** 재생 화면 줄 번호에 '여기부터 기록' 표시 (에디터에서 지정한 줄) */
  function markRecordLine() {
    const line = CodeVisualizer.recordRange?.line();
    $$('#py-codeview .cl').forEach(el => el.classList.toggle('rf', +el.dataset.line === line));
  }

  function pyJumpToLine(line) {
    pyStop();
    const next = CodeVisualizer.player.nextLineIndex(steps, idx, line);
    if (next !== null) moveTo(next);
    else announce(line + '번째 줄의 기록된 단계가 없어요.');
  }

  function moveTo(index) {
    pyStop();
    pyGo(index);
    const step = steps[index];
    const description = [...$('#py-stepdesc').children].filter(node => node.textContent)
      .map(node => node.textContent.trim()).join('. ');
    announce($('#py-stepno').textContent + (step.line ? ' · ' + step.line + '번째 줄' : '') + '. ' + description);
  }

  function pyAct(a) {
    const n = steps.length;
    if (!n) return;
    if (a === 'play') { timer ? pyStop() : pyPlay(); return; }
    if (a === 'first') moveTo(0);
    if (a === 'last') moveTo(n - 1);
    if (a === 'next') moveTo(Math.min(n - 1, idx + 1));
    if (a === 'prev') moveTo(Math.max(0, idx - 1));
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

    $$('#py-codeview .cl').forEach(el => {
      el.classList.remove('next', 'prev', 'err', 'ret');
      el.removeAttribute('aria-current');
    });
    if (prev?.event === 'line' && prev.line && prev.line !== st.line && !CodeVisualizer.player.gapBefore(st, prev)) $(`#py-codeview .cl[data-line="${prev.line}"]`)?.classList.add('prev');
    const cls = (st.event === 'error' || st.event === 'exception') ? 'err' : st.event === 'return' ? 'ret' : 'next';
    const curEl = $(`#py-codeview .cl[data-line="${st.line}"]`);
    if (curEl) {
      curEl.classList.add(cls);
      curEl.setAttribute('aria-current', 'location');
      const codeview = $('#py-codeview');
      const view = codeview.getBoundingClientRect(), row = curEl.getBoundingClientRect();
      if (row.top < view.top) codeview.scrollTop += row.top - view.top;
      else if (row.bottom > view.bottom) codeview.scrollTop += row.bottom - view.bottom;
    }

    $('#py-slider').value = i;
    $('#py-stepno').textContent = (i + 1) + ' / ' + steps.length + '단계';
    const label = CodeVisualizer.player.stepLabel(trace, i);
    const sequence = $('#py-step-seq');
    sequence.textContent = label.split(' · ')[1] ?? '';
    sequence.classList.toggle('hidden', !sequence.textContent);
    $('#py-slider').setAttribute('aria-valuetext', label +
      (CodeVisualizer.player.gapBefore(st, prev) ? ' · 기록 생략 뒤' : ''));
    $('#py-step-target').placeholder = String(i + 1);
    for (const button of $$('#py-player [data-act]')) {
      const action = button.dataset.act;
      const atBoundary = (i === 0 && ['first', 'prev'].includes(action)) ||
        (i === steps.length - 1 && ['next', 'last'].includes(action)) ||
        (steps.length === 1 && action === 'play');
      button.setAttribute('aria-disabled', String(atBoundary));
    }
    $('#py-stepdesc').innerHTML = CodeVisualizer.player.describe(st, prev, codeLines, trace.language);
    if (i < outputIndex) unreadOutput = false;
    paintOutput(CodeVisualizer.player.outputState(trace, i, outputIndex));
    outputIndex = i;
    renderView(jump);
    CodeVisualizer.visual?.update(i);
  }

  function renderView(jump) {
    if (dot.isActive()) {
      dot.render(trace, codeLines.join('\n'), idx, jump);
    } else if (!$('#py-memory').classList.contains('hidden')) {
      const step = steps[idx], previous = steps[idx - 1];
      CodeVisualizer.memory.render($('#py-viz'), step,
        CodeVisualizer.player.gapBefore(step, previous) ? null : previous, trace.language);
    }
  }

  function handleKey(e) {
    if (!viewing || currentTab !== 'py' || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const action = { ArrowRight: 'next', ArrowLeft: 'prev', ' ': 'play', Home: 'first', End: 'last' }[e.key];
    if (!action || !CodeVisualizer.player.shortcutTarget(e.target, e.key, $('#py-player'))) return;
    e.preventDefault();
    if (steps.length > 1 && !((action === 'next' && idx === steps.length - 1) ||
        (action === 'prev' && idx === 0))) pyAct(action);
  }

  function pyShowEditor({ clearOutput = false } = {}) {
    if (clearOutput) {
      unreadOutput = false;
      paintOutput();
    }
    pyStop();
    viewing = false;
    CodeVisualizer.visual?.detach();
    $('#py-editor-wrap').classList.remove('hidden');
    $('#py-code-help').classList.remove('hidden');
    $('#py-sniphint').classList.remove('hidden');
    $('#py-codeview').classList.add('hidden');
    $('#py-legend').classList.add('hidden');
    $('#py-player').classList.add('hidden');
    $('#py-edit').classList.add('hidden');
    $('#py-code').focus();
  }

  function init() {
    // 입력칸 밖이면 페이지 어디서든 ← → Home End Space 로 재생을 조작한다 (예전 전역 단축키 유지)
    document.addEventListener('keydown', handleKey);
    $('#py-edit').addEventListener('click', pyShowEditor);
    $('#py-out-toggle').addEventListener('click', event => {
      const button = event.currentTarget;
      const open = button.getAttribute('aria-expanded') !== 'true';
      button.setAttribute('aria-expanded', String(open));
      button.textContent = open ? '접기' : '펼치기';
      $('#py-out-preview').classList.toggle('hidden', open);
      const body = $('#py-out-body');
      body.classList.toggle('hidden', !open);
      if (open) {
        unreadOutput = false;
        if (!body.closest('.console').classList.contains('has-error')) $('#py-out-status').textContent = '';
        body.scrollTop = body.scrollHeight;
      }
    });
    $('#py-fix-code').addEventListener('click', () => {
      pyShowEditor();
      const editor = $('#py-code');
      const editable = editor.value.split('\n');
      const line = editable[errorLine - 1];
      if (line !== undefined && line === codeLines[errorLine - 1]) {
        const start = editable.slice(0, errorLine - 1).reduce((offset, text) => offset + text.length + 1, 0);
        editor.setSelectionRange(start, start + line.length);
        editor.scrollTop = Math.max(0, errorLine - 2) * parseFloat(getComputedStyle(editor).lineHeight);
      }
    });
    $('#py-codeview').addEventListener('keydown', e => {
      const row = e.target.closest('.cl');
      if (!row || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        pyJumpToLine(+row.dataset.line);
        return;
      }
      const destination = { ArrowUp: row.previousElementSibling, ArrowDown: row.nextElementSibling,
        Home: row.parentNode.firstElementChild, End: row.parentNode.lastElementChild }[e.key];
      if (destination) {
        e.preventDefault();
        row.tabIndex = -1;
        destination.tabIndex = 0;
        destination.focus();
      }
    });
    $$('#py-player [data-act]').forEach(button => button.addEventListener('click', () => {
      if (button.getAttribute('aria-disabled') !== 'true') pyAct(button.dataset.act);
    }));
    $('#py-slider').addEventListener('input', e => moveTo(+e.target.value));
    $('#py-step-form').addEventListener('submit', e => {
      e.preventDefault();
      const target = CodeVisualizer.player.stageIndex($('#py-step-target').value, steps.length);
      if (target !== null) moveTo(target);
    });
    document.addEventListener('cv-record-from', markRecordLine);
    const viz = $('#py-viz');
    new ResizeObserver(() => {
      if (viz.clientWidth) CodeVisualizer.memory.drawArrows(viz);
    }).observe(viz);
  }

  function refresh() {
    if (viewing && steps.length) renderView(true);
    else if (dot.isActive()) dot.idle();
  }

  return { init, show, refresh, stop: pyStop, showEditor: pyShowEditor };
};
