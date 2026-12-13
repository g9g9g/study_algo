'use strict';
/*
 * 🎮 도트 무대 — 재생 중인 단계를 픽셀아트 게임 화면처럼 보여준다.
 *  - 2차원 배열: 격자 맵 위를 캐릭터가 [i][j] 인덱스를 따라 걸어다니고, 지나간 칸은 발자국이 남는다
 *  - 1차원 배열: 값의 크기만큼 기둥을 세우고, 인덱스 변수(i, j, lo, hi …)마다 캐릭터가 아래에 선다. 자리 바꿈은 기둥이 점프!
 *  - 배열이 없으면: 변수 상자들 사이를 캐릭터가 오가며 값이 바뀌는 상자를 가리킨다
 *  - 오른쪽: 함수 호출 스택을 블록 탑으로 (재귀 = 탑이 쌓였다 무너짐)
 *  - print 하면 캐릭터가 말풍선으로 출력한다
 * Python / Java / C 단계 데이터를 공통 모양으로 바꿔서(dotNorm) 그린다.
 */

const DOT = {
  on: false, canvas: null, ctx: null, bubble: null, W: 0, H: 0, S: 3,
  plan: null, planFor: null, idx: -1, raf: 0,
  view: null,
};

/* ---------------- 3x5 픽셀 글꼴 ---------------- */
const DOT_FONT = (() => {
  const g = {
    '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111', '4': '101101111001001',
    '5': '111100111001111', '6': '111100111101111', '7': '111001010010010', '8': '111101111101111', '9': '111101111001111',
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
    F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
    K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010',
    P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
    U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
    Z: '111001010100111', ' ': '000000000000000', '-': '000000111000000', '.': '000000000000010', ',': '000000000010100',
    ':': '000010000010000', ';': '000010000010100', "'": '010010000000000', '"': '101101000000000', '[': '110100100100110',
    ']': '011001001001011', '(': '010100100100010', ')': '010001001001010', '=': '000111000111000', '+': '000010111010000',
    '*': '000101010101000', '/': '001001010100100', '?': '111001010000010', '!': '010010010000010', '#': '101111101111101',
    '<': '001010100010001', '>': '100010001010100', '_': '000000000000111', '%': '101001010100101', '|': '010010010010010',
    '^': '010101000000000', '&': '010101010101011', '{': '011010110010011', '}': '110010011010110', '~': '000011110000000',
    '@': '111101111100011', '$': '011110010011110',
  };
  const m = new Map();
  for (const [k, v] of Object.entries(g)) m.set(k, v);
  return m;
})();

function dotText(ctx, str, x, y, color, opts = {}) {
  str = String(str).toUpperCase();
  const sc = opts.scale || 1;
  if (opts.center) x -= Math.floor(dotTextW(str, sc) / 2);
  if (opts.shadow) dotText(ctx, str, x + sc, y + sc, opts.shadow, { scale: sc });
  ctx.fillStyle = color;
  for (const ch of str) {
    const gl = DOT_FONT.get(ch) || DOT_FONT.get('?');
    for (let i = 0; i < 15; i++) if (gl[i] === '1') ctx.fillRect(x + (i % 3) * sc, y + Math.floor(i / 3) * sc, sc, sc);
    x += 4 * sc;
  }
  return x;
}
const dotTextW = (str, sc = 1) => Math.max(0, String(str).length * 4 * sc - sc);

/* ---------------- 캐릭터 스프라이트 (도트 로봇, 2프레임) ---------------- */
const DOT_SPRITE = [
  ['....y....', '....o....', '.ooooooo.', 'obbbbbbbo', 'oblkblkbo', 'obbbbbbbo', 'obbwwwbbo', '.ooooooo.', '..obbbo..', '.ob...bo.'],
  ['....y....', '....o....', '.ooooooo.', 'obbbbbbbo', 'oblkblkbo', 'obbbbbbbo', 'obbwwwbbo', '.ooooooo.', '..obbbo..', '..ob.bo..'],
];
const DOT_SPRITE_COLORS = ['blue', 'pink', 'green', 'amber', 'purple', 'teal'];
const DOT_PAL = DOT_SPRITE_COLORS.map(() => ({ b: '', l: '' }));
function dotSprite(ctx, x, y, pal, frame, alpha = 1, sc = 1) {
  const map = { o: dotColors.ink, b: pal.b, l: pal.l, k: dotColors.eye, w: dotColors.white, y: dotColors.highlight };
  ctx.globalAlpha = alpha;
  DOT_SPRITE[frame].forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      ctx.fillStyle = map[ch];
      ctx.fillRect(x + c * sc, y + r * sc, sc, sc);
    }
  });
  ctx.globalAlpha = 1;
}

/* ---------------- 단계 데이터 → 공통 모양 ---------------- */
// 값: {t:'num', n, s} | {t:'str', s} | {t:'arr1', key, items:[cell], len} | {t:'arr2', key, rows:[[cell]], nrows, ncols} | {t:'other'}
// cell: {s, n}
function dotStrip(s) {
  s = String(s);
  if (s.length >= 2 && ((s[0] === '"' && s.at(-1) === '"') || (s[0] === "'" && s.at(-1) === "'"))) return s.slice(1, -1);
  return s;
}
function dotPrim(value) {
  if (value.kind === 'func' || value.kind === 'garbage') {
    return { t: 'other', s: value.kind === 'garbage' ? '?' : '' };
  }
  if (value.kind === 'str' || value.kind === 'char') {
    return { t: 'str', s: dotStrip(value.text), n: value.kind === 'char' ? value.number : null };
  }
  return value.number === undefined ? { t: 'str', s: value.text }
    : { t: 'num', n: value.number, s: value.text.replace(/[Lf]$/, '') };
}
const dotCell = v => ({ s: v.s ?? '·', n: v.t === 'num' ? v.n : null });

function dotNorm(step) {
  const { model } = CodeVisualizer;
  const lookup = model.index(step);
  const vars = new Map();
  const calls = model.calls(step);
  const finfo = calls.map(frame => {
    const first = frame.vars.find(({ value }) => value.tag === 'scalar' &&
      ['int', 'float', 'char'].includes(value.kind));
    return first ? first.name + '=' + dotStrip(first.value.text.replace(/[Lf]$/, '')) : '';
  });
  const isSequence = value => value.tag === 'sequence' && value.kind !== 'set';
  const cell = value => value.tag === 'scalar' ? dotCell(dotPrim(value))
    : { s: value.tag === 'reference' ? '[]' : '·', n: null };
  const convert = binding => {
    const { value } = binding;
    if (value.tag === 'scalar') return dotPrim(value);
    const seq = model.dereference(value, lookup, isSequence);
    if (!seq) return { t: 'other' };
    const address = value.tag === 'pointer' ? value.address : binding.address;
    const key = value.targetId ?? 'address:' + address;
    const rows = seq.items.map(item => model.dereference(item.value, lookup, isSequence));
    if (rows.length && rows.every(Boolean)) {
      return { t: 'arr2', key, rows: rows.map(row => row.items.map(item => cell(item.value))),
        nrows: seq.length, ncols: Math.max(...rows.map(row => row.length)) };
    }
    return { t: 'arr1', key, items: seq.items.map(item => cell(item.value)), len: seq.length };
  };
  const scope = step.frames.filter(frame => frame.kind !== 'call');
  if (calls.length) scope.push(calls.at(-1));
  for (const frame of scope) for (const binding of frame.vars) vars.set(binding.name, convert(binding));
  return { vars, frames: calls.map(frame => frame.name), finfo, line: step.line,
    event: step.event, returnText: model.summarize(step.returnValue, lookup) };
}

/* ---------------- 무엇을 무대에 올릴지 한 번 정하기 ---------------- */
function dotPlanFor(steps, code, lang) {
  const norms = steps.map(dotNorm);
  const cands = new Map();
  norms.forEach(nm => nm.vars.forEach((v, name) => {
    if (v.t !== 'arr1' && v.t !== 'arr2') return;
    let c = cands.get(v.key);
    if (!c) { c = { key: v.key, names: new Set(), dim: v.t === 'arr2' ? 2 : 1, size: 0 }; cands.set(v.key, c); }
    c.names.add(name);
    c.size = Math.max(c.size, v.t === 'arr2' ? v.nrows * v.ncols : v.len);
  }));
  const lines = code.split('\n');
  const mentions = name => lines.filter(l => new RegExp(`\\b${name}\\s*\\[`).test(l)).length;
  let best = null, bestScore = -1;
  for (const c of cands.values()) {
    const m = [...c.names].reduce((a, n) => a + mentions(n), 0);
    const score = (c.dim === 2 ? 1000 : 0) + m * 10 + Math.min(c.size, 9);
    if (c.size > 0 && score > bestScore) { best = c; bestScore = score; }
  }
  const plan = { norms, focus: best, pairs: [], idx: [], lang };
  if (!best) return plan;

  // 인덱스 변수 찾기: 코드 속 arr[X][Y] / arr[X] 에서 자주 쓰인 이름
  const names = [...best.names].map(n => n.replace(/[^\w]/g, '')).join('|');
  const count = new Map();
  if (best.dim === 2) {
    const re = new RegExp(`\\b(?:${names})\\s*\\[\\s*([A-Za-z_]\\w*)[^\\[\\]]*\\]\\s*\\[\\s*([A-Za-z_]\\w*)`, 'g');
    for (const m of code.matchAll(re)) count.set(m[1] + ',' + m[2], (count.get(m[1] + ',' + m[2]) || 0) + 1);
    let pairs = [...count.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0].split(','));
    if (!pairs.length) pairs = CodeVisualizer.model.cellPairs.map(p => [...p]);
    const used = new Set();
    for (const p of pairs) {
      if (plan.pairs.length >= 2) break;
      if (used.has(p[0]) && used.has(p[1])) continue;
      plan.pairs.push(p); used.add(p[0]); used.add(p[1]);
    }
  } else {
    const re = new RegExp(`\\b(?:${names})\\s*\\[\\s*([A-Za-z_]\\w*)`, 'g');
    for (const m of code.matchAll(re)) count.set(m[1], (count.get(m[1]) || 0) + 1);
    plan.idx = [...count.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]).slice(0, 5);
    if (!plan.idx.length) plan.idx = ['i', 'j', 'lo', 'hi', 'mid', 'left', 'right'];
  }
  // 값이 한 번도 안 바뀌는 변수(R, C, n 같은 상수)는 캐릭터에서 뺀다 (첫 번째는 남김)
  const varies = name => { const seen = new Set(); for (const nm of norms) { const x = dotInt(nm, name); if (x !== null) seen.add(x); if (seen.size > 1) return true; } return false; };
  plan.pairs = plan.pairs.filter((p, k) => k === 0 || varies(p[0]) || varies(p[1]));
  const vi = plan.idx.filter(varies);
  if (vi.length) plan.idx = vi;
  // 범위를 나타내는 변수(lo, hi, left, right …)도 캐릭터로 (이진 탐색·투 포인터)
  if (best.dim === 1) {
    const RANGE = /^(lo|hi|low|high|left|right|start|end|front|rear|l|r|s|e|p1|p2)$/;
    const extra = new Set();
    norms.forEach(nm => nm.vars.forEach((x, n) => { if (RANGE.test(n) && x.t === 'num') extra.add(n); }));
    for (const n of extra) if (!plan.idx.includes(n) && plan.idx.length < 5) plan.idx.push(n);
  }
  return plan;
}

function dotFocusVal(nm, plan) {
  if (!plan.focus) return null;
  for (const v of nm.vars.values()) if (v.key === plan.focus.key) return v;
  for (const n of plan.focus.names) { const v = nm.vars.get(n); if (v && (v.t === 'arr1' || v.t === 'arr2')) return v; }
  return null;
}
const dotInt = (nm, name) => { const v = nm.vars.get(name); return v && v.t === 'num' && Number.isInteger(v.n) ? v.n : null; };

/* ---------------- 무대 준비 / 진입점 ---------------- */
/* 저해상도 캔버스를 그대로 확대하므로, 소수점 좌표(가운데 정렬·애니메이션 보간)에 그리면
 * 안티앨리어싱된 반쪽 픽셀이 확대되어 글자·스프라이트가 흐리게 뭉개진다.
 * 도트 무대는 fillRect 만 쓰므로, 모든 사각형을 정수 픽셀 경계에 맞춰 그린다. */
function dotSnapPixels(ctx) {
  if (!ctx || ctx.__cvSnapped) return ctx;
  const raw = ctx.fillRect.bind(ctx);
  ctx.fillRect = (x, y, w, h) => {
    const x0 = Math.round(x), y0 = Math.round(y);
    const w0 = Math.round(x + w) - x0, h0 = Math.round(y + h) - y0;
    if (w0 && h0) raw(x0, y0, w0, h0);
  };
  ctx.__cvSnapped = true;
  return ctx;
}

function dotInit(refresh) {
  const box = $('#py-dot');
  DOT.canvas = box.querySelector('canvas');
  DOT.ctx = dotSnapPixels(DOT.canvas.getContext('2d'));
  dotReadPalette();
  window.addEventListener('cv-themechange', () => {
    dotReadPalette();
    if (DOT.on) dotDraw(performance.now());
  });
  DOT.bubble = box.querySelector('.dot-bubble');
  new ResizeObserver(() => { if (DOT.on && box.clientWidth) dotResize(); }).observe(box);
  dotWatchDpr();
  const wide = matchMedia('(min-width: 1440px)');
  const togetherButton = $('#py-view-together');
  const buttons = $$('.vizmode button');
  let mode = 'mem', together = false;

  try {
    const saved = JSON.parse(localStorage.getItem('cv-trace-layout'));
    if (['mem', 'dot', 'structure'].includes(saved?.mode)) mode = saved.mode;
    together = saved?.together === true;
  } catch {}

  function saveLayout() {
    try { localStorage.setItem('cv-trace-layout', JSON.stringify({ mode, together })); } catch {}
  }

  function applyLayout(trigger) {
    const structure = mode === 'structure';
    const canSplit = structure && wide.matches;
    const split = canSplit && together;
    const useDot = mode === 'dot';
    const dotChanged = DOT.on !== useDot;
    const memory = $('#py-memory'), visual = $('#py-vpanel'), dotView = $('#py-dot-view');
    const showMemory = mode === 'mem' || split;
    const selected = [...buttons].find(button => button.dataset.vm === mode);
    const active = document.activeElement;
    if ((!canSplit && active === togetherButton) || (!structure && visual.contains(active)) ||
        (!useDot && dotView.contains(active)) || (!showMemory && memory.contains(active))) {
      (trigger ?? selected).focus({ preventScroll: true });
    }
    buttons.forEach(button => {
      button.classList.toggle('on', button === selected);
      button.setAttribute('aria-pressed', String(button === selected));
    });
    togetherButton.classList.toggle('hidden', !canSplit);
    togetherButton.classList.toggle('on', split);
    togetherButton.setAttribute('aria-pressed', String(split));
    $('.workspace-views').classList.toggle('split', split);
    memory.classList.toggle('hidden', !showMemory);
    dotView.classList.toggle('hidden', !useDot);
    CodeVisualizer.visual.setVisible(structure);

    DOT.on = useDot;
    if (dotChanged && DOT.on) {
      dotResize();
      dotLoop();
    } else if (dotChanged) {
      cancelAnimationFrame(DOT.raf);
      DOT.raf = 0;
      DOT.bubble.classList.add('hidden');
    }
    refresh();
  }

  buttons.forEach(button => button.addEventListener('click', () => {
    mode = button.dataset.vm;
    applyLayout(button);
    saveLayout();
  }));
  togetherButton.addEventListener('click', () => {
    together = !together;
    applyLayout(togetherButton);
    saveLayout();
  });
  wide.addEventListener('change', () => applyLayout());
  applyLayout();
}

/* 캔버스 1픽셀 = 화면(기기) 픽셀 정수 개가 되도록 CSS 배율을 고른다.
 * Windows 125%·150% 배율에서 CSS 3px 은 기기 3.75·4.5px 이라 굵기가 다른 열이 섞였다. */
function dotScaleFor(cssWidth, dpr) {
  const base = cssWidth >= 900 ? 4 : 3;
  const device = Math.max(1, Math.round(base * dpr));
  return device / dpr;
}

function dotWatchDpr() {
  if (typeof window === 'undefined' || !window.matchMedia) return;
  const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
  mq.addEventListener?.('change', () => { if (DOT.on) dotResize(); dotWatchDpr(); }, { once: true });
}

function dotResize() {
  const box = $('#py-dot');
  const w = Math.max(240, box.clientWidth), h = Math.max(180, box.clientHeight);
  DOT.S = dotScaleFor(w, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  DOT.W = Math.floor(w / DOT.S);
  DOT.H = Math.floor(h / DOT.S);
  DOT.canvas.width = DOT.W; DOT.canvas.height = DOT.H;
  DOT.canvas.style.width = DOT.W * DOT.S + 'px';
  DOT.canvas.style.height = DOT.H * DOT.S + 'px';
  DOT.ctx.imageSmoothingEnabled = false;
}

function dotIdle() {
  DOT.view = null;
  DOT.idleT0 = performance.now();
  $('#py-dot-summary').textContent = '실행 기록이 생기면 코드 줄, 인덱스와 호출 스택이 여기에 표시돼요.';
}

/** pyGo 에서 단계가 바뀔 때마다 호출 */
function dotRender(trace, code, i, jump = false) {
  if (!DOT.on) return;
  if (DOT.planFor !== trace) {
    DOT.plan = dotPlanFor(trace.steps, code, trace.language);
    DOT.planFor = trace;
    DOT.view = null;
  }
  const plan = DOT.plan;
  const nm = plan.norms[i];
  const gap = CodeVisualizer.player.gapBefore(trace.steps[i], trace.steps[i - 1]);
  const prev = i > 0 && !gap ? plan.norms[i - 1] : null;
  const now = performance.now();
  const speed = +$('#py-speed').value || 800;
  const near = DOT.view && Math.abs(i - DOT.idx) === 1;
  const v = DOT.view || { chars: new Map(), cam: { x: 0, y: 0 }, moves: [] };
  v.t0 = now;
  v.dur = jump || !near ? 1 : Math.max(110, Math.min(450, speed * 0.7));
  v.i = i;
  v.nm = nm;
  v.prev = near && i > DOT.idx ? prev : (i > 0 ? prev : null);
  v.forward = near && i > DOT.idx;

  // 캐릭터 목표 위치
  const fv = dotFocusVal(nm, plan);
  const pv = prev ? dotFocusVal(prev, plan) : null;
  v.focus = fv;
  v.changed = new Set();
  v.moves = [];
  if (fv && pv && fv.t === pv.t) {
    if (fv.t === 'arr2') {
      fv.rows.forEach((row, r) => row.forEach((c, cc) => { const o = pv.rows[r]?.[cc]; if (o && o.s !== c.s) v.changed.add(r + ',' + cc); }));
    } else {
      const ch = [];
      fv.items.forEach((c, k) => { const o = pv.items[k]; if (o && o.s !== c.s) { v.changed.add(String(k)); ch.push(k); } });
      // 자리 이동(스왑·밀기) 찾기: 새 값이 바뀐 다른 칸의 예전 값이면 그 칸에서 날아온 것
      const used = new Set();
      for (const a of ch) {
        const b = ch.find(b2 => b2 !== a && !used.has(b2) && pv.items[b2].s === fv.items[a].s);
        if (b !== undefined) { v.moves.push({ to: a, from: b }); used.add(b); }
      }
    }
  }

  const targets = [];
  if (fv && fv.t === 'arr2') {
    plan.pairs.forEach((p, k) => {
      const r = dotInt(nm, p[0]), c = dotInt(nm, p[1]);
      if (r !== null && c !== null) targets.push({ id: p.join(','), label: p.join(','), x: c, y: r, pal: DOT_PAL[k === 0 ? 0 : 4], ghost: k > 0 });
    });
    if (!targets.length && v.changed.size) {
      const [r, c] = [...v.changed][0].split(',').map(Number);
      targets.push({ id: '*', label: '', x: c, y: r, pal: DOT_PAL[0] });
    }
  } else if (fv && fv.t === 'arr1') {
    let k = 0;
    for (const n of plan.idx) {
      const x = dotInt(nm, n);
      if (x === null) continue;
      targets.push({ id: n, label: n, x, y: 0, pal: DOT_PAL[k % DOT_PAL.length] });
      k++;
    }
    if (!targets.length && v.changed.size) targets.push({ id: '*', label: '', x: +[...v.changed][0], y: 0, pal: DOT_PAL[0] });
  } else {
    // 배열 없음: 바뀐 변수 상자 옆으로
    const names = dotScalarNames(nm);
    let at = -1;
    if (prev) names.forEach((n, k) => { const a = nm.vars.get(n), b = prev.vars.get(n); if (at < 0 && (!b || a.s !== b.s)) at = k; });
    const old = v.chars.get('*');
    targets.push({ id: '*', label: '', x: at >= 0 ? at : (old ? old.tx : 0), y: 0, pal: DOT_PAL[0] });
  }

  const locations = targets.filter(target => target.label).map(target =>
    target.label + ' = ' + (fv?.t === 'arr2' ? '(' + target.y + ', ' + target.x + ')' : target.x));
  $('#py-dot-summary').textContent = [
    nm.line == null ? '코드 줄 정보 없음' : nm.line + '번째 줄',
    '인덱스: ' + (locations.join(', ') || '표시된 인덱스 없음'),
    '호출 스택: ' + (nm.frames.join(' → ') || '호출 없음'),
    v.changed.size ? '◆ 값 변경 ' + v.changed.size + '칸' : '',
    gap ? '기록 생략 뒤의 상태' : ''
  ].filter(Boolean).join(' · ');

  const next = new Map();
  for (const t of targets) {
    const o = v.chars.get(t.id);
    const fx = o ? o.cx : t.x, fy = o ? o.cy : t.y;
    next.set(t.id, { ...t, fx, fy, tx: t.x, ty: t.y, cx: fx, cy: fy });
  }
  v.chars = next;

  // 발자국: 첫 번째 캐릭터가 지나온 칸들
  if (fv && fv.t === 'arr2' && plan.pairs.length) {
    const [pr, pc] = plan.pairs[0];
    v.trail = new Set();
    for (let k = 0; k <= i; k++) {
      const r = dotInt(plan.norms[k], pr), c = dotInt(plan.norms[k], pc);
      if (r !== null && c !== null) v.trail.add(r + ',' + c);
    }
  } else v.trail = null;

  // 말풍선: 이번 단계에 새로 출력된 글
  v.say = null;
  const curSt = trace.steps[i], prevSt = trace.steps[i - 1];
  if (curSt.event === 'error') v.say = { text: '💥 ' + (curSt.message || '오류!'), err: true };
  else if (prevSt && curSt.stdoutEnd > prevSt.stdoutEnd) {
    const txt = trace.stdout.slice(prevSt.stdoutEnd, curSt.stdoutEnd).replace(/\s+$/, '');
    if (txt) v.say = { text: txt.length > 60 ? txt.slice(0, 59) + '…' : txt };
  }
  v.stackGrow = prev && nm.frames.length > prev.frames.length;
  v.stackShrink = prev && nm.frames.length < prev.frames.length;

  DOT.view = v;
  DOT.idx = i;
  dotLoop();
}

function dotScalarNames(nm) {
  return [...nm.vars.entries()].filter(([, x]) => x.t === 'num' || x.t === 'str').map(([n]) => n).slice(0, 24);
}

function dotLoop() {
  if (DOT.raf || !DOT.on) return;
  const tick = () => {
    DOT.raf = 0;
    if (!DOT.on) return;
    dotDraw(performance.now());
    DOT.raf = requestAnimationFrame(tick);
  };
  DOT.raf = requestAnimationFrame(tick);
}

/* ---------------- 그리기 ---------------- */
const dotColors = Object.create(null);
const DOT_COLOR_ROLES = [
  'ink', 'eye', 'white', 'highlight', 'sky', 'sky-grid',
  'grid', 'floor', 'floor-alt', 'text', 'muted', 'trail',
  'wall', 'wall-light', 'unknown', 'hud-error', 'shadow', 'hud-bg',
  'hud-return', 'hud-reference', 'error-overlay', 'unknown-text', 'label-bg', 'ghost-text',
  'range-error', 'rail', 'bar-odd', 'bar-even', 'bevel-light', 'bevel-shadow',
  'crate-border', 'crate-bg', 'crate-change', 'crate-label-bg', 'crate-label-fg', 'stack-top',
  'stack-frame', 'stack-top-light', 'stack-frame-light', 'bar-label', 'crate-value',
];

function dotReadPalette() {
  const computed = getComputedStyle(DOT.canvas);
  const read = role => computed.getPropertyValue('--dot-' + role).trim();
  for (const role of DOT_COLOR_ROLES) dotColors[role] = read(role);
  DOT_SPRITE_COLORS.forEach((color, index) => {
    DOT_PAL[index].b = read('sprite-' + color);
    DOT_PAL[index].l = read('sprite-' + color + '-light');
  });
}
const ease = p => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);

function dotFit(s, max) {
  s = String(s);
  if (s.length <= max) return s;
  const n = Number(s);
  if (isFinite(n) && Math.abs(n) >= 1000) {
    const units = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
    for (const [u, sfx] of units) if (Math.abs(n) >= u) { const t = Math.trunc(n / u) + sfx; if (t.length <= max) return t; }
  }
  return s.slice(0, Math.max(1, max - 1)) + '.';
}

function dotDraw(now) {
  const ctx = DOT.ctx, W = DOT.W, H = DOT.H;
  if (!ctx || !W) return;
  ctx.fillStyle = dotColors.sky; ctx.fillRect(0, 0, W, H);
  // 별 배경
  ctx.fillStyle = dotColors['sky-grid'];
  for (let k = 0; k < 40; k++) ctx.fillRect((k * 53) % W, (k * 97) % H, 1, 1);

  const v = DOT.view;
  if (!v) {
    dotText(ctx, 'PRESS RUN', W / 2, H / 2 - 14, dotColors.text, { center: true, scale: 2, shadow: dotColors.shadow });
    const f = Math.floor(now / 350) % 2;
    dotSprite(ctx, Math.floor(W / 2) - 4, Math.floor(H / 2) + 4 - f, DOT_PAL[0], f);
    DOT.bubble.classList.add('hidden');
    return;
  }
  const p = ease(Math.min(1, (now - v.t0) / v.dur));
  const moving = p < 1;
  for (const c of v.chars.values()) { c.cx = c.fx + (c.tx - c.fx) * p; c.cy = c.fy + (c.ty - c.fy) * p; }

  const TW = Math.min(84, Math.max(56, Math.floor(W * 0.2)));
  const stage = { x: 4, y: 14, w: W - TW - 10, h: H - 14 - 22 };
  const nm = v.nm;

  // HUD
  ctx.fillStyle = dotColors['hud-bg']; ctx.fillRect(0, 0, W, 11);
  let hx = dotText(ctx, `LINE ${nm.line}`, 3, 3, dotColors.highlight);
  if (nm.event === 'return') {
    const rv = dotStrip(nm.returnText);
    hx = dotText(ctx, `  RETURN ${dotFit(rv, 10)}`, hx, 3, dotColors['hud-return']);
  } else if (nm.event === 'error') hx = dotText(ctx, '  ERROR!', hx, 3, dotColors['hud-error']);
  else if (v.focus && v.focus.t === 'arr2') {
    const m = [...v.chars.values()].find(c => !c.ghost && c.label);
    const fname = [...DOT.plan.focus.names][0];
    if (m) hx = dotText(ctx, `  ${fname}[${m.label.split(',')[0]}][${m.label.split(',')[1]}] = ${fname}[${m.ty}][${m.tx}]`, hx, 3, dotColors['hud-reference']);
  }
  dotText(ctx, `STEP ${v.i + 1}/${DOT.plan.norms.length}`, W - 3 - dotTextW(`STEP ${v.i + 1}/${DOT.plan.norms.length}`), 3, dotColors.muted);

  let anchor = null;
  if (v.focus && v.focus.t === 'arr2') anchor = dotDraw2D(ctx, v, stage, now, p);
  else if (v.focus && v.focus.t === 'arr1') anchor = dotDraw1D(ctx, v, stage, now, p);
  else anchor = dotDrawBoxes(ctx, v, stage, now, p);

  dotDrawStack(ctx, v, { x: W - TW - 2, y: 14, w: TW, h: H - 14 - 22 }, p);
  dotDrawChips(ctx, v, { x: 2, y: H - 19, w: W - 4, h: 17 });

  if (nm.event === 'error') { ctx.fillStyle = dotColors['error-overlay']; ctx.fillRect(0, 0, W, H); }

  // 말풍선 (HTML 로 띄워서 한글도 선명하게)
  const b = DOT.bubble;
  if (v.say && anchor) {
    b.textContent = v.say.text;
    b.classList.toggle('err', !!v.say.err);
    b.classList.remove('hidden');
    const sx = anchor.x * DOT.S, sy = anchor.y * DOT.S;
    b.style.left = Math.max(4, Math.min(sx - 20, DOT.W * DOT.S - b.offsetWidth - 4)) + 'px';
    b.style.top = Math.max(4, sy - b.offsetHeight - 8) + 'px';
    b.style.setProperty('--tail', Math.max(10, Math.min(b.offsetWidth - 14, sx - parseFloat(b.style.left))) + 'px');
  } else b.classList.add('hidden');
  if (!moving && !v.say) { /* 대기 중에도 캐릭터가 숨쉬도록 계속 그림 */ }
}

function dotCharFrame(now, moving) { return moving ? Math.floor(now / 90) % 2 : 0; }
function dotBob(now, moving) { return moving ? 0 : (Math.floor(now / 420) % 2); }

/* --- 2차원: 격자 맵 --- */
function dotDraw2D(ctx, v, st, now, p) {
  const a = v.focus;
  const maxLen = Math.min(5, Math.max(1, ...a.rows.flat().slice(0, 400).map(c => String(c.s).length)));
  const LM = 14, TM = 9;
  const nr = a.nrows, nc = a.ncols;
  const fit = Math.floor(Math.min((st.w - LM) / Math.max(1, nc), (st.h - TM - 4) / Math.max(1, nr)));
  const T = Math.max(maxLen * 4 + 4, 12, Math.min(34, fit));
  const fs = T >= 20 && maxLen * 8 + 2 <= T - 2 ? 2 : 1;
  const ss = T >= 18 ? 2 : 1;
  const visC = Math.max(1, Math.floor((st.w - LM) / T)), visR = Math.max(1, Math.floor((st.h - TM - 4) / T));
  const occupied = new Set([...v.chars.values()].filter(c => !c.ghost).map(c => c.ty + ',' + c.tx));
  const main = [...v.chars.values()][0];
  // 카메라: 캐릭터를 가운데로 (격자보다 화면이 크면 고정)
  const camFor = (x, n, vis) => (n <= vis ? -(vis - n) / 2 : Math.max(-1, Math.min(n - vis + 1, x - vis / 2 + 0.5)));
  const tcx = camFor(main ? main.tx : 0, nc, visC), tcy = camFor(main ? main.ty : 0, nr, visR);
  if (v.camT0 !== v.t0) { v.camFX = v.camX ?? tcx; v.camFY = v.camY ?? tcy; v.camT0 = v.t0; }
  if (v.dur <= 1) { v.camFX = tcx; v.camFY = tcy; }
  v.camX = v.camFX + (tcx - v.camFX) * p; v.camY = v.camFY + (tcy - v.camFY) * p;
  const ox = st.x + LM, oy = st.y + TM;
  const sx = c => Math.round(ox + (c - v.camX) * T), sy = r => Math.round(oy + (r - v.camY) * T);

  ctx.save();
  ctx.beginPath(); ctx.rect(st.x, st.y, st.w, st.h); ctx.clip();
  const c0 = Math.floor(v.camX) - 1, r0 = Math.floor(v.camY) - 1;
  for (let r = r0; r <= r0 + visR + 2; r++) {
    for (let c = c0; c <= c0 + visC + 2; c++) {
      if (r < 0 || c < 0 || r >= nr || c >= nc) continue;
      const x = sx(c), y = sy(r);
      const cell = a.rows[r]?.[c];
      if (!cell) { ctx.fillStyle = dotColors.unknown; ctx.fillRect(x, y, T - 1, T - 1); dotText(ctx, '?', x + T / 2, y + T / 2 - 2, dotColors['unknown-text'], { center: true }); continue; }
      const key = r + ',' + c;
      const wall = cell.s === '#' || cell.s === 'X' || cell.s === '■';
      ctx.fillStyle = wall ? dotColors.wall : (v.trail && v.trail.has(key) ? dotColors.trail : ((r + c) % 2 ? dotColors.floor : dotColors['floor-alt']));
      ctx.fillRect(x, y, T - 1, T - 1);
      if (wall) { ctx.fillStyle = dotColors['wall-light']; ctx.fillRect(x, y, T - 1, 2); ctx.fillRect(x + Math.floor(T / 2), y + Math.floor(T / 2), 1, Math.floor(T / 2) - 1); }
      if (v.changed.has(key)) {
        ctx.globalAlpha = 1 - p * 0.55; ctx.fillStyle = dotColors.highlight; ctx.fillRect(x, y, T - 1, T - 1); ctx.globalAlpha = 1;
      }
      if (!wall) {
        const onTop = occupied.has(key);   // 캐릭터가 선 칸은 숫자를 위쪽에
        const tfs = onTop ? 1 : fs;
        const ty = onTop ? y + 2 : y + Math.floor((T - 5 * tfs) / 2);
        dotText(ctx, dotFit(cell.s, Math.floor((T - 2) / (4 * tfs))), x + Math.floor(T / 2), ty, v.changed.has(key) ? dotColors.ink : dotColors.text, { center: true, scale: tfs });
      }
    }
  }
  // 행·열 번호
  ctx.fillStyle = dotColors.sky; ctx.fillRect(st.x, st.y, st.w, TM - 1); ctx.fillRect(st.x, st.y, LM - 1, st.h);
  for (let c = Math.max(0, c0); c <= Math.min(nc - 1, c0 + visC + 2); c++) dotText(ctx, c, sx(c) + Math.floor(T / 2), st.y + 1, main && Math.round(main.cx) === c ? dotColors.highlight : dotColors.muted, { center: true });
  for (let r = Math.max(0, r0); r <= Math.min(nr - 1, r0 + visR + 2); r++) dotText(ctx, r, st.x + LM - 3 - dotTextW(r), sy(r) + Math.floor(T / 2) - 2, main && Math.round(main.cy) === r ? dotColors.highlight : dotColors.muted);
  ctx.restore();

  // 캐릭터
  ctx.save(); ctx.beginPath(); ctx.rect(st.x + LM, st.y + TM, st.w - LM, st.h - TM); ctx.clip();
  const moving = p < 1;
  let anchor = null;
  [...v.chars.values()].reverse().forEach(ch => {
    const x = Math.round(ox + (ch.cx - v.camX) * T + T / 2 - 4.5 * ss);
    const y = Math.round(oy + (ch.cy - v.camY) * T + T - 10 * ss - 1) - dotBob(now, moving);
    dotSprite(ctx, x, y, ch.pal, dotCharFrame(now, moving), ch.ghost ? 0.55 : 1, ss);
    if (ch.label && ch.ghost) {
      const lw = dotTextW(ch.label);
      const cx = x + Math.round(4.5 * ss);
      ctx.fillStyle = dotColors['label-bg']; ctx.fillRect(cx - Math.ceil(lw / 2) - 1, y - 7, lw + 2, 7);
      dotText(ctx, ch.label, cx, y - 6, ch.ghost ? dotColors['ghost-text'] : dotColors.white, { center: true });
    }
    if (!ch.ghost) anchor = { x: x + 4 * ss, y: y - 8 };
  });
  ctx.restore();
  // 범위 밖 안내
  if (main && (main.ty < 0 || main.tx < 0 || main.ty >= nr || main.tx >= nc))
    dotText(ctx, 'OUT OF RANGE', st.x + st.w - 2 - dotTextW('OUT OF RANGE'), st.y + st.h - 7, dotColors['range-error']);
  return anchor || { x: st.x + st.w / 2, y: st.y + 20 };
}

/* --- 1차원: 기둥 / 블록 --- */
function dotDraw1D(ctx, v, st, now, p) {
  const a = v.focus;
  const items = a.items;
  const nums = items.length > 0 && items.every(c => c.n !== null && c.n !== undefined);
  const maxLen = Math.min(5, Math.max(1, ...items.map(c => String(c.s).length)));
  const n = a.len;
  const T = Math.max(maxLen * 4 + 4, 10, Math.min(34, Math.floor(st.w / Math.max(1, n))));
  const fs = T >= 20 && maxLen * 8 + 2 <= T - 2 ? 2 : 1;
  const ss = T >= 18 ? 2 : 1;
  const vis = Math.max(1, Math.floor(st.w / T));
  const main = [...v.chars.values()][0];
  const camFor = x => (n <= vis ? -(vis - n) / 2 : Math.max(-1, Math.min(n - vis + 1, x - vis / 2 + 0.5)));
  const tc = camFor(main ? main.tx : 0);
  if (v.camT0 !== v.t0) { v.camF = v.cam1 ?? tc; v.camT0 = v.t0; }
  if (v.dur <= 1) v.camF = tc;
  v.cam1 = v.camF + (tc - v.camF) * p;
  const sx = k => Math.round(st.x + (k - v.cam1) * T);

  const base = st.y + st.h - (10 * ss + 20);
  const maxH = Math.max(12, base - st.y - 14);
  const maxAbs = nums ? Math.max(1, ...items.map(c => Math.abs(c.n))) : 1;
  const hOf = c => (nums ? Math.max(4, Math.round(4 + (Math.abs(c.n) / maxAbs) * (maxH - 4))) : T - 1);

  ctx.save(); ctx.beginPath(); ctx.rect(st.x, st.y, st.w, st.h); ctx.clip();
  // 바닥
  ctx.fillStyle = dotColors.rail; ctx.fillRect(st.x, base + 1, st.w, 2);
  const moveTo = new Map(v.moves.map(m => [m.to, m.from]));
  for (let k = Math.max(0, Math.floor(v.cam1) - 1); k < Math.min(n, Math.ceil(v.cam1) + vis + 1); k++) {
    const c = items[k];
    let x = sx(k), lift = 0;
    if (!c) { ctx.fillStyle = dotColors.unknown; ctx.fillRect(x, base - T + 1, T - 1, T - 1); continue; }
    if (moveTo.has(k) && p < 1) { const from = sx(moveTo.get(k)); x = Math.round(from + (x - from) * p); lift = Math.round(Math.sin(Math.PI * p) * 14); }
    const h = hOf(c), y = base - h + 1 - lift;
    const ch = v.changed.has(String(k));
    ctx.fillStyle = ch ? dotColors.highlight : (k % 2 ? dotColors['bar-odd'] : dotColors['bar-even']);
    ctx.fillRect(x, y, T - 1, h);
    ctx.fillStyle = dotColors['bevel-light']; ctx.fillRect(x, y, T - 1, 1); ctx.fillRect(x, y, 1, h);
    ctx.fillStyle = dotColors['bevel-shadow']; ctx.fillRect(x + T - 2, y, 1, h);
    const lab = dotFit(c.s, Math.floor((T - 1) / (4 * fs)));
    if (nums && h < 5 * fs + 4) dotText(ctx, lab, x + Math.floor(T / 2), y - 5 * fs - 2, dotColors.text, { center: true, scale: fs });
    else dotText(ctx, lab, x + Math.floor(T / 2), nums ? y + 2 : y + Math.floor((T - 5 * fs) / 2), ch ? dotColors.ink : dotColors['bar-label'], { center: true, scale: fs });
  }
  // 인덱스 번호
  for (let k = Math.max(0, Math.floor(v.cam1)); k < Math.min(n, Math.ceil(v.cam1) + vis + 1); k++) {
    const hit = [...v.chars.values()].some(c => c.tx === k);
    dotText(ctx, k, sx(k) + Math.floor(T / 2), base + 5, hit ? dotColors.highlight : dotColors.muted, { center: true });
  }
  // 캐릭터 (같은 칸에 여럿이면 옆으로 비켜 섬)
  const moving = p < 1;
  const byIdx = new Map();
  for (const c of v.chars.values()) { const k = c.tx; byIdx.set(k, (byIdx.get(k) || 0) + 1); }
  const seen = new Map();
  let anchor = null;
  for (const c of v.chars.values()) {
    const tot = byIdx.get(c.tx), nth = seen.get(c.tx) || 0; seen.set(c.tx, nth + 1);
    const off = (nth - (tot - 1) / 2) * (10 * ss + 2);
    const x = Math.round(st.x + (c.cx - v.cam1) * T + T / 2 - 4.5 * ss + off);
    const y = base + 10 - dotBob(now, moving);
    dotSprite(ctx, x, y, c.pal, dotCharFrame(now, moving), 1, ss);
    if (c.label) dotText(ctx, c.label, x + Math.round(4.5 * ss), y + 10 * ss + 2, c.pal.l, { center: true });
    if (!anchor) anchor = { x: x + 4 * ss, y: base - maxH };
  }
  ctx.restore();
  if (main && (main.tx < 0 || main.tx >= n)) dotText(ctx, 'OUT OF RANGE', st.x + st.w - 2 - dotTextW('OUT OF RANGE'), st.y + 1, dotColors['range-error']);
  return anchor || { x: st.x + st.w / 2, y: st.y + 20 };
}

/* --- 배열이 없을 때: 변수 상자 --- */
function dotDrawBoxes(ctx, v, st, now, p) {
  const names = dotScalarNames(v.nm);
  const BW = 46, BH = 24, gap = 8;
  const cols = Math.max(1, Math.floor((st.w + gap) / (BW + gap)));
  const pos = k => ({ x: st.x + 4 + (k % cols) * (BW + gap), y: st.y + 8 + Math.floor(k / cols) * (BH + 16) });
  names.forEach((n, k) => {
    const { x, y } = pos(k);
    const val = v.nm.vars.get(n), pv = v.prev ? v.prev.vars.get(n) : null;
    const ch = v.prev && (!pv || pv.s !== val.s);
    ctx.fillStyle = dotColors['crate-border']; ctx.fillRect(x, y, BW, BH);
    ctx.fillStyle = ch ? dotColors.highlight : dotColors['crate-bg']; ctx.fillRect(x + 1, y + 1, BW - 2, BH - 2);
    ctx.fillStyle = dotColors['crate-border']; ctx.fillRect(x, y + 7, BW, 1);
    ctx.fillStyle = ch ? dotColors['crate-change'] : dotColors['crate-label-bg']; ctx.fillRect(x + 1, y + 1, BW - 2, 6);
    dotText(ctx, dotFit(n, 11), x + BW / 2, y + 2, dotColors['crate-label-fg'], { center: true });
    dotText(ctx, dotFit(val.s, 10), x + BW / 2, y + 13, ch ? dotColors.ink : dotColors['crate-value'], { center: true });
  });
  if (!names.length) dotText(ctx, 'NO VARIABLES YET', st.x + st.w / 2, st.y + st.h / 2, dotColors.muted, { center: true });
  const c = v.chars.get('*');
  const moving = p < 1;
  if (!c || !names.length) return { x: st.x + st.w / 2, y: st.y + 20 };
  const a = pos(Math.max(0, Math.round(c.fx))), b = pos(Math.max(0, Math.round(c.tx)));
  const x = Math.round(a.x + (b.x - a.x) * p) + BW / 2 - 4, y = Math.round(a.y + (b.y - a.y) * p) + BH + 2 - dotBob(now, moving);
  dotSprite(ctx, x, y, c.pal, dotCharFrame(now, moving));
  return { x: x + 4, y: y - 26 };
}

/* --- 호출 스택 블록 탑 --- */
function dotDrawStack(ctx, v, r, p) {
  const fr = DOT.plan.lang === 'py' ? ['MAIN', ...v.nm.frames] : v.nm.frames;
  const fi = DOT.plan.lang === 'py' ? ['', ...v.nm.finfo] : v.nm.finfo;
  ctx.fillStyle = dotColors.unknown; ctx.fillRect(r.x, r.y, r.w, r.h);
  dotText(ctx, 'STACK', r.x + r.w / 2, r.y + 2, dotColors.muted, { center: true });
  const BH = 11, maxN = Math.max(1, Math.floor((r.h - 12) / (BH + 1)));
  const show = fr.slice(-maxN), showI = fi.slice(-maxN);
  const bottom = r.y + r.h - 2;
  show.forEach((name, k) => {
    const top = k === show.length - 1;
    let y = bottom - (k + 1) * (BH + 1);
    if (top && v.stackGrow && p < 1) y -= Math.round((1 - p) * 30);
    ctx.fillStyle = top ? dotColors['stack-top'] : dotColors['stack-frame'];
    ctx.fillRect(r.x + 3, y, r.w - 6, BH);
    ctx.fillStyle = top ? dotColors['stack-top-light'] : dotColors['stack-frame-light']; ctx.fillRect(r.x + 3, y, r.w - 6, 1);
    let label = name.startsWith('new ') ? 'NEW ' + name.slice(4) : name.includes('.') ? name.split('.').pop() : name;
    const fit = Math.floor((r.w - 10) / 4);
    if (showI[k] && (label + ' ' + showI[k]).length <= fit) label += ' ' + showI[k];
    dotText(ctx, dotFit(label, fit), r.x + r.w / 2, y + 3, top ? dotColors.ink : dotColors.white, { center: true });
  });
  if (fr.length > maxN) dotText(ctx, `+${fr.length - maxN}`, r.x + r.w / 2, r.y + 9, dotColors.highlight, { center: true });
  if (v.stackShrink && p < 1) {
    ctx.globalAlpha = 1 - p; ctx.fillStyle = dotColors['stack-top'];
    ctx.fillRect(r.x + 3, bottom - (show.length + 1) * (BH + 1) - Math.round(p * 16), r.w - 6, BH);
    ctx.globalAlpha = 1;
  }
}

/* --- 아래 변수 칩 --- */
function dotDrawChips(ctx, v, r) {
  ctx.fillStyle = dotColors['hud-bg']; ctx.fillRect(0, r.y - 2, DOT.W, r.h + 4);
  let x = r.x + 2;
  const y = r.y + 5;
  const names = dotScalarNames(v.nm);
  for (const n of names) {
    const val = v.nm.vars.get(n), pv = v.prev ? v.prev.vars.get(n) : null;
    const txt = `${n}=${dotFit(val.s, 8)}`;
    const w = dotTextW(txt) + 6;
    if (x + w > r.x + r.w) { dotText(ctx, '…', x, y, dotColors.muted); break; }
    const ch = v.prev && (!pv || pv.s !== val.s);
    ctx.fillStyle = ch ? dotColors.highlight : dotColors.rail; ctx.fillRect(x, y - 3, w, 11);
    dotText(ctx, txt, x + 3, y, ch ? dotColors.ink : dotColors.text);
    x += w + 3;
  }
}

CodeVisualizer.dot = { init: dotInit, render: dotRender, idle: dotIdle, isActive: () => DOT.on };
