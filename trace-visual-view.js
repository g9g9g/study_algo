'use strict';

globalThis.CodeVisualizer ??= {};
// Analysis runs only while the structure view is visible, once per animation frame.
CodeVisualizer.visual = (() => {
  const VM = CodeVisualizer.visualModel, L = CodeVisualizer.visualLayout;
  const SVG = 'http://www.w3.org/2000/svg';
  const VISIBLE = { nodes: 150, vertices: 80, edges: 600 };
  const NULL_TEXT = { py: 'None', java: 'null', c: 'NULL' };
  const MODE_LABEL = { list: '인접 리스트', map: '인접 리스트 (키 → 이웃)', matrix: '인접 행렬', linked: '연결 리스트 행 (직접 선택)' };
  const tabs = [];
  let selectedTab = 'structure';
  let root = null, parts = null, session = null;

  // ---------- tiny DOM helpers (text always via textContent) ----------
  function el(tag, attrs = {}, text) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value === false || value == null) continue;
      if (key === 'class') node.className = value;
      else node.setAttribute(key, value === true ? '' : value);
    }
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function svg(tag, attrs = {}, text) {
    const node = document.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(attrs)) if (value != null) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  const clip = (text, n = 9) => text.length > n ? text.slice(0, n - 1) + '…' : text;
  const scopeText = candidate => candidate.scope === 'global'
    ? (candidate.frameName === 'static' ? 'static' : '전역') : candidate.frameName;

  /** Future tabs (call tree, value timeline) plug in here with the same contract. */
  function registerTab(tab) {
    tabs.push(tab);
    if (parts) buildTabs();
  }

  // ---------- session: one per successful run ----------
  function createSession(trace, goTo) {
    return {
      trace, goTo, index: 0, raf: 0, full: true, disposed: false,
      // Per-run state other tabs keep (call history, pinned series, fast step updaters).
      state: new Map(), disposers: [],
      cache: VM.createCache(8),
      layouts: L.createLayoutCache(24),
      selection: { structure: null, node: null, graph: null, vertex: null, undirected: false },
      derived(i) {
        const found = this.cache.get(i);
        if (found) return found;
        const step = this.trace.steps[i];
        return this.cache.set(i, { step, lookup: CodeVisualizer.model.index(step), structures: new Map(), graphs: new Map() });
      },
      dispose() {
        this.disposed = true;
        if (this.raf) cancelAnimationFrame(this.raf);
        this.raf = 0;
        this.cache.clear();
        for (const dispose of this.disposers.splice(0)) dispose();
        this.state.clear();
      }
    };
  }

  function attach(trace, { goTo } = {}) {
    if (!ensure()) return;
    session?.dispose();
    session = createSession(trace, goTo ?? (() => {}));
    schedule();
  }

  function setVisible(visible) {
    if (!ensure() || visible === !root.classList.contains('hidden')) return;
    root.classList.toggle('hidden', !visible);
    if (visible) schedule();
  }

  function isVisible() {
    return root && !root.classList.contains('hidden') && !root.closest('.tabpanel:not(.active)');
  }

  function update(i) {
    if (!session) return;
    session.index = i;
    schedule(true);
  }

  function detach() {
    session?.dispose();
    session = null;
    if (parts) renderIdle();
  }

  /** Coalesces render requests into one per frame; a step-only request may take a tab's fast path. */
  function schedule(stepOnly = false) {
    if (!session || !isVisible()) return;
    if (!stepOnly) session.full = true;
    if (session.raf) return;
    session.raf = requestAnimationFrame(() => {
      if (!session || session.disposed) return;
      session.raf = 0;
      const full = session.full;
      session.full = false;
      render(full);
    });
  }

  // ---------- skeleton ----------
  function ensure() {
    if (parts) return true;
    if (typeof document === 'undefined') return false;
    root = document.getElementById('py-vpanel');
    if (!root) return false;
    parts = {
      tablist: root.querySelector('.vp-tabs'),
      content: root.querySelector('.vp-content'),
      tools: root.querySelector('.vp-tools'),
      stage: root.querySelector('.vp-stage'),
      info: root.querySelector('.vp-info')
    };
    window.addEventListener('resize', () => schedule(true));
    root.addEventListener('keydown', onKey);
    buildTabs();
    renderIdle();
    return true;
  }

  function buildTabs() {
    parts.tablist.replaceChildren(...tabs.map(tab => {
      const button = el('button', { type: 'button', role: 'tab', id: 'py-vtab-' + tab.id,
        'data-vtab': tab.id, 'aria-controls': 'py-vpanel-content', class: 'vp-tab' }, tab.label);
      button.addEventListener('click', () => selectTab(tab.id));
      return button;
    }));
    syncTabs();
  }

  function syncTabs() {
    for (const button of parts.tablist.children) {
      const selected = button.dataset.vtab === selectedTab;
      button.classList.toggle('on', selected);
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
    parts.content.setAttribute('aria-labelledby', 'py-vtab-' + selectedTab);
  }

  function selectTab(id, focus = false) {
    selectedTab = id;
    syncTabs();
    if (focus) document.getElementById('py-vtab-' + id)?.focus();
    schedule();
  }

  // Keys used inside the panel never reach the global playback handler.
  function onKey(event) {
    const tab = event.target.closest?.('[data-vtab]');
    if (tab && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      const i = tabs.findIndex(item => item.id === tab.dataset.vtab);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
        : (i + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      selectTab(tabs[next].id, true);
      return;
    }
    if (event.key === ' ' || event.key === 'Enter') {
      event.stopPropagation();
      const item = event.target.closest?.('[data-pick]');
      if (item) { event.preventDefault(); item.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
    }
  }

  function renderIdle() {
    parts.tools.replaceChildren();
    parts.info.replaceChildren();
    parts.stage.replaceChildren(el('div', { class: 'vp-empty' },
      '코드를 실행하면 지금 단계의 트리 · 연결 리스트 · 그래프, 함수 호출 트리, 변수 값 변화를 그림으로 보여드려요.'));
  }

  function render(full = true) {
    if (!session || !isVisible()) return;
    const tab = tabs.find(item => item.id === selectedTab) ?? tabs[0];
    const fastKey = 'fast:' + tab.id;
    // A tab may return { update(i) } to move only its cursor while scrubbing; false = redraw.
    if (!full && session.state.get(fastKey)?.(session.index)) return;
    session.state.delete(fastKey);
    const d = tab.lazy ? null : session.derived(session.index);
    parts.tools.replaceChildren();
    parts.info.replaceChildren();
    parts.stage.replaceChildren();
    const result = tab.render({ session, d, tools: parts.tools, stage: parts.stage, info: parts.info });
    if (typeof result?.update === 'function') session.state.set(fastKey, result.update);
  }

  function note(container, text, cls = 'vp-note') {
    container.append(el('div', { class: cls }, text));
  }

  function picker(options, value, onChange, title) {
    const select = el('select', { class: 'vp-select', title });
    for (const option of options) {
      const item = el('option', { value: option.value }, option.label);
      if (option.value === value) item.selected = true;
      select.append(item);
    }
    select.addEventListener('change', () => onChange(select.value));
    return select;
  }

  function svgRoot(width, height) {
    const node = svg('svg', { class: 'vp-svg', width: Math.ceil(width), height: Math.ceil(height),
      viewBox: `0 0 ${Math.ceil(width)} ${Math.ceil(height)}`, role: 'img' });
    const defs = svg('defs');
    for (const [id, cls] of [['vp-arrow', 'vp-head'], ['vp-arrow-alt', 'vp-head alt'], ['vp-arrow-x', 'vp-head extra']]) {
      const marker = svg('marker', { id, viewBox: '0 0 10 10', refX: '9', refY: '5', markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse' });
      marker.append(svg('path', { d: 'M0,0 L10,5 L0,10 z', class: cls }));
      defs.append(marker);
    }
    node.append(defs);
    return node;
  }

  // ---------- (a) tree / linked list tab ----------
  function chooseStructure(session, d) {
    d.candidates ??= VM.structureCandidates(d.step, d.lookup);
    const wanted = session.selection.structure;
    const chosen = wanted && d.candidates.find(item => item.id === wanted);
    if (chosen) return { candidate: chosen };
    if (!d.auto) {
      // Largest confirmed structure wins; null-only single nodes wait for an explicit choice.
      let best = null;
      for (const candidate of d.candidates.filter(item => !item.single).slice(0, 8)) {
        const size = structureFor(session, d, candidate)?.nodes.length ?? 0;
        if (!best || size > best.size) best = { candidate, size };
      }
      d.auto = best?.candidate ?? null;
    }
    return { candidate: d.auto, missing: wanted && !chosen ? wanted : null };
  }

  function structureFor(session, d, candidate) {
    if (!d.structures.has(candidate.id)) {
      d.structures.set(candidate.id, VM.buildStructure(d.step, candidate, d.lookup, { ...VM.LIMITS, nodes: VISIBLE.nodes }));
    }
    return d.structures.get(candidate.id);
  }

  function renderStructure({ session, d, tools, stage, info }) {
    const { candidate, missing } = chooseStructure(session, d);
    const options = [{ value: '', label: d.candidates.length ? '변수 고르기…' : '후보 없음' }].concat(d.candidates.map(item => ({
      value: item.id,
      label: item.name + ' (' + scopeText(item) + ') · ' + (item.kind === 'tree' ? '트리' : '연결 리스트') +
        (item.single ? ' · 노드 1개' : '')
    })));
    tools.append(el('span', { class: 'vp-label' }, '루트'),
      picker(options, candidate?.id ?? '', value => {
        session.selection.structure = value || null;
        session.selection.node = null;
        render();
      }, '그림으로 볼 변수'));
    if (missing) note(tools, '고른 변수가 이 단계에는 없어서 자동으로 골랐어요', 'vp-hint');
    if (!candidate) {
      note(stage, d.candidates.length
        ? '링크가 연결된 노드가 아직 없어요. 위에서 변수를 직접 고르면 노드 하나짜리도 볼 수 있어요.'
        : '이 단계에는 트리나 연결 리스트로 보이는 변수가 없어요. (left/right · children · next/prev 필드를 가진 객체·구조체를 찾아요)',
      'vp-empty');
      return;
    }
    const structure = structureFor(session, d, candidate);
    if (!structure) { note(stage, '이 변수를 따라갈 수 없어요.', 'vp-empty'); return; }

    // Change marks compare with the previous recorded step, never across a gap.
    let changed = new Set();
    const i = session.index;
    const gap = CodeVisualizer.player.gapBefore(d.step, session.trace.steps[i - 1]);
    if (i > 0 && !gap) {
      const prev = session.derived(i - 1);
      if (!prev.structures.has(candidate.id)) {
        prev.structures.set(candidate.id, VM.buildStructure(prev.step, candidate, prev.lookup, { ...VM.LIMITS, nodes: VISIBLE.nodes }));
      }
      if (prev.structures.get(candidate.id)) changed = VM.structureChanges(prev.structures.get(candidate.id), structure);
    }

    const layout = session.layouts('s|' + L.structureSignature(structure),
      () => structure.kind === 'tree' ? L.tree(structure) : L.list(structure));
    const { node: N } = layout;
    const list = structure.kind === 'list';
    const extraTop = list && structure.edges.some(edge => edge.extra) ? 30 : 0;
    const width = layout.width + (list ? 70 : 0), height = layout.height + extraTop;
    const canvas = svgRoot(width, height);
    const at = key => { const p = layout.pos.get(key); return p && { x: p.x, y: p.y + extraTop }; };
    const edgesLayer = svg('g', { class: 'vp-edges' }), nodesLayer = svg('g'), endsLayer = svg('g', { class: 'vp-ends' });
    canvas.append(edgesLayer, endsLayer, nodesLayer);

    for (const edge of structure.edges) {
      const a = at(edge.from), b = at(edge.to);
      if (!a || !b) continue;
      const back = edge.kind === 'prev' && structure.direction !== 'prev' || edge.kind === 'next' && structure.direction === 'prev';
      let d1;
      if (list && !edge.extra) {
        const dy = back ? 7 : -7, dir = Math.sign(b.x - a.x) || 1;
        d1 = `M${a.x + dir * N.w / 2},${a.y + dy} L${b.x - dir * (N.w / 2 + 2)},${b.y + dy}`;
      } else if (list) {
        const top = Math.min(a.y, b.y) - N.h / 2 - 26 - (back ? 0 : 6);
        d1 = `M${a.x},${a.y - N.h / 2} C${a.x},${top} ${b.x},${top} ${b.x},${b.y - N.h / 2 - 2}`;
      } else if (edge.extra) {
        const s = L.boxExit(a.x, a.y, N.w, N.h, b.x, b.y), t = L.boxExit(b.x, b.y, N.w + 4, N.h + 4, a.x, a.y);
        const mx = (s.x + t.x) / 2 + (t.y - s.y) * 0.25, my = (s.y + t.y) / 2 - (t.x - s.x) * 0.25;
        d1 = `M${s.x},${s.y} Q${mx},${my} ${t.x},${t.y}`;
      } else {
        const s = L.boxExit(a.x, a.y, N.w, N.h, b.x, b.y), t = L.boxExit(b.x, b.y, N.w + 4, N.h + 4, a.x, a.y);
        d1 = `M${s.x},${s.y} L${t.x},${t.y}`;
      }
      const path = svg('path', { d: d1, class: 'vp-edge' + (back ? ' alt' : '') + (edge.extra ? ' extra' : ''),
        'marker-end': 'url(#' + (edge.extra ? 'vp-arrow-x' : back ? 'vp-arrow-alt' : 'vp-arrow') + ')' });
      path.append(svg('title', {}, edge.field + (edge.extra ? ' (이미 그린 노드로 — 순환 또는 공유)' : '')));
      edgesLayer.append(path);
      if (edge.extra) {
        edgesLayer.append(svg('text', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 4, class: 'vp-elabel' }, edge.field));
      }
    }

    const counts = { null: 0, unresolved: 0, omitted: 0, outside: 0 };
    const nullText = NULL_TEXT[session.trace.language] ?? 'null';
    for (const end of structure.ends) {
      const state = end.state === 'ambiguous' ? 'unresolved' : end.state;
      counts[state] = (counts[state] ?? 0) + (end.count ?? 1);
      const a = at(end.from);
      if (!a) continue;
      if (list) {
        const forward = end.field === (structure.direction ?? 'next');
        if (state === 'null' && !forward) continue;
        const x = forward ? a.x + N.w / 2 : a.x - N.w / 2;
        const dx = forward ? 30 : -30, y = a.y + (forward ? -7 : 7);
        endsLayer.append(svg('path', { d: `M${x},${y} L${x + dx},${y}`, class: 'vp-stub ' + state }));
        endsLayer.append(svg('text', { x: x + dx + (forward ? 4 : -4), y: y + 4, class: 'vp-endtext ' + state,
          'text-anchor': forward ? 'start' : 'end' }, endLabel(state, end, nullText)));
        continue;
      }
      if (state === 'null') continue;     // empty tree slots stay blank
      const dx = end.field === 'left' ? -22 : end.field === 'right' ? 22 : 0;
      const sx = a.x + dx * 0.6, sy = a.y + N.h / 2;
      endsLayer.append(svg('path', { d: `M${sx},${sy} L${sx + dx},${sy + 22}`, class: 'vp-stub ' + state }));
      endsLayer.append(svg('text', { x: sx + dx, y: sy + 34, class: 'vp-endtext ' + state, 'text-anchor': 'middle' },
        endLabel(state, end, nullText)));
    }

    for (const node of structure.nodes) {
      const p = at(node.key);
      if (!p) continue;
      const selected = session.selection.node === node.key;
      const group = svg('g', { class: 'vp-node' + (changed.has(node.key) ? ' changed' : '') + (selected ? ' sel' : '') +
        (node.key === structure.rootKey ? ' root' : ''), tabindex: '0', role: 'button', 'data-pick': '',
        'aria-label': (node.type ?? '노드') + ' ' + node.label + (changed.has(node.key) ? ' · 값 변경' : '') });
      group.append(svg('rect', { x: p.x - N.w / 2, y: p.y - N.h / 2, width: N.w, height: N.h, rx: 8 }));
      group.append(svg('text', { x: p.x, y: p.y + 5, 'text-anchor': 'middle', class: 'vp-nlabel' }, clip(node.label || '·')));
      group.append(svg('title', {}, (node.type ?? '') + ' ' + node.fields.map(item => item.name + '=' + item.text).join(', ')));
      if (changed.has(node.key)) group.append(svg('text', { x: p.x + N.w / 2 - 9, y: p.y - 7,
        'text-anchor': 'middle', class: 'vp-ptr' }, '◆'));
      const names = structure.pointers.get(node.key);
      if (names?.length) {
        group.append(svg('text', { x: p.x, y: p.y - N.h / 2 - 6, 'text-anchor': 'middle', class: 'vp-ptr' }, clip(names.join(', '), 16)));
      }
      group.addEventListener('click', () => {
        session.selection.node = selected ? null : node.key;
        render();
      });
      nodesLayer.append(group);
    }
    stage.append(canvas);

    const summary = [(list ? '연결 리스트' : '트리') + ' · 노드 ' + structure.nodes.length + '개'];
    if (list && structure.direction === 'prev') summary.push('next 필드가 없어서 prev 방향(←)으로 따라갔어요');
    if (structure.edges.some(edge => edge.extra)) summary.push('점선 = 이미 그린 노드로 가는 링크(순환·공유)');
    if (counts.unresolved) summary.push('확인할 수 없는 링크 ' + counts.unresolved + '개 (?)');
    if (counts.omitted) summary.push(structure.omitted && counts.omitted === 1 && list ? '노드가 많아 뒤쪽은 생략했어요' : '생략 ' + counts.omitted + '개');
    if (counts.outside) summary.push('목록 밖을 가리키는 링크 ' + counts.outside + '개');
    if (changed.size) note(info, '◆ 값 변경', 'key-change');
    if (gap) summary.push('기록 생략 구간의 변화는 표시하지 않아요');
    note(info, summary.join(' · '));
    const picked = structure.nodes.find(node => node.key === session.selection.node);
    if (picked) info.append(detailTable(picked.type ?? '노드', picked.fields.map(item => [item.name, item.text])));
  }

  function endLabel(state, end, nullText) {
    if (state === 'null') return nullText;
    if (state === 'omitted') return end.count ? '…+' + end.count : '…';
    if (state === 'outside') return '↗ 밖';
    return '?';
  }

  function detailTable(title, rows) {
    const box = el('div', { class: 'vp-detail' });
    box.append(el('b', {}, title));
    const table = el('table');
    for (const [key, value] of rows) {
      const tr = el('tr');
      tr.append(el('td', { class: 'k' }, key), el('td', {}, value));
      table.append(tr);
    }
    box.append(table);
    return box;
  }

  // ---------- (b) graph tab ----------
  function graphMarkLabels(mark) {
    const labels = [];
    if (mark?.visited) labels.push('✓ 방문');
    if (mark?.queued) labels.push('▣ 큐/스택에 있음');
    return labels;
  }

  function renderGraph({ session, d, tools, stage, info }) {
    d.graphCandidates ??= VM.graphCandidates(d.step, d.lookup);
    const all = d.graphCandidates;
    const wanted = session.selection.graph;
    let candidate = wanted && all.find(item => item.id === wanted);
    const missing = wanted && !candidate;
    candidate ??= all.find(item => !item.explicit) ?? null;
    tools.append(el('span', { class: 'vp-label' }, '변수 · 해석'),
      picker([{ value: '', label: all.length ? '변수 고르기…' : '후보 없음' }].concat(all.map(item => ({
        value: item.id, label: item.name + ' (' + scopeText(item) + ') · ' + MODE_LABEL[item.mode]
      }))), candidate?.id ?? '', value => {
        session.selection.graph = value || null;
        session.selection.vertex = null;
        render();
      }, '그래프로 볼 변수와 해석'));
    if (missing) note(tools, '고른 변수가 이 단계에는 없어서 자동으로 골랐어요', 'vp-hint');
    if (!candidate) {
      note(stage, all.length
        ? '자동으로 고를 후보가 없어요. 위에서 변수를 직접 골라 주세요.'
        : '이 단계에는 그래프로 볼 수 있는 변수가 없어요. (리스트의 리스트 · 키 → 이웃 목록 딕셔너리/Map · 정사각 0/1 행렬)',
      'vp-empty');
      return;
    }
    if (!d.graphs.has(candidate.id)) d.graphs.set(candidate.id, VM.buildGraph(d.step, candidate, d.lookup));
    const graph = d.graphs.get(candidate.id);
    if (!graph) { note(stage, '이 변수를 그래프로 읽을 수 없어요.', 'vp-empty'); return; }

    const toggle = el('label', { class: 'vp-check' + (graph.symmetric ? '' : ' off'),
      title: graph.symmetric ? '양방향 간선을 한 줄로 보여줘요' : '간선이 대칭이 아니라서 방향 그래프로만 볼 수 있어요' });
    const box = el('input', { type: 'checkbox' });
    box.checked = graph.symmetric && session.selection.undirected;
    box.disabled = !graph.symmetric;
    box.addEventListener('change', () => { session.selection.undirected = box.checked; render(); });
    toggle.append(box, document.createTextNode(' 무방향으로 보기'));
    tools.append(toggle);

    const undirected = graph.symmetric && session.selection.undirected;
    let vertices = graph.vertices, hidden = 0;
    if (vertices.length > VISIBLE.vertices) {
      const focus = session.selection.vertex && graph.vertices.find(item => item.id === session.selection.vertex);
      if (focus) {
        const keep = new Set([focus.id, ...focus.neighbors]);
        for (const edge of graph.edges) if (edge.to === focus.id) keep.add(edge.from);
        vertices = graph.vertices.filter(item => keep.has(item.id)).slice(0, VISIBLE.vertices);
      } else {
        vertices = graph.vertices.slice(0, VISIBLE.vertices);
      }
      hidden = graph.vertices.length - vertices.length;
    }
    const shown = new Set(vertices.map(item => item.id));
    let edges = (undirected ? VM.undirectedEdges(graph) : graph.edges).filter(edge => shown.has(edge.from) && shown.has(edge.to));
    const hiddenEdges = Math.max(0, edges.length - VISIBLE.edges);
    edges = edges.slice(0, VISIBLE.edges);

    const ids = vertices.map(item => item.id);
    const layout = session.layouts('c|' + ids.join('\u0001'), () => L.circle(ids));
    const marks = VM.graphMarks(d.step, graph, d.lookup);
    const canvas = svgRoot(layout.width, layout.height);
    const edgesLayer = svg('g', { class: 'vp-edges' }), labels = svg('g'), nodesLayer = svg('g');
    canvas.append(edgesLayer, labels, nodesLayer);
    const pairs = new Set(graph.edges.map(edge => edge.from + '\u0000' + edge.to));
    const r = layout.radius;
    const focus = session.selection.vertex;
    for (const edge of edges) {
      const a = layout.pos.get(edge.from), b = layout.pos.get(edge.to);
      const self = edge.from === edge.to;
      const twoWay = !undirected && !self && pairs.has(edge.to + '\u0000' + edge.from);
      const geo = self ? L.loop(a, r, layout.center) : L.arc(a, b, r, twoWay ? 16 : 0);
      const near = focus && (edge.from === focus || (undirected && edge.to === focus));
      const path = svg('path', { d: geo.d, class: 'vp-edge' + (near ? ' hot' : '') + (focus && !near ? ' dim' : ''),
        'marker-end': undirected ? null : 'url(#vp-arrow)' });
      path.append(svg('title', {}, labelOf(graph, edge.from) + (undirected ? ' — ' : ' → ') + labelOf(graph, edge.to) +
        (edge.weight !== undefined ? ' (가중치 ' + edge.weight + ')' : '') + (edge.count > 1 ? ' ×' + edge.count : '')));
      edgesLayer.append(path);
      const tag = [edge.weight, edge.count > 1 ? '×' + edge.count : null].filter(item => item != null).join(' ');
      if (tag) labels.append(svg('text', { x: geo.mid.x, y: geo.mid.y - 3, class: 'vp-elabel', 'text-anchor': 'middle' }, tag));
    }
    for (const vertex of vertices) {
      const p = layout.pos.get(vertex.id);
      const mark = marks.get(vertex.id);
      const states = graphMarkLabels(mark);
      const isolated = !graph.edges.some(edge => edge.from === vertex.id || edge.to === vertex.id);
      const group = svg('g', { class: 'vp-vertex' + (mark?.visited ? ' visited' : '') + (mark?.queued ? ' queued' : '') +
        (focus === vertex.id ? ' sel' : '') + (focus && focus !== vertex.id && !graph.vertices.find(item => item.id === focus)?.neighbors.includes(vertex.id) ? ' dim' : '') +
        (vertex.partial ? ' partial' : '') + (isolated ? ' isolated' : ''), tabindex: '0', role: 'button', 'data-pick': '',
        'aria-label': ['정점 ' + vertex.label, ...states].join(' · ') });
      group.append(svg('circle', { cx: p.x, cy: p.y, r }));
      group.append(svg('text', { x: p.x, y: p.y + 4, 'text-anchor': 'middle', class: 'vp-nlabel' }, clip(vertex.label, 5)));
      if (states.length) group.append(svg('text', { x: p.x, y: p.y - r - 4, 'text-anchor': 'middle',
        class: 'vp-ptr' }, states.map(label => label.split(' ')[0]).join(' ')));
      if (mark?.names.length) {
        const below = p.y > layout.center;
        group.append(svg('text', { x: p.x, y: below ? p.y + r + 14 : p.y - r - 6, 'text-anchor': 'middle', class: 'vp-ptr' },
          clip(mark.names.join(', '), 14)));
      }
      group.addEventListener('click', () => {
        session.selection.vertex = focus === vertex.id ? null : vertex.id;
        render();
      });
      nodesLayer.append(group);
    }
    stage.append(canvas);

    const summary = [MODE_LABEL[graph.mode] + ' · 정점 ' + graph.vertices.length + '개 · 간선 ' +
      (undirected ? VM.undirectedEdges(graph).length : graph.edges.length) + '개' + (undirected ? ' (무방향)' : '')];
    if (graph.weighted) summary.push('숫자 = 가중치');
    if (graph.notes.partial) summary.push('기록이 잘린 행이 있어 일부만 보여요 (빈 칸을 0으로 채우지 않아요)');
    if (graph.notes.outOfRange) summary.push('범위 밖 이웃 ' + graph.notes.outOfRange + '개는 그리지 않았어요');
    if (graph.notes.unresolvedRows) summary.push('따라갈 수 없는 행 ' + graph.notes.unresolvedRows + '개');
    if (graph.notes.omittedVertices || hidden) summary.push('정점 ' + (graph.notes.omittedVertices + hidden) + '개 생략' +
      (hidden ? ' (정점을 고르면 그 주변만 보여요)' : ''));
    if (hiddenEdges) summary.push('간선 ' + hiddenEdges + '개 생략');
    if ([...marks.values()].some(mark => mark.visited)) note(info, '✓ 방문', 'key-visited');
    if ([...marks.values()].some(mark => mark.queued)) note(info, '▣ 큐/스택에 있음', 'key-queued');
    if ([...marks.values()].some(mark => mark.names.length)) summary.push('정점 아래 글자 = 그 정점을 가리키는 변수');
    note(info, summary.join(' · '));
    const picked = focus && graph.vertices.find(item => item.id === focus);
    if (picked) {
      const incoming = graph.edges.filter(edge => edge.to === picked.id).map(edge => labelOf(graph, edge.from));
      info.append(detailTable('정점 ' + picked.label, [
        ['나가는 이웃', picked.neighbors.map(id => labelOf(graph, id)).join(', ') || '없음'],
        ['들어오는 정점', incoming.join(', ') || '없음'],
        ['원본', picked.source ?? '(이웃으로만 등장)']
      ]));
    }
  }

  const labelOf = (graph, id) => graph.vertices.find(item => item.id === id)?.label ?? id;

  registerTab({ id: 'structure', label: '🌳 트리 · 연결 리스트', render: renderStructure });
  registerTab({ id: 'graph', label: '🕸 그래프', render: renderGraph });

  if (typeof document !== 'undefined' && document.getElementById('py-vpanel')) ensure();

  const helpers = { el, svg, note, picker, svgRoot, detailTable, clip };
  return { attach, update, detach, setVisible, registerTab, helpers, graphMarkLabels,
    render: () => session && render(), requestRender: () => schedule(false) };
})();
