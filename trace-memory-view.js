'use strict';

globalThis.CodeVisualizer ??= {};
CodeVisualizer.memory = (() => {
  const { index, visit, dereference, sameValue, cellPairs } = CodeVisualizer.model;
  const hex = address => '0x' + (address >>> 0).toString(16);
  const addressKey = address => 'address:' + address;
  const anchor = key => key == null ? '' : ' data-target="' + esc(key) + '"';
  const atAddress = address => address === undefined ? '' : anchor(addressKey(address));
  const changedClass = yes => yes ? ' changed' : '';
  const isScalar = value => value.tag === 'scalar' || value.tag === 'pointer';
  const indexed = value => value.tag === 'sequence' && value.kind !== 'set';
  const indexName = /^(i|j|k|l|r|lo|hi|low|high|mid|left|right|start|end|idx|index|pivot|ptr|front|rear|top|p1|p2|min_idx|max_idx|min_i|max_i)$/;

  function prepare(step, previous) {
    const lookup = index(step);
    const old = previous && index(previous);
    const roots = new Map(), incoming = new Map();
    const count = map => value => {
      if (value.tag === 'reference') map.set(value.targetId, (map.get(value.targetId) ?? 0) + 1);
    };
    for (const frame of step.frames) for (const binding of frame.vars) visit(binding.value, count(roots));
    visit(step.returnValue, count(roots));
    for (const entry of step.heap) visit(entry.value, count(incoming));

    const inline = new Set(), embedded = new Set();
    for (const { id, value } of step.heap) {
      if (value.tag === 'sequence' && value.items.length <= 12 &&
          value.items.every(item => item.value.tag === 'scalar') &&
          !roots.has(id) && incoming.get(id) === 1) {
        inline.add(id);
        embedded.add(id);
      }
    }
    // Keep independently referenced matrix rows visible as heap objects.
    for (const { value } of step.heap) {
      const rows = matrixRows(value, lookup);
      if (!rows) continue;
      for (const row of rows) {
        if (row.reference && !roots.has(row.reference) && incoming.get(row.reference) === 1) {
          embedded.add(row.reference);
          inline.delete(row.reference);
        }
      }
    }

    const oldFrames = new Map(previous?.frames.map(frame => [frame.id, new Map(
      frame.vars.map(binding => [binding.name, binding.value])
    )]));
    const active = step.frames.at(-1);
    const ints = new Map();
    const scan = frame => {
      for (const { name, value } of frame?.vars ?? []) {
        if (value.tag === 'scalar' && value.kind === 'int' && Number.isInteger(value.number) && !ints.has(name)) {
          ints.set(name, value.number);
        }
      }
    };
    scan(active);
    const hasActiveArray = active?.vars.some(binding => dereference(binding.value, lookup, indexed));
    const outer = !hasActiveArray && step.frames[0]?.kind !== 'call' ? step.frames[0] : null;
    scan(outer);
    const focusedArrays = new Set();
    for (const frame of [active, outer]) {
      for (const { value } of frame?.vars ?? []) {
        const array = dereference(value, lookup, indexed);
        if (array) focusedArrays.add(array);
      }
    }
    const pair = cellPairs.find(([row, column]) => ints.has(row) && ints.has(column));
    return { lookup, old, inline, embedded, oldFrames, ints, focusedArrays,
      focus: pair?.map(name => ints.get(name)) };
  }

  function matrixRows(value, lookup) {
    if (value.tag !== 'sequence' || !['list', 'array'].includes(value.kind) ||
        !value.items.length || (value.kind === 'list' && value.items.length > 40)) return null;
    const rows = value.items.map(item => ({
      address: item.address,
      reference: item.value.tag === 'reference' ? item.value.targetId : undefined,
      sequence: dereference(item.value, lookup, indexed)
    }));
    if (rows.some(row => !row.sequence)) return null;
    return value.kind === 'list' && rows.some(row =>
      row.sequence.items.some(item => item.value.tag !== 'scalar')) ? null : rows;
  }

  function renderMarkup(step, previous, language) {
    const ctx = prepare(step, previous);
    const { lookup, old } = ctx;
    const addressChanged = (address, value) => old && !old.addresses.get(address)?.some(item => sameValue(item, value));
    // Without addresses, compare against the same index of the previous container;
    // a newly appended item counts as changed once that container already existed.
    const cellChanged = (item, container, i) => item.address === undefined
      ? !!old && Array.isArray(container?.items) && !sameValue(container.items[i]?.value, item.value)
      : isScalar(item.value) && addressChanged(item.address, item.value);

    function matrix(value, rows, prior) {
      const columns = Math.max(...rows.map(row => row.sequence.items.length));
      let html = '<table class="matrix"><tr><th></th>' +
        Array.from({ length: columns }, (_, column) => '<th>' + column + '</th>').join('') + '</tr>';
      rows.forEach((row, r) => {
        const key = row.reference ?? (row.address === undefined ? undefined : addressKey(row.address));
        const oldRow = row.reference ? old?.heap.get(row.reference)?.value : prior?.items?.[r]?.value;
        html += '<tr' + anchor(key) + '><th>' + r + '</th>';
        for (let c = 0; c < columns; c++) {
          const item = row.sequence.items[c];
          if (!item) {
            html += '<td style="border:0"></td>';
            continue;
          }
          const focus = ctx.focusedArrays.has(value) && ctx.focus?.[0] === r && ctx.focus[1] === c;
          html += '<td' + atAddress(item.address) + ' class="' +
            changedClass(cellChanged(item, oldRow, c)) + (focus ? ' focus' : '') +
            '">' + renderValue(item.value, oldRow?.items?.[c]?.value) + '</td>';
        }
        html += '</tr>';
      });
      return html + '</table>';
    }

    function sequence(value, prior) {
      const rows = matrixRows(value, lookup);
      if (rows) return matrix(value, rows, prior);
      const cStructs = value.kind === 'array' && value.items[0]?.value.tag === 'record';
      let html = '<div class="' + (cStructs ? 'sarr' : 'arr kind-' + esc(value.kind)) + '">';
      value.items.forEach((item, i) => {
        const previousValue = prior?.items?.[i]?.value;
        const content = renderValue(item.value, previousValue);
        if (cStructs) {
          html += '<div class="srow"' + atAddress(item.address) +
            '><span class="sidx">[' + i + ']</span>' + content + '</div>';
          return;
        }
        const pointers = ctx.focusedArrays.has(value) && indexed(value)
          ? [...ctx.ints].filter(([name, position]) => position === i && indexName.test(name)).map(([name]) => esc(name))
          : [];
        html += '<div class="cell' + changedClass(cellChanged(item, prior, i)) +
          (pointers.length ? ' pointed' : '') + '"' + atAddress(item.address) + '>' +
          '<div class="idx">' + (value.kind === 'set' ? '' : i) + '</div><div class="cv">' + content + '</div>' +
          (pointers.length ? '<div class="ptr">' + pointers.join(',') + '</div>' : '') + '</div>';
      });
      if (!value.items.length) html += '<div class="empty">(비어 있음)</div>';
      if (value.length > value.items.length) html += '<div class="more">… +' + (value.length - value.items.length) + '개</div>';
      html += '</div>';
      if (value.isChar) {
        const bytes = [];
        for (const { value: item } of value.items) {
          if (item.kind !== 'char' || !item.number) break;
          bytes.push(item.number & 255);
        }
        html += '<div class="strline">문자열로 읽으면: <code>"' +
          esc(new TextDecoder().decode(Uint8Array.from(bytes))) + '"</code></div>';
      }
      return html;
    }

    function renderValue(value, prior) {
      if (value.tag === 'scalar') return '<span class="pv k-' + esc(value.kind) + '">' + esc(value.text) + '</span>';
      if (value.tag === 'opaque') return '<div class="repr">' + esc(value.text) + '</div>';
      if (value.tag === 'reference' || value.tag === 'pointer') {
        const pointer = value.tag === 'pointer';
        const id = pointer ? addressKey(value.address) : value.targetId;
        if (ctx.inline.has(id)) {
          const seq = lookup.heap.get(id).value;
          const oldSeq = old?.heap.get(id)?.value;
          const [left, right] = ({ set: ['{', '}'], tuple: ['(', ')'] })[seq.kind] ?? ['[', ']'];
          const items = seq.items.map((item, i) => '<span class="ic' +
            changedClass(old && !sameValue(oldSeq?.items[i]?.value, item.value)) + '">' +
            esc(item.value.text) + '</span>').join('');
          return '<span class="inl"' + anchor(id) + '><span class="br">' + left + '</span>' +
            items + '<span class="br">' + right + '</span></span>';
        }
        const text = pointer ? value.text : '객체 #' + id.replace(/^object:/, '');
        return '<span class="ref-dot" data-edge="' + esc(id) + '" title="' + esc(text) +
          ' 를 가리킴"></span>' + (pointer ? '<span class="hex">' + esc(text) + '</span>' : '');
      }
      if (value.tag === 'sequence') return sequence(value, prior);
      if (value.tag === 'record') {
        const fields = new Map(prior?.fields?.map(field => [field.name, field.value]));
        const rows = value.fields.map(field => {
          const was = fields.get(field.name);
          const changed = field.address === undefined ? prior && !sameValue(was, field.value)
            : isScalar(field.value) && addressChanged(field.address, field.value);
          return '<tr' + atAddress(field.address) + ' class="' + changedClass(changed) +
            '"><td class="k">.' + esc(field.name) + '</td><td>' + renderValue(field.value, was) + '</td></tr>';
        }).join('');
        return '<table class="kv">' + rows + '</table>' + (rows ? '' : '<div class="empty">(속성 없음)</div>');
      }
      const entries = new Map(prior?.entries?.map(entry => [JSON.stringify(entry.key), entry.value]));
      const rows = value.entries.map(({ key, value: item }) => {
        const was = entries.get(JSON.stringify(key));
        return '<tr class="' + changedClass(prior && !sameValue(was, item)) + '"><td class="k">' +
          renderValue(key) + '</td><td>' + renderValue(item, was) + '</td></tr>';
      }).join('');
      return '<table class="kv">' + rows + '</table>' + (rows ? '' : '<div class="empty">(비어 있음)</div>');
    }

    const c = language === 'c';
    let frames = '<div class="vcol frames"><div class="colhead">' +
      (c ? '스택 · 함수 호출마다 프레임 (위 → 아래로 호출)' : '변수 · 호출 스택 (위 → 아래로 호출)') + '</div>';
    step.frames.forEach((frame, i) => {
      const current = i === step.frames.length - 1;
      const name = frame.name;
      const title = frame.kind === 'global' ? '🌐 전역 변수' : frame.kind === 'static'
        ? '🌐 static 필드 (클래스 변수)' : name.startsWith('new ') ? '🔧 ' + esc(name.slice(4)) + ' 생성자'
          : '🔧 ' + esc(name) + '()';
      const highlight = current && (frame.kind === 'call' || !c && step.frames.length === 1);
      let rows = frame.vars.map(binding => {
        const { address, value, type } = binding;
        const was = ctx.oldFrames.get(frame.id)?.get(binding.name);
        const changed = address === undefined ? old && !sameValue(was, value)
          : isScalar(value) && addressChanged(address, value);
        return '<tr' + atAddress(address) + ' class="' + changedClass(changed) + '"><td class="vn">' +
          (type ? '<span class="vt">' + esc(type) + (binding.static ? ' <b>static</b>' : '') + '</span> ' : '') +
          esc(binding.name) + (address === undefined ? '' : '<div class="vaddr">' + hex(address) + '</div>') +
          '</td><td class="vv">' + renderValue(value, was) + '</td></tr>';
      }).join('');
      if (current && frame.kind === 'call' && step.event === 'return' && step.returnValue) {
        rows += '<tr class="retrow"><td class="vn">반환값</td><td class="vv">' + renderValue(step.returnValue) + '</td></tr>';
      }
      frames += '<div class="frame' + (highlight ? ' current' : '') + '"><div class="fname">' + title +
        (highlight ? '<span class="badge">' + (frame.kind === 'call' ? '▶ 현재 호출' : '현재 범위') + '</span>' : '') + '</div>' +
        (rows ? '<table class="vars">' + rows + '</table>' : '<div class="novars">' + (c ? '(변수 없음)' : '(아직 변수 없음)') + '</div>') + '</div>';
    });
    frames += '</div>';

    const kinds = { list: '리스트', tuple: '튜플', set: '집합(set)', dict: '딕셔너리' };
    const blocks = step.heap.filter(entry => !ctx.embedded.has(entry.id));
    let heap = '<div class="vcol heap"><div class="colhead">' +
      (c ? '힙 (malloc) · 문자열 상수' : '객체 (리스트 · 딕셔너리 · 인스턴스 …)') + '</div>';
    for (const { id, value, address, label, readonly } of blocks) {
      const prior = old?.heap.get(id);
      const key = address === undefined ? id : addressKey(address);
      const kind = kinds[value.kind] || (value.tag === 'mapping' ? kinds.dict : '값');
      const grid = address === undefined && matrixRows(value, lookup);
      const title = grid ? (label ? value.type + ' 2차원 배열' : '2차원 리스트') + ' · ' + value.length + '행'
        : label || (value.tag === 'record' ? (value.type || '객체') + ' 인스턴스'
          : value.type && !kinds[value.type] ? value.type + ' (' + kind + ')' : kind);
      heap += '<div class="hobj' + (old && !prior ? ' new' : '') + (readonly ? ' ro' : '') + '"' +
        anchor(key) + '><div class="htitle">' + esc(title) +
        (!grid && address === undefined && value.length !== undefined ? ' · 길이 ' + value.length : '') +
        ' <span class="hid">' + (address === undefined ? '#' + esc(id.replace(/^object:/, '')) : hex(address)) +
        '</span></div>' + renderValue(value, prior?.value) + '</div>';
    }
    if (!blocks.length) heap += '<div class="novars">' +
      (c ? '(없음 — malloc 으로 만든 메모리가 여기에 나타나요)' : '(객체 없음 — 숫자·문자열은 변수 칸에 바로 표시돼요)') + '</div>';
    return '<div class="view-key"><span class="key-change">◆ 값 변경</span> <span class="key-call">▶ 현재 호출</span></div>' +
      '<div class="viz-inner"><svg class="arrows"></svg>' + frames + heap + '</div></div>';
  }

  const LANE_GAPS = [6, 5, 4, 3], LANE_OFFSET = 8, CORNER = 6;
  const CELL = '.cell, table.matrix td';

  /** Orthogonal polyline through `points` with rounded corners. */
  function roundedPath(points) {
    const pts = points.filter((p, i) => !i || p[0] !== points[i - 1][0] || p[1] !== points[i - 1][1]);
    let d = 'M' + pts[0][0] + ',' + pts[0][1];
    for (let i = 1; i < pts.length - 1; i++) {
      const [px, py] = pts[i - 1], [x, y] = pts[i], [nx, ny] = pts[i + 1];
      const r = Math.min(CORNER, Math.hypot(x - px, y - py) / 2, Math.hypot(nx - x, ny - y) / 2);
      d += ' L' + (x - Math.sign(x - px) * r) + ',' + (y - Math.sign(y - py) * r) +
        ' Q' + x + ',' + y + ' ' + (x + Math.sign(nx - x) * r) + ',' + (y + Math.sign(ny - y) * r);
    }
    const [ex, ey] = pts[pts.length - 1];
    return d + ' L' + ex + ',' + ey;
  }

  /**
   * Stacked (one-column) layout: every arrow leaves its dot to the right (or below its cell),
   * runs along a lane in the right-hand gutter and enters the target from the right
   * (or from above when the target is a cell in a row), so it never crosses a variable name.
   * Lanes whose vertical spans overlap are spread apart; the gap narrows (6 → 3px) when the
   * lanes would not otherwise fit inside `room`.
   */
  function gutterRoutes(edges, blocks, room) {
    const routes = edges.map(({ a, b, dot, el }) => {
      const x1 = a.left + a.width / 2, y1 = a.top + a.height / 2;
      const end = el.matches(CELL)
        ? [[b.left + b.width / 2, b.top - 4], [b.left + b.width / 2, b.top - 1]]
        : [[b.right + 3, b.top + Math.min(16, b.height / 2)]];
      const start = [[x1, y1]];
      const sourceCell = dot.closest(CELL);
      if (sourceCell) start.push([x1, rel(sourceCell).bottom + 3]);
      else if (dot.nextElementSibling?.classList.contains('hex')) {
        // C pointer: the address text follows the dot, so run along the row's border instead of through it.
        const row = rel(dot.closest('tr, .srow') ?? dot.parentElement);
        start.push([x1, end[0][1] < y1 ? row.top : row.bottom]);
      }
      const ys = start[start.length - 1][1], ye = end[0][1];
      const lo = Math.min(ys, ye), hi = Math.max(ys, ye);
      const edge = Math.max(x1, b.right, ...blocks.filter(r => r.bottom >= lo && r.top <= hi).map(r => r.right));
      return { start, end, ys, ye, lo, hi, edge };
    });
    const order = [...routes].sort((p, q) => (p.hi - p.lo) - (q.hi - q.lo));
    let widest = 0;
    for (const gap of LANE_GAPS) {
      const placed = [];
      for (const route of order) {
        route.x = route.edge + LANE_OFFSET;
        while (placed.some(p => p.lo <= route.hi + 2 && route.lo <= p.hi + 2 && Math.abs(p.x - route.x) < gap)) {
          route.x += gap;
        }
        placed.push(route);
      }
      widest = Math.max(...routes.map(r => r.x));
      if (widest + 3 <= room) break;
    }
    return { widest, paths: routes.map(r => roundedPath([...r.start, [r.x, r.ys], [r.x, r.ye], ...r.end])) };
  }

  let rel = null;   // rect relative to the .viz-inner being drawn

  function drawArrows(root) {
    const inner = root.querySelector('.viz-inner');
    if (!inner) return;
    const svg = inner.querySelector('svg.arrows');
    if (!root.clientWidth) return;
    const vertical = getComputedStyle(inner).flexDirection === 'column';
    const base = inner.getBoundingClientRect();
    svg.setAttribute('width', 0);
    svg.setAttribute('height', 0);
    svg.setAttribute('width', inner.scrollWidth);
    svg.setAttribute('height', inner.scrollHeight);
    rel = element => {
      const r = element.getBoundingClientRect();
      return { left: r.left - base.left, right: r.right - base.left, top: r.top - base.top,
        bottom: r.bottom - base.top, width: r.width, height: r.height };
    };
    const targets = new Map();
    for (const element of inner.querySelectorAll('[data-target]')) {
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      const area = rect.width * rect.height;
      const key = element.dataset.target;
      if (!targets.has(key) || area < targets.get(key).area) targets.set(key, { rect, area, element });
    }
    let paths = '';
    const edges = [];
    for (const dot of inner.querySelectorAll('[data-edge]')) {
      const target = targets.get(dot.dataset.edge);
      const previousTitle = dot.title.replace(/ \(가리키는 곳이 화면에 없음\)$/, '');
      dot.classList.toggle('dangling', !target);
      dot.title = previousTitle + (target ? '' : ' (가리키는 곳이 화면에 없음)');
      if (!target) continue;
      if (vertical) {
        edges.push({ dot, a: rel(dot), b: rel(target.element), el: target.element });
        continue;
      }
      // Side-by-side layout: the original S-curve from the dot to the target's left edge.
      const a = dot.getBoundingClientRect(), b = target.rect;
      const x1 = a.left + a.width / 2 - base.left, y1 = a.top + a.height / 2 - base.top;
      const x2 = b.left - base.left - 3, y2 = b.top + Math.min(16, b.height / 2) - base.top;
      const bend = Math.max(24, Math.abs(x2 - x1) / 2);
      paths += '<path d="M' + x1 + ',' + y1 + ' C' + (x1 + Math.max(45, bend)) + ',' + y1 + ' ' +
        (x2 - bend) + ',' + y2 + ' ' + x2 + ',' + y2 + '" marker-end="url(#trace-arrow)"/>';
    }
    if (edges.length) {
      const blocks = [...inner.querySelectorAll('.vcol > .frame, .vcol > .hobj')].map(rel);
      // Column headings are full-width blocks: keep lanes clear of their text, not of the whole box.
      for (const head of inner.querySelectorAll('.vcol > .colhead')) {
        const range = document.createRange();
        range.selectNodeContents(head);
        const text = range.getBoundingClientRect();
        if (text.width) blocks.push({ left: text.left - base.left, right: text.right - base.left,
          top: text.top - base.top, bottom: text.bottom - base.top });
      }
      const room = +svg.getAttribute('width');
      const { widest, paths: routed } = gutterRoutes(edges, blocks, room);
      for (const d of routed) paths += '<path class="gutter" d="' + d + '" marker-end="url(#trace-arrow)"/>';
      // Too many lanes even at the narrowest gap: widen the layer (the view then scrolls sideways).
      if (widest + 3 > room) svg.setAttribute('width', Math.ceil(widest + 3));
    }
    svg.innerHTML = '<defs><marker id="trace-arrow" refX="9" refY="5" markerWidth="7" markerHeight="7" ' +
      'viewBox="0 0 10 10" orient="auto"><path class="memory-arrowhead" d="M0,0 L10,5 L0,10 z"/></marker></defs>' + paths;
  }

  function render(root, step, previous, language) {
    const { scrollLeft, scrollTop } = root;
    root.innerHTML = renderMarkup(step, previous, language);
    root.scrollLeft = scrollLeft;
    root.scrollTop = scrollTop;
    requestAnimationFrame(() => drawArrows(root));
  }

  return { render, renderMarkup, drawArrows };
})();
