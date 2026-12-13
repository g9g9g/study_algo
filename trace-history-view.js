'use strict';

globalThis.CodeVisualizer ??= {};
// "📞 호출 트리" and "📈 값 변화" tabs of the data-structure panel, plugged in with registerTab.
// Both share one call history per run, built in chunks the first time either tab opens.
(() => {
  const visual = CodeVisualizer.visual;
  if (!visual?.registerTab) return;
  const H = CodeVisualizer.historyModel;
  const { el, svg, note, picker, clip } = visual.helpers;
  const CHUNK = 600;            // steps analysed per slice
  const MAX_ROWS = 300;         // call rows drawn at once
  const AUTO_EXPAND = 80;       // smaller call trees start fully expanded
  const CHART = { h: 58, pad: 6 };

  /** The run's call history; the first slice is synchronous, the rest yields between slices. */
  function historyOf(session) {
    let history = session.state.get('history');
    if (!history) {
      history = H.createCallHistory(session.trace);
      session.state.set('history', history);
      history.advance(CHUNK);
      if (!history.done) {
        let timer = 0;
        const tick = () => {
          if (session.disposed) return;
          const done = history.advance(CHUNK);
          visual.requestRender();
          if (!done) timer = setTimeout(tick, 0);
        };
        timer = setTimeout(tick, 0);
        session.disposers.push(() => clearTimeout(timer));
      }
    }
    return history;
  }

  function progressNote(container, history) {
    if (history.done) return;
    note(container, '단계 1–' + history.processed.toLocaleString() + ' 분석함 (전체 ' +
      history.total.toLocaleString() + '단계) · 나머지는 분석하는 중이에요', 'vp-hint');
  }

  const shortName = name => name.replace(/^[\w$]+\.(?=[\w$<])/, '');

  // ---------- (c) call tree ----------
  const END_TEXT = {
    vanished: '반환값 미확인', cut: '기록 공백으로 끊김', open: '끝나지 않음(미확인)', aborted: '오류로 중단'
  };

  function renderCalls({ session, tools, stage, info }) {
    const history = historyOf(session);
    const i = session.index;
    progressNote(tools, history);
    if (i >= history.processed) {
      note(stage, '이 단계까지 아직 분석하는 중이에요…', 'vp-empty');
      return;
    }
    const visible = history.visibleCount(i);
    if (!visible) {
      note(stage, '아직 호출된 함수가 없어요. (전역 코드만 실행 중)', 'vp-empty');
      return;
    }
    const all = history.activations;
    const path = history.stackAt(i);
    const onPath = new Set(path.map(item => item.index));
    const top = path.at(-1)?.index;
    const expanded = session.state.get('callsExpanded') ?? new Map();
    session.state.set('callsExpanded', expanded);
    const isOpen = activation => expanded.get(activation.index) ??
      (visible <= AUTO_EXPAND || onPath.has(activation.index));

    const list = el('div', { class: 'ct-list', role: 'tree' });
    let rows = 0, hidden = 0, currentRow = null;
    const pending = [];
    for (let k = visible - 1; k >= 0; k--) if (all[k].parent === null) pending.push([all[k], 0]);
    while (pending.length) {
      const [activation, level] = pending.pop();
      if (rows >= MAX_ROWS) { hidden++; continue; }
      rows++;
      const kids = activation.children.filter(index => index < visible);
      const open = isOpen(activation);
      const row = callRow(session, history, activation, level, kids.length, open, i,
        onPath.has(activation.index), activation.index === top);
      if (activation.index === top) currentRow = row;
      list.append(row);
      if (open) for (let k = kids.length - 1; k >= 0; k--) pending.push([all[kids[k]], level + 1]);
    }
    stage.append(list);
    if (currentRow) requestAnimationFrame(() => {
      const box = stage.getBoundingClientRect(), r = currentRow.getBoundingClientRect();
      if (r.top < box.top || r.bottom > box.bottom) stage.scrollTop += r.top - box.top - box.height / 2;
    });

    const deepest = path.length;
    const summary = ['호출 ' + visible + '개 (이 단계까지)', '지금 쌓인 깊이 ' + deepest];
    const recursive = all.slice(0, visible).filter(item => item.recursion).length;
    if (recursive) summary.push('재귀 호출 ' + recursive + '개');
    if (all.slice(0, visible).some(item => item.segment > 0)) summary.push('⏩ 기록 공백 뒤의 호출은 새 구간으로 시작해요');
    if (hidden) summary.push('행이 많아 ' + hidden + '개는 생략 (접어서 줄여 보세요)');
    note(info, summary.join(' · '));
    note(info, '▶ 현재 호출', 'key-call');
    note(info, '괄호 안은 처음 기록한 지역 변수 값 · 줄을 누르면 호출이 처음 기록된 단계로 이동해요');
  }

  function callRow(session, history, activation, level, childCount, open, i, active, current) {
    const status = H.statusAt(activation, i);
    const args = H.argsText(session.trace, activation);
    const row = el('div', { class: 'ct-row' + (active ? ' active' : '') + (current ? ' cur' : '') +
      (status === 'active' || status === 'returning' ? '' : ' done'), role: 'treeitem', tabindex: '0', 'data-pick': '',
      'aria-expanded': childCount ? String(open) : null, style: 'padding-left:' + (8 + level * 16) + 'px',
      title: activation.name + '(' + args + ') · 단계 ' + (activation.enter + 1) + '부터' +
        (activation.afterGap ? ' · 기록 공백 뒤에 처음 보인 호출 (실제 시작은 더 앞)' : '') });
    const toggle = el('span', { class: 'ct-toggle' + (childCount ? '' : ' leaf') }, childCount ? (open ? '▾' : '▸') : '·');
    if (childCount) {
      toggle.addEventListener('click', event => {
        event.stopPropagation();
        session.state.get('callsExpanded').set(activation.index, !open);
        visual.render();
      });
    }
    const call = el('span', { class: 'ct-call' });
    call.append(el('span', { class: 'ct-name' }, shortName(activation.name)), el('span', { class: 'ct-args' }, '(' + args + ')'));
    row.append(toggle, call);
    if (current) row.append(el('span', { class: 'ct-badge key-call' }, '▶ 현재 호출'));
    if (activation.recursion) {
      row.append(el('span', { class: 'ct-badge' }, activation.recursion === 'direct' ? '재귀' : '상호 재귀'));
    }
    if (activation.afterGap) row.append(el('span', { class: 'ct-badge gap' }, '⏩'));
    const result = resultText(session.trace, activation, status, i);
    if (result) row.append(el('span', { class: 'ct-ret ' + status }, result));
    if (childCount && !open) row.append(el('span', { class: 'ct-more' }, '+' + childCount));
    row.append(el('span', { class: 'ct-steps' }, '#' + (activation.enter + 1)));
    row.addEventListener('click', () => session.goTo(activation.enter));
    return row;
  }

  function resultText(trace, activation, status, i) {
    if (status === 'active') return '';
    if (activation.raised && i >= activation.returnStep) return '⚠ 예외로 끝남';
    if (status === 'returning' || status === 'returned') {
      const value = H.returnText(trace, activation);
      return value == null ? '↩' : '→ ' + value;
    }
    return END_TEXT[status] ?? '';
  }

  // ---------- (d) value timeline ----------
  function pins(session) {
    let list = session.state.get('pins');
    if (!list) { list = []; session.state.set('pins', list); }
    return list;
  }

  function candidateLabel(trace, candidate) {
    const owner = candidate.owner
      ? shortName(candidate.owner.name) + '(' + clip(H.argsText(trace, candidate.owner, 2), 18) + ')'
      : candidate.frame.kind === 'static' ? 'static' : '전역';
    return owner + ' · ' + candidate.name + (candidate.bool ? ' (참/거짓 → 1/0)' : '');
  }

  function seriesFor(session, history, pin) {
    const key = 'series:' + H.seriesKey(pin.spec);
    const cached = session.state.get(key);
    if (cached && cached.processed === history.processed) return cached.series;
    const series = H.buildSeries(session.trace, history, pin.spec);
    session.state.set(key, { processed: history.processed, series });
    return series;
  }

  function timelineValue(series, run, step, gap) {
    const value = !series || step < series.from ? '아직 값 없음'
      : step > series.to ? '호출이 끝남'
      : run?.value != null ? '= ' + run.text
      : run?.text ? '= ' + run.text + ' (숫자 아님)' : '이 단계에는 값 없음';
    return gap ? '기록 생략 뒤 · ' + value : value;
  }

  function timelineSeries(series, gaps) {
    const runs = [];
    for (const run of series.runs) {
      let start = run.start;
      for (let step = run.start + 1; step <= run.end; step++) {
        if (!gaps.has(step)) continue;
        runs.push({ ...run, start, end: step - 1, breakBefore: run.breakBefore || start !== run.start });
        start = step;
      }
      runs.push({ ...run, start, breakBefore: run.breakBefore || start !== run.start || gaps.has(start) });
    }
    return { ...series, runs };
  }

  Object.assign(visual, { timelineValue, timelineSeries });

  function renderTimeline({ session, tools, stage, info }) {
    const history = historyOf(session);
    const trace = session.trace;
    const i = session.index;
    const pinned = pins(session);
    progressNote(tools, history);
    const candidatesAt = step => step < history.processed ? H.timelineCandidates(trace, history, step) : [];
    if (!pinned.length && !session.state.get('autoPinned')) {
      // Start with the innermost frame's numbers so the tab shows something right away.
      // Retried on later steps until something could be pinned; removing pins never re-adds them.
      const candidates = candidatesAt(i).filter(item => !item.bool);
      const inner = candidates.filter(item => item.owner).slice(-2);
      for (const candidate of (inner.length ? inner : candidates.slice(0, 2))) {
        pinned.push({ spec: candidate.spec, label: candidateLabel(trace, candidate) });
      }
      if (pinned.length) session.state.set('autoPinned', true);
    }
    const adder = el('select', { class: 'vp-select', title: '그래프로 볼 변수 추가' });
    const fillAdder = step => {
      const have = new Set(pinned.map(pin => H.seriesKey(pin.spec)));
      const options = candidatesAt(step).filter(item => !have.has(H.seriesKey(item.spec)));
      adder.replaceChildren(el('option', { value: '' }, options.length ? '＋ 변수 추가…' : '＋ 이 단계에 더 고를 숫자 변수가 없어요'));
      options.forEach((item, k) => adder.append(el('option', { value: String(k) }, candidateLabel(trace, item))));
      adder.onchange = () => {
        const item = options[+adder.value];
        if (!item) return;
        pinned.push({ spec: item.spec, label: candidateLabel(trace, item) });
        visual.render();
      };
    };
    fillAdder(i);
    tools.append(el('span', { class: 'vp-label' }, '변수'), adder);
    if (!pinned.length) {
      note(stage, '이 단계에는 숫자 변수가 없어요. 다른 단계로 가서 위에서 변수를 고르면 값이 어떻게 바뀌는지 그려요.', 'vp-empty');
      return;
    }

    const total = trace.steps.length;
    const gaps = new Set(trace.steps.flatMap((step, i) => CodeVisualizer.player.gapBefore(step, trace.steps[i - 1]) ? [i] : []));
    const width = Math.max(240, (stage.clientWidth || 560) - 150);
    const x = step => (step / Math.max(1, total)) * width;
    const cursors = [];
    const box = el('div', { class: 'tl-list' });
    for (const pin of pinned) {
      const series = seriesFor(session, history, pin);
      const row = el('div', { class: 'tl-row' });
      const head = el('div', { class: 'tl-head' });
      const remove = el('button', { type: 'button', class: 'tl-remove', title: '이 변수 빼기', 'aria-label': pin.label + ' 빼기' }, '✕');
      remove.addEventListener('click', () => {
        pinned.splice(pinned.indexOf(pin), 1);
        session.state.delete('series:' + H.seriesKey(pin.spec));
        visual.render();
      });
      const current = el('div', { class: 'tl-value' });
      head.append(el('div', { class: 'tl-label', title: pin.label }, pin.label), current, remove);
      const chart = svg('svg', { class: 'tl-chart', width, height: CHART.h, viewBox: `0 0 ${width} ${CHART.h}`,
        role: series ? 'slider' : 'img', tabindex: series ? '0' : null, 'aria-label': pin.label + ' 값 변화 단계',
        'aria-describedby': series ? 'py-timeline-help' : null,
        'aria-valuemin': series ? series.from + 1 : null, 'aria-valuemax': series ? series.to + 1 : null });
      const lo = series?.min ?? 0, hi = series?.max ?? 1;
      const span = hi - lo || 1;
      const y = value => hi === lo ? CHART.h / 2 : CHART.pad + (1 - (value - lo) / span) * (CHART.h - CHART.pad * 2);
      if (series) {
        chart.append(svg('rect', { x: x(series.from), y: 0, width: Math.max(1, x(series.to + 1) - x(series.from)),
          height: CHART.h, class: 'tl-life' }));
        const gapPath = [...gaps].filter(step => step >= series.from && step <= series.to)
          .map(step => `M${x(step)},0 V${CHART.h}`).join(' ');
        if (gapPath) chart.append(svg('path', { d: gapPath, class: 'tl-gap' }));
        for (const points of H.downsample(timelineSeries(series, gaps), 0, total - 1, Math.max(20, Math.floor(width / 2)))) {
          let d = '';
          points.forEach((point, k) => {
            const margin = Math.min(2, x(1) / 4);
            const offset = gaps.has(point.x) ? (k === 0 ? margin : k === points.length - 1 ? -margin : 0) : 0;
            const px = (x(point.x) + offset).toFixed(1);
            const py = y(point.y).toFixed(1);
            d += k ? ` H${px} V${py}` : `M${px},${py}`;
          });
          chart.append(svg('path', { d, class: 'tl-line' }));
        }
        if (series.min !== null) {
          chart.append(svg('text', { x: width - 2, y: 10, class: 'tl-axis', 'text-anchor': 'end' }, String(series.max)),
            svg('text', { x: width - 2, y: CHART.h - 2, class: 'tl-axis', 'text-anchor': 'end' }, String(series.min)));
        }
      }
      const cursor = svg('line', { y1: 0, y2: CHART.h, class: 'tl-cursor' });
      const dot = svg('circle', { r: 3.2, class: 'tl-dot' });
      chart.append(cursor, dot);
      chart.addEventListener('click', event => {
        if (!series) return;
        const rect = chart.getBoundingClientRect();
        const step = H.stepAtX(event.clientX - rect.left, rect.width, 0, total - 1);
        session.goTo(Math.min(series.to, Math.max(series.from, step)));
      });
      chart.addEventListener('keydown', event => {
        if (!series || event.altKey || event.ctrlKey || event.metaKey) return;
        const target = { ArrowLeft: session.index - 1, ArrowRight: session.index + 1,
          ArrowDown: session.index - 1, ArrowUp: session.index + 1,
          Home: series.from, End: series.to }[event.key];
        if (target === undefined) return;
        event.preventDefault();
        session.goTo(Math.min(series.to, Math.max(series.from, target)));
      });
      row.append(head, chart);
      box.append(row);
      cursors.push({ chart, series, cursor, dot, current, y });
    }
    stage.append(box);

    const move = step => {
      for (const { chart, series, cursor, dot, current, y } of cursors) {
        cursor.setAttribute('x1', x(step + 0.5));
        cursor.setAttribute('x2', x(step + 0.5));
        const run = series && step >= series.from && step <= series.to ? H.valueAt(series, step) : null;
        if (run?.value != null) {
          dot.setAttribute('cx', x(step + 0.5));
          dot.setAttribute('cy', y(run.value));
          dot.style.display = '';
        } else {
          dot.style.display = 'none';
        }
        current.textContent = timelineValue(series, run, step, gaps.has(step));
        current.title = current.textContent;
        if (series) {
          chart.setAttribute('aria-valuenow', Math.min(series.to, Math.max(series.from, step)) + 1);
          chart.setAttribute('aria-valuetext', (step + 1) + '단계 · ' + current.textContent);
        }
      }
    };
    move(i);
    info.append(el('div', { id: 'py-timeline-help' }, '← → 이전·다음 단계 · Home/End 처음·끝 · ┆ 기록 생략 · 선 없음은 값 없음 또는 숫자 아님'));
    note(info, '가로축: 기록된 단계 (1–' + total + ') · 세로축: 변수값');
    note(info, '값은 각 단계가 기록된 순간의 값이에요 (줄 단계는 그 줄을 실행하기 직전). 재귀 함수의 지역 변수는 호출마다 따로예요.');
    // Scrubbing only moves the cursor and the value labels.
    return {
      update(step) {
        if (!history.done || step >= history.processed || !pinned.length) return false;
        move(step);
        fillAdder(step);
        return true;
      }
    };
  }

  // Chart widths follow the panel; other tabs simply redraw at the new size.
  if (typeof window !== 'undefined') window.addEventListener('resize', () => visual.requestRender());

  visual.registerTab({ id: 'calls', label: '📞 호출 트리', lazy: true, render: renderCalls });
  visual.registerTab({ id: 'timeline', label: '📈 값 변화', lazy: true, render: renderTimeline });
})();
