'use strict';
/* =====================================================================
 *  자동 저장: 작성 중인 코드 · 입력값을 localStorage 에 (언어별 + SQL)
 *
 *  - 키: cv-draft-py / cv-draft-c / cv-draft-java = {code, stdin}, cv-draft-sql = {setup, sql}
 *  - 입력할 때마다 바로 쓰지 않고 잠깐(0.4초) 멈추면 저장 (디바운스). 언어를 바꾸거나 창을 닫을 때는 바로 저장
 *  - 예제를 고르면 그 예제가 새 작성 중 코드가 된다 (언어를 바꿔도 각 언어의 마지막 코드가 남는다)
 *  - localStorage 를 못 쓰는 환경(사생활 보호 모드, 저장 공간 가득 등)에서는 조용히 저장만 건너뛴다
 *  - trace-editor.js 가 createEditor 안에서 drafts()/changed()/flush() 를 부른다 (CodeVisualizer.persist)
 *    SQL 쪽은 share.js 가 sqlviz.js 초기화 뒤에 attachSql() 을 부른다
 * ===================================================================== */

(function (root) {
  const PREFIX = 'cv-draft-';
  const LANGS = ['py', 'c', 'java'];
  const DELAY = 400;
  const MAX_LEN = 1024 * 1024;   // 이보다 길면 저장하지 않음 (localStorage 용량 보호)

  function makeStore(getStorage) {
    const ls = () => { try { return getStorage(); } catch (e) { return null; } };
    return {
      get(k) { try { const s = ls(); return s ? s.getItem(k) : null; } catch (e) { return null; } },
      set(k, v) { try { const s = ls(); if (!s) return false; s.setItem(k, v); return true; } catch (e) { return false; } },
      del(k) { try { const s = ls(); if (s) s.removeItem(k); } catch (e) { /* 무시 */ } },
    };
  }

  const isStr = v => typeof v === 'string';

  function parseDraft(raw, kind) {
    if (!raw) return null;
    let o;
    try { o = JSON.parse(raw); } catch (e) { return null; }
    if (!o || typeof o !== 'object') return null;
    if (kind === 'sql') return isStr(o.setup) && isStr(o.sql) ? { setup: o.setup, sql: o.sql } : null;
    return isStr(o.code) && isStr(o.stdin) ? { code: o.code, stdin: o.stdin } : null;
  }

  /** 저장 로직 (DOM 없이 테스트할 수 있게 분리) */
  function createPersist({ store, getPyState, getSqlState, setTimer = setTimeout, clearTimer = clearTimeout, delay = DELAY }) {
    let timer = null;
    const last = {};   // 키 → 마지막으로 쓴 문자열 (같으면 다시 안 씀)

    function write(key, obj) {
      const s = JSON.stringify(obj);
      if (s.length > MAX_LEN || last[key] === s) return;
      if (store.set(PREFIX + key, s)) last[key] = s;
    }

    function flush() {
      if (timer !== null) { clearTimer(timer); timer = null; }
      const py = getPyState && getPyState();
      if (py && LANGS.includes(py.lang) && isStr(py.code) && isStr(py.stdin)) write(py.lang, { code: py.code, stdin: py.stdin });
      const sql = getSqlState && getSqlState();
      if (sql && isStr(sql.setup) && isStr(sql.sql)) write('sql', { setup: sql.setup, sql: sql.sql });
    }

    function changed() {
      if (timer !== null) clearTimer(timer);
      timer = setTimer(() => { timer = null; flush(); }, delay);
    }

    function draft(lang) {
      const raw = store.get(PREFIX + lang);
      const d = parseDraft(raw, lang === 'sql' ? 'sql' : 'code');
      if (d) last[lang] = raw;
      return d;
    }

    /** 저장된 언어별 코드 {py?, c?, java?} */
    function drafts() {
      const out = {};
      for (const l of LANGS) { const d = draft(l); if (d) out[l] = d; }
      return out;
    }

    function clear(lang) { store.del(PREFIX + lang); delete last[lang]; }

    return { flush, changed, drafts, draft, clear, pending: () => timer !== null };
  }

  const api = { PREFIX, LANGS, DELAY, makeStore, parseDraft, createPersist };

  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  /* ---------- 브라우저: 실제 화면에 연결 ---------- */
  const store = makeStore(() => root.localStorage);
  let sqlAttached = false;
  const p = createPersist({
    store,
    getPyState: () => (root.CodeVisualizer && CodeVisualizer.editorApi ? CodeVisualizer.editorApi.getState() : null),
    getSqlState: () => {
      if (!sqlAttached) return null;
      const setup = document.getElementById('sql-setup'), q = document.getElementById('sql-code');
      return setup && q ? { setup: setup.value, sql: q.value } : null;
    },
  });

  const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el.addEventListener(ev, fn); };
  on('py-code', 'input', p.changed);
  on('py-stdin', 'input', p.changed);
  root.addEventListener('pagehide', p.flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') p.flush(); });

  /** sqlviz.js 가 기본 예제로 채운 뒤 부른다: 저장된 SQL 을 되살리고 변경을 지켜본다 */
  function attachSql(sqlEditor, sqlSetupEditor) {
    if (sqlAttached) return;
    const d = p.draft('sql');
    if (d) { sqlSetupEditor.set(d.setup); sqlEditor.set(d.sql); }
    sqlAttached = true;
    on('sql-code', 'input', p.changed);
    on('sql-setup', 'input', p.changed);
    on('sql-example', 'change', p.changed);   // 예제 고르기는 input 이벤트 없이 내용을 바꾼다
  }

  root.CodeVisualizer = root.CodeVisualizer || {};
  CodeVisualizer.persist = { ...p, attachSql };
})(typeof window !== 'undefined' ? window : globalThis);
