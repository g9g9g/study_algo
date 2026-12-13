'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let currentTab = 'py';

function announce(text) {
  $('#ui-announcement').textContent = text;
}

function setStatus(text, kind = '', detail = '', tab = 'py') {
  const el = $(`#${tab}-run-status`);
  const message = $(`#${tab}-run-detail`);
  if (el.textContent === text && el.className === kind && message.innerHTML === detail) return;
  el.textContent = text;
  el.className = kind;
  message.innerHTML = detail;
  if (!kind) announce('');
  $(`#${tab}-fix-code`).classList.add('hidden');
  if (kind === 'ok' || kind === 'bad') announce([text, message.textContent].filter(Boolean).join('. '));
}

/** textarea + 줄번호 거터, Tab 들여쓰기, 자동 들여쓰기, Ctrl+Enter 실행 */
/** 커서 바로 앞 단어가 단축어면 { word, snip } 반환 */
function snippetAt(ta, snippets) {
  const map = snippets ? snippets() : null;
  if (!map || ta.selectionStart !== ta.selectionEnd) return null;
  const pos = ta.selectionStart;
  const before = ta.value.slice(ta.value.lastIndexOf('\n', pos - 1) + 1, pos);
  const m = /([A-Za-z_]\w*)$/.exec(before);
  if (!m || !map[m[1]]) return null;
  // 단어 바로 뒤에 글자가 붙어 있으면(단어 중간) 펼치지 않는다
  if (/\w/.test(ta.value[pos] || '')) return null;
  return { word: m[1], snip: map[m[1]], lineIndent: before.match(/^\s*/)[0] };
}

/** 단축어 펼치기: $0 = 커서 위치, 여러 줄이면 현재 줄 들여쓰기를 이어받는다 */
function expandSnippet(ta, hit) {
  const pos = ta.selectionStart;
  let body = hit.snip.body.replace(/\n/g, '\n' + hit.lineIndent);
  let caret = body.indexOf('$0');
  if (caret < 0) caret = body.length;
  body = body.replace('$0', '');
  ta.setSelectionRange(pos - hit.word.length, pos);
  document.execCommand('insertText', false, body);
  const at = pos - hit.word.length + caret;
  ta.setSelectionRange(at, at);
}

/** textarea 안 커서의 화면 좌표 (보이지 않는 복제 div 로 측정) */
function caretXY(ta, pos) {
  const cs = getComputedStyle(ta);
  const d = document.createElement('div');
  for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'tabSize', 'whiteSpace', 'wordWrap', 'wordBreak',
    'paddingTop', 'paddingLeft', 'paddingRight', 'paddingBottom', 'borderTopWidth', 'borderLeftWidth', 'boxSizing']) d.style[p] = cs[p];
  Object.assign(d.style, { position: 'absolute', visibility: 'hidden', left: '-9999px', top: '0', width: ta.clientWidth + 'px', borderStyle: 'solid', borderColor: 'transparent' });
  d.textContent = ta.value.slice(0, pos);
  const sp = document.createElement('span');
  sp.textContent = '​';
  d.appendChild(sp);
  document.body.appendChild(d);
  const r = ta.getBoundingClientRect();
  const out = { x: r.left + sp.offsetLeft - ta.scrollLeft, y: r.top + sp.offsetTop - ta.scrollTop, h: sp.offsetHeight || parseFloat(cs.lineHeight) || 18 };
  d.remove();
  return out;
}

const AC_KIND = { snip: ['⚡', '단축어'], id: ['𝑥', '내 코드'], kw: ['K', '키워드'], fn: ['ƒ', '함수'], m: ['◆', '메서드'], f: ['▫', '필드'], mod: ['▣', '모듈'] };

/**
 * 자동완성 팝업. provider(ctx) → 후보 [{label, kind, detail?, insert?, call?, snip?}]
 * ctx = { word, obj (점 앞 식, 없으면 null), line, code }
 * ↑↓ 선택 · Enter/Tab 넣기 · Esc 닫기 · Ctrl+Space 열기
 */
function attachComplete(ta, provider) {
  const box = document.createElement('div');
  box.className = 'ac hidden';
  document.body.appendChild(box);
  let items = [], sel = 0, ctx = null;

  const close = () => { box.classList.add('hidden'); items = []; };
  const isOpen = () => !box.classList.contains('hidden');

  function context() {
    if (ta.selectionStart !== ta.selectionEnd) return null;
    const pos = ta.selectionStart;
    if (/\w/.test(ta.value[pos] || '')) return null;            // 단어 중간
    const line = ta.value.slice(ta.value.lastIndexOf('\n', pos - 1) + 1, pos);
    const noStr = line.replace(/\\./g, '').replace(/"[^"]*"|'[^']*'/g, '');
    if (/["']/.test(noStr)) return null;                                   // 문자열 안
    if (/\/\/|(^|\s)#(?!\s*(include|define)\b)/.test(noStr)) return null;  // 주석 안
    const m = /((?:[A-Za-z_]\w*(?:\(\))?(?:\.|->))+)?([A-Za-z_]\w*)?$/.exec(line);
    const word = (m && m[2]) || '';
    const obj = m && m[1] ? m[1].replace(/(\.|->)$/, '') : null;
    return { pos, line, word, obj, code: ta.value };
  }

  function rank(c, w) {
    const lw = w.toLowerCase(), ll = c.label.toLowerCase();
    if (!w) return 3;
    if (c.label.startsWith(w)) return 0;
    if (ll.startsWith(lw)) return 1;
    if (w.length >= 2 && ll.includes(lw) && c.kind !== 'kw' && c.kind !== 'fn' && c.kind !== 'mod') return 2;
    return -1;
  }
  const KORD = { snip: 0, id: 1, m: 1, f: 1, fn: 2, mod: 2, kw: 3 };

  function open(force) {
    ctx = context();
    if (!ctx || (!ctx.word && !ctx.obj && !force)) { close(); return; }
    const seen = new Set();
    const cand = [];
    for (const c of provider(ctx)) {
      const r = rank(c, ctx.word);
      if (r < 0) continue;
      const key = c.label + '|' + c.kind;
      if (seen.has(key)) continue;
      // 이미 완성된 단어 하나만 남는 경우는 숨긴다 (단축어는 예외)
      if (c.label === ctx.word && c.kind !== 'snip' && !c.call) continue;
      seen.add(key);
      cand.push([r, KORD[c.kind] ?? 2, c.label.length, c]);
    }
    cand.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || (a[3].label < b[3].label ? -1 : 1));
    items = cand.slice(0, 40).map(x => x[3]);
    if (!items.length) { close(); return; }
    sel = 0;
    render();
    const p = caretXY(ta, ctx.pos - ctx.word.length);
    box.classList.remove('hidden');
    const bh = box.offsetHeight, bw = box.offsetWidth;
    let top = p.y + p.h + 2;
    if (top + bh > window.innerHeight - 4) top = Math.max(4, p.y - bh - 2);
    box.style.top = top + 'px';
    box.style.left = Math.max(4, Math.min(p.x - 4, window.innerWidth - bw - 6)) + 'px';
  }

  function render() {
    const w = ctx.word;
    box.innerHTML = items.map((c, i) => {
      const [ic, kname] = AC_KIND[c.kind] || ['·', ''];
      const lab = w && c.label.toLowerCase().startsWith(w.toLowerCase())
        ? `<b>${esc(c.label.slice(0, w.length))}</b>${esc(c.label.slice(w.length))}` : esc(c.label);
      return `<div class="ac-it ${i === sel ? 'sel' : ''}" data-i="${i}"><span class="ac-ic k-${c.kind}">${ic}</span>` +
        `<span class="ac-lb">${lab}${c.call ? '<span class="ac-par">()</span>' : ''}</span>` +
        `<span class="ac-dt">${esc(c.detail || kname)}</span></div>`;
    }).join('') + '<div class="ac-foot">↑↓ 선택 · Enter/Tab 넣기 · Esc 닫기</div>';
    const s = box.querySelector('.ac-it.sel');
    if (s) s.scrollIntoView({ block: 'nearest' });
  }

  function accept(i) {
    const c = items[i];
    if (!c) return;
    close();
    const pos = ta.selectionStart;
    if (c.snip) {
      const before = ta.value.slice(ta.value.lastIndexOf('\n', pos - 1) + 1, pos);
      expandSnippet(ta, { word: ctx.word, snip: c.snip, lineIndent: before.match(/^\s*/)[0] });
    } else {
      ta.setSelectionRange(pos - ctx.word.length, pos);
      const text = c.insert || c.label;
      const call = c.call && ta.value[pos] !== '(';
      document.execCommand('insertText', false, call ? text + '()' : text);
      if (call && !c.noArgs) { const at = ta.selectionStart - 1; ta.setSelectionRange(at, at); }
    }
    ta.dispatchEvent(new Event('input'));
  }

  box.addEventListener('mousedown', e => {
    const it = e.target.closest('.ac-it');
    if (!it) return;
    e.preventDefault();
    accept(+it.dataset.i);
  });

  ta.addEventListener('input', e => {
    if (e.isComposing) return;
    const t = e.inputType || '';
    if (t === 'insertText' && e.data && /[\w.>]/.test(e.data.slice(-1))) {
      const d = e.data.slice(-1);
      if (d === '>' && !ta.value.slice(0, ta.selectionStart).endsWith('->')) { close(); return; }
      open(d === '.' || d === '>' ? true : undefined);
    } else if (t.startsWith('delete') && isOpen()) open();
    else if (t) close();
  });
  ta.addEventListener('blur', () => setTimeout(close, 120));
  ta.addEventListener('scroll', close);
  ta.addEventListener('mousedown', close);
  window.addEventListener('resize', close);

  // makeEditor 의 keydown 보다 먼저 받아야 해서 capture 단계에서 처리
  ta.addEventListener('keydown', e => {
    if (e.key === ' ' && e.ctrlKey) { e.preventDefault(); open(true); return; }
    if (!isOpen()) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); e.stopImmediatePropagation();
      sel = (sel + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length;
      render();
    } else if ((e.key === 'Enter' && !e.ctrlKey && !e.shiftKey) || (e.key === 'Tab' && !e.shiftKey)) {
      e.preventDefault(); e.stopImmediatePropagation();
      accept(sel);
    } else if (e.key === 'Escape') {
      e.preventDefault(); e.stopImmediatePropagation();
      close();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End' || e.key === 'PageUp' || e.key === 'PageDown') {
      close();
    }
  }, true);
  return { close, isOpen };
}

/* ================= 무지개 색칠 레이어 =================
 * textarea 글자는 투명하게 두고, 같은 위치에 겹친 <pre> 에 색을 칠한다.
 *  - 괄호 ( [ { 는 중첩 깊이마다 다른 색, 짝이 없으면 빨간 물결
 *  - 줄 앞 들여쓰기는 단계마다 다른 색 띠 (indent rainbow)
 *  - ; (Python은 줄 끝 :) 강조 · 키워드/문자열/주석/숫자 색
 *  - 커서 옆 괄호와 그 짝을 상자로 표시 · 커서가 있는 줄 은은하게 강조
 */
const RB_DEPTH = 6;
// VS Code Light+ 처럼: 제어문은 보라, 선언·자료형 키워드는 파랑, 함수는 갈색, 클래스·타입은 청록, 변수는 남색
const RB_CONTROL = new Set('if else elif for while do return break continue switch case default try catch except finally import from raise throw throws yield goto pass with as in not and or is lambda await async assert del global nonlocal'.split(' '));
const RB_CONST = new Set('True False None true false null NULL this self super'.split(' '));
const RB_TYPES = new Set('int char short long float double void bool boolean byte unsigned signed String var auto size_t'.split(' '));
function rbIdClass(w, key, lang, kw, bi, text, i) {
  let j = i + w.length;
  while (text[j] === ' ' || text[j] === '\t') j++;
  const call = text[j] === '(';
  if (lang === 'sql') return kw && kw.has(key) ? (call ? 't-fn' : 't-kw') : call ? 't-fn' : 't-var';
  if (RB_CONST.has(w)) return 't-kw';
  if (RB_CONTROL.has(w) && (!kw || kw.has(w))) return 't-ctl';
  if (RB_TYPES.has(w) && lang !== 'py') return 't-kw';
  if (kw && kw.has(w)) return 't-kw';
  // 직전 단어가 def / class / struct 면 이름 자체를 함수·타입 색으로
  const before = text.slice(Math.max(0, i - 12), i);
  if (/\bdef\s+$/.test(before)) return 't-fn';
  if (/\b(class|struct|enum|interface|extends|implements|new)\s+$/.test(before)) return 't-type';
  if (/^[A-Z][a-z0-9_]*[a-z]\w*$/.test(w) || (bi && bi.has(w) && /^[A-Z]/.test(w))) return 't-type';
  if (call) return 't-fn';
  if (bi && bi.has(w)) return 't-fn';
  if (/^[A-Z][A-Z0-9_]+$/.test(w)) return 't-const';
  return 't-var';
}
function rbTokenize(text, lang, kw, bi) {
  const out = [];
  const stack = [];          // [char, out index, offset]
  const pairs = new Map();   // offset → 짝 offset
  const N = text.length;
  const lineCmt = lang === 'py' ? '#' : lang === 'sql' ? '--' : '//';
  const blockCmt = lang !== 'py';
  const OPEN = '([{', CLOSE = ')]}';
  let i = 0, atLineStart = true;
  const push = (cls, s) => out.push(cls ? `<span class="${cls}">${esc(s)}</span>` : esc(s));
  while (i < N) {
    const ch = text[i];
    if (atLineStart) {
      atLineStart = false;
      // 들여쓰기 무지개: 4칸(또는 탭 하나)마다 한 단계
      let j = i, col = 0, lvl = 0, seg = '';
      while (j < N && (text[j] === ' ' || text[j] === '\t')) {
        seg += text[j]; col += text[j] === '\t' ? 4 - (col % 4) : 1; j++;
        if (col % 4 === 0) { push(`ig ig${lvl % RB_DEPTH}`, seg); seg = ''; lvl++; }
      }
      if (seg) push('', seg);
      i = j;
      continue;
    }
    if (ch === '\n') { out.push('\n'); i++; atLineStart = true; continue; }
    // 주석
    if (text.startsWith(lineCmt, i)) {
      let j = text.indexOf('\n', i); if (j < 0) j = N;
      push('t-com', text.slice(i, j)); i = j; continue;
    }
    if (blockCmt && text.startsWith('/*', i)) {
      let j = text.indexOf('*/', i + 2); j = j < 0 ? N : j + 2;
      text.slice(i, j).split('\n').forEach((part, k, arr) => { if (part) push('t-com', part); if (k < arr.length - 1) out.push('\n'); });
      i = j; continue;
    }
    // 문자열 (Python 은 ''' """ 여러 줄 포함)
    if (ch === '"' || ch === "'" || (lang === 'py' && /[rbfRBF]/.test(ch) && /["']/.test(text[i + 1] || '') && !/\w/.test(text[i - 1] || ''))) {
      let start = i, q = ch;
      if (q !== '"' && q !== "'") { i++; q = text[i]; }
      const triple = (lang === 'py' || lang === 'java') && text.startsWith(q.repeat(3), i);
      let j = i + (triple ? 3 : 1);
      if (triple) { const e = text.indexOf(q.repeat(3), j); j = e < 0 ? N : e + 3; }
      else {
        while (j < N && text[j] !== q && text[j] !== '\n') { if (text[j] === '\\' && lang !== 'sql') j++; j++; }
        if (text[j] === q) j++;
      }
      text.slice(start, j).split('\n').forEach((part, k, arr) => { if (part) push('t-str', part); if (k < arr.length - 1) out.push('\n'); });
      i = j; continue;
    }
    // 숫자
    const num = /^(?:0[xX][0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)[lLfFuU]*/.exec(text.slice(i, i + 40));
    if (num && !/\w/.test(text[i - 1] || '')) { push('t-num', num[0]); i += num[0].length; continue; }
    // 이름
    const id = /^[A-Za-z_]\w*/.exec(text.slice(i, i + 80));
    if (id) {
      const w = id[0];
      const key = lang === 'sql' ? w.toUpperCase() : w;
      push(rbIdClass(w, key, lang, kw, bi, text, i), w);
      i += w.length; continue;
    }
    if (lang === 'c' && ch === '#' && /^\s*$/.test(text.slice(text.lastIndexOf('\n', i - 1) + 1, i))) {
      const m = /^#\s*\w+/.exec(text.slice(i)); push('t-kw', m[0]); i += m[0].length; continue;
    }
    // 괄호 무지개
    if (OPEN.includes(ch)) {
      const d = stack.length % RB_DEPTH;
      stack.push([ch, out.length, i]);
      out.push(`<span class="rb rb${d}" data-o="${i}">${ch}</span>`);
      i++; continue;
    }
    if (CLOSE.includes(ch)) {
      // 짝을 스택 아래쪽까지 찾아본다: 찾으면 그 위에 남은 여는 괄호들만 '안 닫힘'으로 표시 (빨간색이 줄줄이 번지지 않게)
      let k = stack.length - 1;
      while (k >= 0 && OPEN.indexOf(stack[k][0]) !== CLOSE.indexOf(ch)) k--;
      if (k >= 0) {
        while (stack.length - 1 > k) {
          const [oc, idx, off] = stack.pop();
          out[idx] = `<span class="rb rb-bad" data-o="${off}" title="닫히지 않은 괄호">${oc}</span>`;
        }
        const top = stack.pop();
        const d = stack.length % RB_DEPTH;
        pairs.set(i, top[2]); pairs.set(top[2], i);
        out.push(`<span class="rb rb${d}" data-o="${i}">${ch}</span>`);
      } else out.push(`<span class="rb rb-bad" data-o="${i}" title="짝이 맞지 않는 괄호">${ch}</span>`);
      i++; continue;
    }
    // 문장 끝 표시
    if (ch === ';') { out.push(`<span class="semi">;</span>`); i++; continue; }
    if (lang === 'py' && ch === ':' && /^[ \t]*(#.*)?(\n|$)/.test(text.slice(i + 1, text.indexOf('\n', i) < 0 ? N : text.indexOf('\n', i) + 1))) {
      out.push(`<span class="semi">:</span>`); i++; continue;
    }
    push('', ch); i++;
  }
  // 닫히지 않은 여는 괄호
  for (const [ch, idx, off] of stack) out[idx] = `<span class="rb rb-bad" data-o="${off}" title="닫히지 않은 괄호">${ch}</span>`;
  return { html: out.join('') + '\n ', pairs, unbalanced: stack.length };
}

function attachRainbow(ta, opts) {
  const wrap = document.createElement('div');
  wrap.className = 'ed-wrap';
  ta.parentNode.insertBefore(wrap, ta);
  const curLine = document.createElement('div');
  curLine.className = 'ed-cur';
  const pre = document.createElement('pre');
  pre.className = 'ed-hl';
  pre.setAttribute('aria-hidden', 'true');
  const code = document.createElement('code');
  pre.appendChild(code);
  wrap.append(curLine, pre, ta);
  ta.classList.add('ed-ta');
  let pairs = new Map();

  const sync = () => {
    code.style.transform = `translate(${-ta.scrollLeft}px, ${-ta.scrollTop}px)`;
    const lh = parseFloat(getComputedStyle(ta).lineHeight) || 21;
    const line = ta.value.slice(0, ta.selectionStart).split('\n').length - 1;
    curLine.style.top = (10 + line * lh - ta.scrollTop) + 'px';
    curLine.style.height = lh + 'px';
  };
  const matchCaret = () => {
    code.querySelectorAll('.bm').forEach(e => e.classList.remove('bm'));
    if (ta.selectionStart !== ta.selectionEnd) { sync(); return; }
    const p = ta.selectionStart;
    for (const off of [p - 1, p]) {
      if (off < 0 || !pairs.has(off)) continue;
      code.querySelectorAll(`[data-o="${off}"],[data-o="${pairs.get(off)}"]`).forEach(e => e.classList.add('bm'));
      break;
    }
    sync();
  };
  const render = () => {
    const lang = opts.lang();
    const r = rbTokenize(ta.value, lang, opts.kw ? opts.kw() : null, opts.bi ? opts.bi() : null);
    code.innerHTML = r.html;
    pairs = r.pairs;
    matchCaret();
  };
  ta.addEventListener('scroll', sync);
  for (const ev of ['keyup', 'click', 'focus', 'select']) ta.addEventListener(ev, matchCaret);
  document.addEventListener('selectionchange', () => { if (document.activeElement === ta) matchCaret(); });
  ta.addEventListener('focus', () => wrap.classList.add('focused'));
  ta.addEventListener('blur', () => wrap.classList.remove('focused'));
  return { render };
}

function makeEditor(ta, gutter, { indent = '    ', onRun = null, autoIndent = null, snippets = null, onHint = null, complete = null, rainbow = null } = {}) {
  const rb = rainbow ? attachRainbow(ta, rainbow) : null;
  let leaveWithTab = false;
  ta.addEventListener('blur', () => { leaveWithTab = false; });
  // Let the browser move focus before autocomplete or indentation can intercept Tab.
  ta.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Escape') leaveWithTab = true;
    else if (e.key === 'Tab' && leaveWithTab) {
      leaveWithTab = false;
      e.stopImmediatePropagation();
    } else if (e.key !== 'Shift') leaveWithTab = false;
  }, true);
  if (complete) attachComplete(ta, complete);
  const hint = () => { if (onHint) onHint(snippetAt(ta, snippets)); };
  ta.addEventListener('input', hint);
  ta.addEventListener('click', hint);
  ta.addEventListener('keyup', e => { if (e.key.startsWith('Arrow')) hint(); });
  const update = () => {
    const n = ta.value.split('\n').length;
    let h = '';
    for (let i = 1; i <= n; i++) h += i + '\n';
    gutter.textContent = h;
    gutter.scrollTop = ta.scrollTop;
    if (rb) rb.render();
  };
  ta.addEventListener('input', update);
  ta.addEventListener('scroll', () => { gutter.scrollTop = ta.scrollTop; });
  ta.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      if (onRun) onRun();
      return;
    }
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      const hit = snippetAt(ta, snippets);
      if (hit) expandSnippet(ta, hit);
      else document.execCommand('insertText', false, indent);
      hint();
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      const pos = ta.selectionStart;
      const lineStart = ta.value.lastIndexOf('\n', pos - 1) + 1;
      const line = ta.value.slice(lineStart, pos);
      let ws = line.match(/^\s*/)[0];
      const re = autoIndent ? autoIndent() : null;
      if (re && re.test(line)) ws += indent;
      e.preventDefault();
      document.execCommand('insertText', false, '\n' + ws);
    }
  });
  update();
  return { update, set(v) { ta.value = v; update(); } };
}

function initTheme() {
  const btn = $('#theme-btn');
  if (!btn) return;
  const paint = () => { btn.textContent = document.documentElement.classList.contains('dark') ? '☀️ 라이트' : '🌙 다크'; };
  btn.addEventListener('click', () => {
    const dark = document.documentElement.classList.toggle('dark');
    try { localStorage.setItem('cv-theme', dark ? 'dark' : 'light'); } catch (e) {}
    paint();
    window.dispatchEvent(new Event('cv-themechange'));
    window.dispatchEvent(new Event('resize'));   // 화살표 등 다시 그리기
  });
  paint();
}

function initTabs() {
  $$('.tab').forEach(btn => btn.addEventListener('click', () => {
    currentTab = btn.dataset.tab;
    $$('.tab').forEach(b => b.classList.toggle('active', b === btn));
    $$('.tabpanel').forEach(p => p.classList.toggle('active', p.id === 'tab-' + currentTab));
    window.dispatchEvent(new Event('resize'));
  }));
}



initTabs();
initTheme();
