'use strict';
/* =====================================================================
 *  공유 링크: 지금 탭의 코드를 URL 해시(#share=...)에 담아 복사 / 그 링크로 열면 불러오기
 *
 *  - 알고리즘 탭: {v, t:'py', l: 언어, c: 코드, i: 입력값}
 *    SQL 탭:     {v, t:'sql', q: 쿼리, s: 테이블·데이터(기본값과 같으면 뺌)}
 *  - JSON → UTF-8 → deflate-raw(CompressionStream) → base64url  =  "z." + ...
 *    압축을 못 하는 브라우저면 압축 없이 "u." + base64url
 *  - 링크로 열었을 때 작성 중이던 코드(예제와 다르고 공유 내용과도 다른 것)가 있으면 덮기 전에 물어본다
 *  - 불러온 뒤에는 주소창의 #share=... 를 지운다 (새로고침하면 자동 저장된 내용이 열림)
 * ===================================================================== */

(function (root) {
  const VERSION = 1;
  const WARN_URL = 8000;          // 이보다 길면 "메신저에서 잘릴 수 있어요"
  const MAX_URL = 60000;          // 이보다 길면 링크를 만들지 않음
  const MAX_JSON = 2 * 1024 * 1024;
  const LANGS = ['py', 'c', 'java'];
  const HASH_RE = /^#share=([zu])\.([A-Za-z0-9_-]+)$/;

  function utf8(s) { return new TextEncoder().encode(s); }
  function unutf8(b) { return new TextDecoder('utf-8', { fatal: true }).decode(b); }

  function b64urlEncode(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function b64urlDecode(str) {
    if (!/^[A-Za-z0-9_-]*$/.test(str) || str.length % 4 === 1) throw new Error('공유 링크가 손상됐어요 (복사할 때 잘렸을 수 있어요)');
    const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function canCompress() {
    try { return typeof CompressionStream === 'function' && !!new CompressionStream('deflate-raw'); } catch (e) { return false; }
  }
  function canDecompress() {
    try { return typeof DecompressionStream === 'function' && !!new DecompressionStream('deflate-raw'); } catch (e) { return false; }
  }

  /** 스트림을 통과시켜 바이트로 (limit 를 넘으면 중단 — 압축 폭탄 방지) */
  async function through(bytes, stream, limit = Infinity) {
    const writer = stream.writable.getWriter();
    const done = writer.write(bytes).then(() => writer.close()).catch(() => {});
    const reader = stream.readable.getReader();
    const parts = [];
    let n = 0;
    for (;;) {
      const { value, done: end } = await reader.read();
      if (end) break;
      n += value.length;
      if (n > limit) { reader.cancel().catch(() => {}); throw new Error('공유 내용이 너무 커요'); }
      parts.push(value);
    }
    await done;
    const out = new Uint8Array(n);
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }

  /** 들어온 값 확인 + 정리 (이상하면 throw) */
  function validate(p) {
    if (!p || typeof p !== 'object' || p.v !== VERSION) throw new Error('지원하지 않는 공유 링크예요');
    const str = (v, name, opt) => {
      if (v === undefined && opt) return undefined;
      if (typeof v !== 'string') throw new Error(`공유 링크에 ${name}이(가) 없어요`);
      return v;
    };
    if (p.t === 'py') {
      if (!LANGS.includes(p.l)) throw new Error('알 수 없는 언어예요');
      return { v: VERSION, t: 'py', l: p.l, c: str(p.c, '코드'), i: str(p.i, '입력값', true) || '' };
    }
    if (p.t === 'sql') {
      const out = { v: VERSION, t: 'sql', q: str(p.q, 'SQL') };
      const s = str(p.s, '테이블', true);
      if (s !== undefined) out.s = s;
      return out;
    }
    throw new Error('알 수 없는 탭이에요');
  }

  /** payload → "z.xxxx" | "u.xxxx" */
  async function encode(payload, { compress = canCompress() } = {}) {
    const bytes = utf8(JSON.stringify(validate(payload)));
    if (compress) return 'z.' + b64urlEncode(await through(bytes, new CompressionStream('deflate-raw')));
    return 'u.' + b64urlEncode(bytes);
  }

  async function decode(token) {
    const m = /^([zu])\.([A-Za-z0-9_-]+)$/.exec(token);
    if (!m) throw new Error('공유 링크 모양이 아니에요');
    let bytes = b64urlDecode(m[2]);
    if (m[1] === 'z') {
      if (!canDecompress()) throw new Error('이 브라우저는 압축된 공유 링크를 풀 수 없어요 (최신 Chrome·Edge·Firefox·Safari 에서 열어 주세요)');
      try { bytes = await through(bytes, new DecompressionStream('deflate-raw'), MAX_JSON); } catch (e) {
        throw new Error(e.message === '공유 내용이 너무 커요' ? e.message : '공유 링크가 손상됐어요 (복사할 때 잘렸을 수 있어요)');
      }
    } else if (bytes.length > MAX_JSON) throw new Error('공유 내용이 너무 커요');
    let obj;
    try { obj = JSON.parse(unutf8(bytes)); } catch (e) { throw new Error('공유 링크가 손상됐어요 (복사할 때 잘렸을 수 있어요)'); }
    return validate(obj);
  }

  function parseHash(hash) {
    const m = HASH_RE.exec(hash || '');
    return m ? m[1] + '.' + m[2] : null;
  }

  /** 링크 길이 판단: ok | warn | tooLong */
  function lengthVerdict(n) { return n > MAX_URL ? 'tooLong' : n > WARN_URL ? 'warn' : 'ok'; }

  const api = { VERSION, WARN_URL, MAX_URL, encode, decode, validate, parseHash, lengthVerdict, b64urlEncode, b64urlDecode, canCompress };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  /* ========================= 브라우저 화면 ========================= */
  let toastTimer = null;
  function toast(html, kind = '', ms = 4000) {
    let el = document.getElementById('cv-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'cv-toast';
      el.className = 'cv-toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.className = 'cv-toast show' + (kind ? ' ' + kind : '');
    el.innerHTML = html;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = 'cv-toast'; }, ms);
  }

  const editorApi = () => root.CodeVisualizer && CodeVisualizer.editorApi;
  const sqlDefaultSetup = () => (typeof SQL_SETUP === 'string' ? SQL_SETUP : null);

  function currentPayload() {
    if (currentTab === 'sql') {
      const p = { v: VERSION, t: 'sql', q: $('#sql-code').value };
      const setup = $('#sql-setup').value;
      if (setup !== sqlDefaultSetup()) p.s = setup;
      return p;
    }
    const s = editorApi().getState();
    return { v: VERSION, t: 'py', l: s.lang, c: s.code, i: s.stdin };
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && root.isSecureContext !== false) { await navigator.clipboard.writeText(text); return true; }
    } catch (e) { /* 아래 방법으로 */ }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  async function share() {
    let token, contents;
    try {
      const payload = currentPayload();
      contents = payload.t === 'sql'
        ? (payload.s === undefined ? 'SQL 쿼리를' : 'SQL 쿼리와 변경한 테이블 설정을')
        : '프로그래밍 언어, 코드, 입력값을';
      token = await encode(payload);
    } catch (e) {
      toast('공유 링크를 만들지 못했어요: ' + esc(e.message || e), 'bad');
      return;
    }
    const url = location.href.split('#')[0] + '#share=' + token;
    const verdict = lengthVerdict(url.length);
    if (verdict === 'tooLong') {
      toast(`코드가 너무 길어서 링크(${url.length.toLocaleString()}자)로 만들 수 없어요.<br><span class="muted">링크는 ${MAX_URL.toLocaleString()}자까지예요. 코드나 입력값을 줄이거나 파일로 전해 주세요.</span>`, 'bad', 7000);
      return;
    }
    const ok = await copyText(url);
    const notes = [];
    if (verdict === 'warn') notes.push(`링크가 길어요(${url.length.toLocaleString()}자). 메신저나 게시판에 따라 잘릴 수 있어요.`);
    if (location.protocol === 'file:') notes.push('file:// 로 열려 있어서 이 PC에서만 열리는 링크예요. 다른 사람과 나누려면 실행.bat(로컬 서버)이나 웹 주소로 연 화면에서 공유하세요.');
    if (!token.startsWith('z.')) notes.push('이 브라우저는 압축을 못 해서 링크가 조금 길어요.');
    const tail = notes.length ? '<br><span class="muted">' + notes.map(esc).join('<br>') + '</span>' : '';
    if (ok) toast(`🔗 코드 링크를 복사했어요. 링크에 ${contents} 담았어요.` + tail, verdict === 'warn' ? 'warn' : 'ok', notes.length ? 7000 : 3000);
    else {
      toast(`클립보드에 복사하지 못했어요. 아래 창에서 링크를 직접 복사해 주세요. 링크에 ${contents} 담았어요.` + tail, 'warn', 7000);
      try { root.prompt('공유 링크', url); } catch (e) { /* 무시 */ }
    }
  }

  function examplesOf(lang) {
    const ex = { py: CodeVisualizer.python && CodeVisualizer.python.examples, c: typeof C_EXAMPLES !== 'undefined' ? C_EXAMPLES : [], java: typeof JAVA_EXAMPLES !== 'undefined' ? JAVA_EXAMPLES : [] }[lang];
    return ex || [];
  }

  /** 덮어쓰면 아까운 작성 중 코드가 있는지 */
  function wouldLoseWork(p) {
    const P = CodeVisualizer.persist;
    if (P) P.flush();
    if (p.t === 'py') {
      const cur = editorApi().getState();
      const d = cur.lang === p.l ? cur : P && P.draft(p.l);
      if (!d || !d.code.trim()) return false;
      if (d.code === p.c && d.stdin === p.i) return false;
      return !examplesOf(p.l).some(e => e.code === d.code && (e.stdin || '') === d.stdin);
    }
    const q = $('#sql-code').value, setup = $('#sql-setup').value;
    const want = p.s === undefined ? sqlDefaultSetup() : p.s;
    if (q === p.q && setup === want) return false;
    const exQ = typeof SQL_EXAMPLES !== 'undefined' && SQL_EXAMPLES.some(e => e.sql === q);
    return !((exQ || !q.trim()) && setup === sqlDefaultSetup());
  }

  function showTab(tab) {
    const btn = document.querySelector(`.tab[data-tab="${tab}"]`);
    if (btn && !btn.classList.contains('active')) btn.click();
  }

  function clearHash() {
    try { history.replaceState(null, '', location.href.split('#')[0]); } catch (e) { /* 무시 */ }
  }

  async function applyHash() {
    const token = parseHash(location.hash);
    if (!token) return;
    let p;
    try { p = await decode(token); } catch (e) {
      clearHash();
      toast('공유 링크를 열지 못했어요: ' + esc(e.message || e), 'bad', 7000);
      return;
    }
    const name = p.t === 'sql' ? 'SQL' : { py: 'Python', c: 'C', java: 'Java' }[p.l] + ' 코드';
    const [eul, eun] = p.t === 'sql' ? ['SQL을', 'SQL은'] : [name + '를', name + '는'];
    if (wouldLoseWork(p) && !root.confirm(`공유 링크의 ${eul} 불러올까요?\n\n지금 작성 중인 ${eun} 공유된 내용으로 바뀌어요.\n(취소하면 지금 코드를 그대로 둬요)`)) {
      clearHash();
      toast('공유 링크를 불러오지 않았어요. 작성 중인 코드를 그대로 뒀어요.', '', 4000);
      return;
    }
    if (p.t === 'py') {
      showTab('py');
      editorApi().setState({ lang: p.l, code: p.c, stdin: p.i });
    } else {
      showTab('sql');
      sqlSetupEditor.set(p.s === undefined ? sqlDefaultSetup() : p.s);
      sqlEditor.set(p.q);
      if (p.s !== undefined) { const box = document.getElementById('sql-setup-box'); if (box) box.open = true; }
    }
    if (CodeVisualizer.persist) CodeVisualizer.persist.flush();
    clearHash();
    toast(`🔗 공유된 ${eul} 불러왔어요. <b>▶ 시각화 실행</b>을 눌러 보세요.`, 'ok', 5000);
  }

  function init() {
    if (CodeVisualizer.persist && typeof sqlEditor !== 'undefined') CodeVisualizer.persist.attachSql(sqlEditor, sqlSetupEditor);
    const btn = document.getElementById('share-btn');
    if (btn) btn.addEventListener('click', share);
    root.addEventListener('hashchange', applyHash);
    applyHash();
  }

  CodeVisualizer.share = { ...api, share, applyHash, toast };
  init();
})(typeof window !== 'undefined' ? window : globalThis);
